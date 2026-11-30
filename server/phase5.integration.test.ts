import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app } from "./app.js";
import { getPrismaClient } from "./db/client.js";

const enabled = process.env.RUN_DB_INTEGRATION === "true";
const origin = process.env.APP_URL ?? "http://localhost:5173";
const password = "phase-five-test-password-123";

describe.skipIf(!enabled)("Phase 5 Neon dashboard and customer integration", () => {
  const suffix = randomUUID();
  const owner = request.agent(app);
  const customer = request.agent(app);
  const secondCustomer = request.agent(app);
  const staff = request.agent(app);
  const admin = request.agent(app);
  const outsider = request.agent(app);
  let ownerId = "";
  let customerId = "";
  let secondCustomerId = "";
  let staffId = "";
  let adminId = "";
  let outsiderId = "";
  let organizationId = "";
  let vehicleId = "";
  let slot = 0;

  async function register(agent: ReturnType<typeof request.agent>, role: string) {
    const result = await agent.post("/api/v1/auth/register").set("Origin", origin).send({
      name: `Phase Five ${role}`,
      email: `phase5-${role.toLowerCase()}-${suffix}@example.test`,
      password,
    });
    expect(result.status).toBe(201);
    return result.body.user.id as string;
  }

  async function createBooking(agent = customer) {
    const startAt = new Date(Date.now() + (10 + 3 * slot++) * 24 * 60 * 60 * 1000);
    const endAt = new Date(startAt.getTime() + 2 * 60 * 60 * 1000);
    const result = await agent.post("/api/v1/bookings").set("Origin", origin).send({ vehicleId, startAt: startAt.toISOString(), endAt: endAt.toISOString() });
    expect(result.status).toBe(201);
    return result.body.booking as { id: string; payments: Array<{ id: string; status: string }> };
  }

  async function changeBookingStatus(bookingId: string, status: "ACTIVE" | "COMPLETED" | "CANCELLED") {
    return owner.patch(`/api/v1/organizations/${organizationId}/bookings/${bookingId}/status`)
      .set("Origin", origin).send({ status });
  }

  afterAll(async () => {
    const db = getPrismaClient();
    if (organizationId) {
      await db.review.deleteMany({ where: { organizationId } });
      await db.paymentEvent.deleteMany({ where: { payment: { organizationId } } });
      await db.payment.deleteMany({ where: { organizationId } });
      await db.booking.deleteMany({ where: { organizationId } });
      await db.maintenanceBlock.deleteMany({ where: { organizationId } });
      await db.organization.deleteMany({ where: { id: organizationId } });
    }
    const userIds = [ownerId, customerId, secondCustomerId, staffId, adminId, outsiderId].filter(Boolean);
    if (userIds.length) await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("creates isolated test accounts, a business, and a public vehicle", async () => {
    ownerId = await register(owner, "Owner");
    customerId = await register(customer, "Customer");
    secondCustomerId = await register(secondCustomer, "SecondCustomer");
    staffId = await register(staff, "Staff");
    adminId = await register(admin, "Admin");
    outsiderId = await register(outsider, "Outsider");
    const org = await owner.post("/api/v1/organizations").set("Origin", origin).send({ name: "Phase Five Rentals" });
    expect(org.status).toBe(201);
    organizationId = org.body.organization.id as string;
    const car = await owner.post(`/api/v1/organizations/${organizationId}/vehicles`).set("Origin", origin).send({ make: "Demo", model: "Phase Five", year: 2025, category: "SEDAN", seats: 5, transmission: "AUTOMATIC", fuelType: "HYBRID", dailyRateMinor: 185_500, currency: "BDT", pickupLocation: "Dhaka", status: "AVAILABLE" });
    expect(car.status).toBe(201);
    vehicleId = car.body.vehicle.id as string;
  }, 30_000);

  it("cancels eligible customer bookings, blocks other-customer access, and rejects repeat/late cancellation", async () => {
    const booking = await createBooking();
    const privateRead = await secondCustomer.get(`/api/v1/bookings/${booking.id}`);
    expect(privateRead.status).toBe(404);
    const privateCancel = await secondCustomer.post(`/api/v1/bookings/${booking.id}/cancel`).set("Origin", origin).send({});
    expect(privateCancel.status).toBe(404);

    const cancelled = await customer.post(`/api/v1/bookings/${booking.id}/cancel`).set("Origin", origin).send({});
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.booking.status).toBe("CANCELLED");
    const payment = await getPrismaClient().payment.findUnique({ where: { id: booking.payments[0]!.id } });
    expect(payment?.status).toBe("CANCELLED");
    const repeat = await customer.post(`/api/v1/bookings/${booking.id}/cancel`).set("Origin", origin).send({});
    expect(repeat.status).toBe(409);

    const contested = await createBooking();
    const checkout = await customer.post(`/api/v1/bookings/${contested.id}/checkout`).set("Origin", origin).send({});
    expect(checkout.status).toBe(200);
    const paymentId = checkout.body.checkout.paymentId as string;
    const [cancelRace, completeRace] = await Promise.all([
      customer.post(`/api/v1/bookings/${contested.id}/cancel`).set("Origin", origin).send({}),
      customer.post(`/api/v1/payments/mock/${paymentId}/complete`).set("Origin", origin).send({ outcome: "success" }),
    ]);
    expect([cancelRace.status, completeRace.status].sort()).toEqual([200, 409]);
    const contestedState = await getPrismaClient().booking.findUnique({ where: { id: contested.id }, include: { payments: true } });
    expect(contestedState?.status === "CANCELLED" || contestedState?.status === "CONFIRMED").toBe(true);
    expect(contestedState?.payments[0]?.status).toBe(contestedState?.status === "CANCELLED" ? "CANCELLED" : "SUCCEEDED");

    const past = await getPrismaClient().booking.create({ data: {
      organizationId, vehicleId, customerId, startAt: new Date(Date.now() - 2 * 86400000), endAt: new Date(Date.now() - 86400000),
      billableDays: 1, dailyRateMinor: 185500, subtotalMinor: 185500, totalMinor: 185500, currency: "BDT", status: "CONFIRMED",
    } });
    const late = await customer.post(`/api/v1/bookings/${past.id}/cancel`).set("Origin", origin).send({});
    expect(late.status).toBe(409);
    await getPrismaClient().booking.update({ where: { id: past.id }, data: { status: "CANCELLED" } });
  }, 30_000);

  it("enforces tenant-scoped dashboards, booking transitions, customer directory, and completed-only one-time reviews", async () => {
    const booking = await createBooking();
    const unauthorized = await outsider.get(`/api/v1/organizations/${organizationId}/dashboard/overview`);
    expect(unauthorized.status).toBe(404);
    const earlyStart = await changeBookingStatus(booking.id, "ACTIVE");
    expect(earlyStart.status).toBe(409);
    const earlyReview = await customer.post(`/api/v1/bookings/${booking.id}/reviews`).set("Origin", origin).send({ rating: 5 });
    expect(earlyReview.status).toBe(409);

    const pastStart = new Date(Date.now() - 3 * 86400000);
    const pastEnd = new Date(Date.now() - 2 * 86400000);
    await getPrismaClient().booking.update({ where: { id: booking.id }, data: { status: "CONFIRMED", holdExpiresAt: null, startAt: pastStart, endAt: pastEnd } });
    const activated = await changeBookingStatus(booking.id, "ACTIVE");
    expect(activated.status).toBe(200);
    expect(activated.body.booking.status).toBe("ACTIVE");
    const completed = await changeBookingStatus(booking.id, "COMPLETED");
    expect(completed.status).toBe(200);
    expect(completed.body.booking.status).toBe("COMPLETED");
    const lateStaffCancel = await changeBookingStatus(booking.id, "CANCELLED");
    expect(lateStaffCancel.status).toBe(409);

    const review = await customer.post(`/api/v1/bookings/${booking.id}/reviews`).set("Origin", origin).send({ rating: 5, comment: "Great car." });
    expect(review.status).toBe(201);
    expect(review.body.review).toMatchObject({ rating: 5, comment: "Great car." });
    const duplicate = await customer.post(`/api/v1/bookings/${booking.id}/reviews`).set("Origin", origin).send({ rating: 4, comment: "Changed review." });
    expect(duplicate.status).toBe(409);
    const invalidRating = await customer.post(`/api/v1/bookings/${booking.id}/reviews`).set("Origin", origin).send({ rating: 6 });
    expect(invalidRating.status).toBe(400);
    const otherReview = await secondCustomer.post(`/api/v1/bookings/${booking.id}/reviews`).set("Origin", origin).send({ rating: 5 });
    expect(otherReview.status).toBe(404);

    const ownBookings = await customer.get("/api/v1/me/bookings");
    expect(ownBookings.status).toBe(200);
    expect(ownBookings.body.bookings.find((item: { id: string }) => item.id === booking.id).review.rating).toBe(5);
    const ownDetails = await customer.get(`/api/v1/bookings/${booking.id}`);
    expect(ownDetails.status).toBe(200);
    expect(ownDetails.body.booking).toMatchObject({ id: booking.id, status: "COMPLETED", review: { rating: 5 } });
    const dashboard = await owner.get(`/api/v1/organizations/${organizationId}/dashboard/overview`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.overview).toMatchObject({ activeRentalCount: 0, fleetCount: 1 });
    expect(dashboard.body.overview.bookingCount).toBeGreaterThanOrEqual(2);
    const customers = await owner.get(`/api/v1/organizations/${organizationId}/customers`);
    expect(customers.status).toBe(200);
    expect(customers.body.customers.map((item: { id: string }) => item.id)).toContain(customerId);
    expect(customers.body.customers.map((item: { id: string }) => item.id)).not.toContain(outsiderId);
    const outsiderBookings = await outsider.get(`/api/v1/organizations/${organizationId}/bookings`);
    expect(outsiderBookings.status).toBe(404);
  }, 30_000);

  it("lets authorized owners manage existing staff with protected owner and admin roles", async () => {
    const added = await owner.post(`/api/v1/organizations/${organizationId}/members`).set("Origin", origin).send({ email: `phase5-staff-${suffix}@example.test`, role: "BOOKING_AGENT" });
    expect(added.status).toBe(201);
    const memberId = added.body.member.id as string;
    expect(added.body.member.role).toBe("BOOKING_AGENT");

    const staffBookings = await staff.get(`/api/v1/organizations/${organizationId}/bookings`);
    expect(staffBookings.status).toBe(200);
    const staffRoles = await staff.get(`/api/v1/organizations/${organizationId}/members`);
    expect(staffRoles.status).toBe(404);

    const promoted = await owner.patch(`/api/v1/organizations/${organizationId}/members/${memberId}`).set("Origin", origin).send({ role: "FLEET_MANAGER" });
    expect(promoted.status).toBe(200);
    const fleetManagerBookings = await staff.get(`/api/v1/organizations/${organizationId}/bookings`);
    expect(fleetManagerBookings.status).toBe(404);
    const removed = await owner.delete(`/api/v1/organizations/${organizationId}/members/${memberId}`).set("Origin", origin);
    expect(removed.status).toBe(204);

    const adminAdded = await owner.post(`/api/v1/organizations/${organizationId}/members`).set("Origin", origin).send({ email: `phase5-admin-${suffix}@example.test`, role: "ADMIN" });
    expect(adminAdded.status).toBe(201);
    const adminMemberId = adminAdded.body.member.id as string;
    const ownerMemberId = (await getPrismaClient().organizationMember.findFirstOrThrow({ where: { organizationId, role: "OWNER" }, select: { id: true } })).id;
    const ownerRemoval = await owner.delete(`/api/v1/organizations/${organizationId}/members/${ownerMemberId}`).set("Origin", origin);
    expect(ownerRemoval.status).toBe(409);
    const escalated = await admin.post(`/api/v1/organizations/${organizationId}/members`).set("Origin", origin).send({ email: `phase5-outsider-${suffix}@example.test`, role: "ADMIN" });
    expect(escalated.status).toBe(403);
    const removeOwner = await admin.delete(`/api/v1/organizations/${organizationId}/members/${ownerMemberId}`).set("Origin", origin);
    expect(removeOwner.status).toBe(403);
    const cleanupAdmin = await owner.delete(`/api/v1/organizations/${organizationId}/members/${adminMemberId}`).set("Origin", origin);
    expect(cleanupAdmin.status).toBe(204);
  }, 30_000);
});
