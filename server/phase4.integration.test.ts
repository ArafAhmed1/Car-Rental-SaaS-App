import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import type { PaymentProvider } from "./modules/payments/payment.types.js";
import { completeMockPayment } from "./modules/payments/payment.service.js";
import { app } from "./app.js";
import { getPrismaClient } from "./db/client.js";

const enabled = process.env.RUN_DB_INTEGRATION === "true";
const origin = process.env.APP_URL ?? "http://localhost:5173";

describe.skipIf(!enabled)("Phase 4 Neon mock payment integration", () => {
  const suffix = randomUUID();
  const password = "phase-4-test-password-123";
  const customer = request.agent(app);
  const otherCustomer = request.agent(app);
  let customerId: string;
  let otherCustomerId: string;
  let organizationId: string;
  let vehicleId: string;
  let slot = 0;

  async function createPendingBooking() {
    const startAt = new Date(Date.now() + (8 + slot * 2) * 24 * 60 * 60 * 1000);
    slot += 1;
    const endAt = new Date(startAt.getTime() + 2 * 60 * 60 * 1000);
    const response = await customer
      .post("/api/v1/bookings")
      .set("Origin", origin)
      .send({ vehicleId, startAt: startAt.toISOString(), endAt: endAt.toISOString() });
    expect(response.status).toBe(201);
    return response.body.booking as { id: string; payments: Array<{ id: string; status: string }> };
  }

  async function startCheckout(bookingId: string) {
    const response = await customer
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set("Origin", origin)
      .send({});
    expect(response.status).toBe(200);
    return response.body.checkout as { paymentId: string; provider: string; checkoutUrl: string; status: string };
  }

  async function complete(paymentId: string, outcome: "success" | "failure" | "cancellation") {
    return customer
      .post(`/api/v1/payments/mock/${paymentId}/complete`)
      .set("Origin", origin)
      .send({ outcome });
  }

  afterAll(async () => {
    const db = getPrismaClient();
    if (organizationId) {
      await db.paymentEvent.deleteMany({ where: { payment: { organizationId } } });
      await db.payment.deleteMany({ where: { organizationId } });
      await db.booking.deleteMany({ where: { organizationId } });
      await db.maintenanceBlock.deleteMany({ where: { organizationId } });
      await db.organization.deleteMany({ where: { id: organizationId } });
    }
    const userIds = [customerId, otherCustomerId].filter((id): id is string => Boolean(id));
    if (userIds.length > 0) await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("creates isolated test customers, a rental organization, and a public vehicle", async () => {
    const registered = await customer
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ name: "Phase Four Customer", email: `phase4-${suffix}@example.test`, password });
    expect(registered.status).toBe(201);
    customerId = registered.body.user.id as string;

    const other = await otherCustomer
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ name: "Other Phase Four Customer", email: `phase4-other-${suffix}@example.test`, password });
    expect(other.status).toBe(201);
    otherCustomerId = other.body.user.id as string;

    const organization = await customer
      .post("/api/v1/organizations")
      .set("Origin", origin)
      .send({ name: "Phase Four Rental" });
    expect(organization.status).toBe(201);
    organizationId = organization.body.organization.id as string;

    const vehicle = await customer
      .post(`/api/v1/organizations/${organizationId}/vehicles`)
      .set("Origin", origin)
      .send({ make: "Demo", model: "Payment Car", year: 2025, category: "SEDAN", seats: 5, transmission: "AUTOMATIC", fuelType: "HYBRID", dailyRateMinor: 350_000, currency: "BDT", pickupLocation: "Dhaka", status: "AVAILABLE" });
    expect(vehicle.status).toBe(201);
    vehicleId = vehicle.body.vehicle.id as string;
  });

  it("verifies successful demo payment and rejects duplicate completion", async () => {
    const booking = await createPendingBooking();
    const checkout = await startCheckout(booking.id);
    expect(checkout).toMatchObject({ provider: "mock", status: "PENDING" });
    expect(checkout.checkoutUrl).toContain(`/checkout/${booking.id}`);

    const forgedStatus = await customer
      .post(`/api/v1/payments/mock/${checkout.paymentId}/complete`)
      .set("Origin", origin)
      .send({ status: "SUCCEEDED" });
    expect(forgedStatus.status).toBe(400);

    const completed = await complete(checkout.paymentId, "success");
    expect(completed.status).toBe(200);
    expect(completed.body.result).toMatchObject({ bookingId: booking.id, paymentId: checkout.paymentId, bookingStatus: "CONFIRMED", paymentStatus: "SUCCEEDED" });
    expect(completed.body.result.eventId).toMatch(/^[0-9a-f-]{36}$/i);

    const duplicate = await complete(checkout.paymentId, "success");
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("PAYMENT_ALREADY_PROCESSED");

    const stored = await getPrismaClient().booking.findUnique({
      where: { id: booking.id },
      include: { payments: { include: { events: true } } },
    });
    expect(stored?.status).toBe("CONFIRMED");
    expect(stored?.payments[0]?.status).toBe("SUCCEEDED");
    expect(stored?.payments[0]?.events).toHaveLength(1);
    expect(stored?.payments[0]?.events[0]?.providerEventId).toBe(completed.body.result.eventId);
  });

  it("records failure and cancellation without confirming bookings", async () => {
    for (const outcome of ["failure", "cancellation"] as const) {
      const booking = await createPendingBooking();
      const checkout = await startCheckout(booking.id);
      const response = await complete(checkout.paymentId, outcome);
      expect(response.status).toBe(200);
      expect(response.body.result.bookingStatus).toBe("PENDING_PAYMENT");
      expect(response.body.result.paymentStatus).toBe(outcome === "failure" ? "FAILED" : "CANCELLED");
      const stored = await getPrismaClient().booking.findUnique({ where: { id: booking.id }, include: { payments: true } });
      expect(stored?.status).toBe("PENDING_PAYMENT");
      expect(stored?.payments[0]?.status).toBe(outcome === "failure" ? "FAILED" : "CANCELLED");
    }
  });

  it("rejects another customer and disables simulation when not explicitly enabled", async () => {
    const booking = await createPendingBooking();
    const checkout = await startCheckout(booking.id);
    const privateCheckout = await otherCustomer
      .post(`/api/v1/bookings/${booking.id}/checkout`)
      .set("Origin", origin)
      .send({});
    expect(privateCheckout.status).toBe(404);

    const privateCompletion = await otherCustomer
      .post(`/api/v1/payments/mock/${checkout.paymentId}/complete`)
      .set("Origin", origin)
      .send({ outcome: "success" });
    expect(privateCompletion.status).toBe(404);

    const previousProvider = process.env.PAYMENT_PROVIDER;
    const previousAllowed = process.env.ALLOW_MOCK_PAYMENTS;
    try {
      process.env.PAYMENT_PROVIDER = "disabled";
      process.env.ALLOW_MOCK_PAYMENTS = "false";
      const disabled = await complete(checkout.paymentId, "success");
      expect(disabled.status).toBe(404);
      expect(disabled.body.error.code).toBe("PAYMENTS_UNAVAILABLE");
    } finally {
      if (previousProvider === undefined) delete process.env.PAYMENT_PROVIDER;
      else process.env.PAYMENT_PROVIDER = previousProvider;
      if (previousAllowed === undefined) delete process.env.ALLOW_MOCK_PAYMENTS;
      else process.env.ALLOW_MOCK_PAYMENTS = previousAllowed;
    }
  });

  it("rejects verified amount and currency mismatches before changing payment state", async () => {
    const booking = await createPendingBooking();
    const checkout = await startCheckout(booking.id);
    const mismatchedProvider: PaymentProvider = {
      name: "mock",
      createCheckout: async () => ({ checkoutUrl: checkout.checkoutUrl, providerTransactionId: `mock_${booking.id}` }),
      verifyPayment: async () => ({ successful: true, amountMinor: 350_001, currency: "USD" }),
    };

    await expect(completeMockPayment(customerId, checkout.paymentId, "success", mismatchedProvider))
      .rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_MISMATCH", status: 409 });
    const stored = await getPrismaClient().booking.findUnique({ where: { id: booking.id }, include: { payments: { include: { events: true } } } });
    expect(stored?.status).toBe("PENDING_PAYMENT");
    expect(stored?.payments[0]?.status).toBe("PENDING");
    expect(stored?.payments[0]?.events).toHaveLength(0);
  });
});
