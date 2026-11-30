import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app } from "./app.js";
import { getPrismaClient } from "./db/client.js";

const enabled = process.env.RUN_DB_INTEGRATION === "true";
const origin = process.env.APP_URL ?? "http://localhost:5173";

describe.skipIf(!enabled)("Phase 3 Neon booking integration", () => {
  const suffix = randomUUID();
  const email = `phase3-${suffix}@example.test`;
  const password = "phase-3-test-password-123";
  const agent = request.agent(app);
  const otherAgent = request.agent(app);
  let userId: string;
  let otherUserId: string;
  let organizationId: string;
  let vehicleId: string;
  let slug: string;
  const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const at = (offsetHours: number) => new Date(start.getTime() + offsetHours * 60 * 60 * 1000).toISOString();

  afterAll(async () => {
    const db = getPrismaClient();
    if (organizationId) {
      await db.payment.deleteMany({ where: { organizationId } });
      await db.booking.deleteMany({ where: { organizationId } });
      await db.maintenanceBlock.deleteMany({ where: { organizationId } });
      await db.organization.deleteMany({ where: { id: organizationId } });
    }
    const userIds = [userId, otherUserId].filter((id): id is string => Boolean(id));
    if (userIds.length) await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("creates the test customer, organization and public vehicle", async () => {
    const registered = await agent.post("/api/v1/auth/register").set("Origin", origin).send({ name: "Phase Three Tester", email, password });
    expect(registered.status).toBe(201);
    userId = registered.body.user.id as string;
    const other = await otherAgent.post("/api/v1/auth/register").set("Origin", origin).send({ name: "Other Customer", email: `phase3-other-${suffix}@example.test`, password });
    expect(other.status).toBe(201);
    otherUserId = other.body.user.id as string;
    const org = await agent.post("/api/v1/organizations").set("Origin", origin).send({ name: "Phase Three Rental" });
    expect(org.status).toBe(201);
    organizationId = org.body.organization.id as string;
    slug = org.body.organization.slug as string;
    const creation = await agent.post(`/api/v1/organizations/${organizationId}/vehicles`).set("Origin", origin).send({ make: "Test", model: "Car", year: 2025, category: "SEDAN", seats: 5, transmission: "AUTOMATIC", fuelType: "HYBRID", dailyRateMinor: 125_050, currency: "BDT", pickupLocation: "Dhaka", status: "AVAILABLE" });
    expect(creation.status).toBe(201);
    vehicleId = creation.body.vehicle.id as string;
  });

  it("quotes from the stored integer rate and rejects invalid or past dates", async () => {
    const quote = await request(app).post("/api/v1/bookings/quote").send({ vehicleId, startAt: at(0), endAt: at(25), totalMinor: 1 });
    expect(quote.status).toBe(200);
    expect(quote.body.quote).toMatchObject({ billableDays: 2, dailyRateMinor: 125050, subtotalMinor: 250100, totalMinor: 250100, currency: "BDT", available: true });
    const availability = await request(app).get(`/api/v1/public/vehicles/${vehicleId}/availability?startAt=${encodeURIComponent(at(0))}&endAt=${encodeURIComponent(at(25))}`);
    expect(availability.status).toBe(200);
    expect(availability.body.availability.available).toBe(true);
    const invalid = await request(app).post("/api/v1/bookings/quote").send({ vehicleId, startAt: at(4), endAt: at(3) });
    expect(invalid.status).toBe(400);
    const past = await request(app).post("/api/v1/bookings/quote").send({ vehicleId, startAt: new Date(Date.now() - 60_000).toISOString(), endAt: at(3) });
    expect(past.status).toBe(400);
    const minimumDay = await request(app).post("/api/v1/bookings/quote").send({ vehicleId, startAt: at(5), endAt: at(6) });
    expect(minimumDay.body.quote.billableDays).toBe(1);
  });

  it("accepts adjacent reservations and rejects an overlapping interval", async () => {
    const first = await agent.post("/api/v1/bookings").set("Origin", origin).send({ vehicleId, startAt: at(0), endAt: at(4) });
    expect(first.status).toBe(201);
    expect(first.body.booking.status).toBe("PENDING_PAYMENT");
    const holdExpiry = new Date(first.body.booking.holdExpiresAt as string).getTime();
    expect(holdExpiry - Date.now()).toBeGreaterThan(9 * 60 * 1000);
    expect(holdExpiry - Date.now()).toBeLessThanOrEqual(10 * 60 * 1000);
    expect(first.body.booking.payments).toEqual([expect.objectContaining({ status: "INITIATED", amountMinor: 125050, currency: "BDT" })]);
    const availability = await request(app).get(`/api/v1/public/vehicles/${vehicleId}/availability?startAt=${encodeURIComponent(at(1))}&endAt=${encodeURIComponent(at(2))}`);
    expect(availability.body.availability.available).toBe(false);
    await getPrismaClient().booking.update({ where: { id: first.body.booking.id as string }, data: { status: "ACTIVE" } });
    const activeAvailability = await request(app).get(`/api/v1/public/vehicles/${vehicleId}/availability?startAt=${encodeURIComponent(at(1))}&endAt=${encodeURIComponent(at(2))}`);
    expect(activeAvailability.body.availability.available).toBe(false);
    const overlap = await agent.post("/api/v1/bookings").set("Origin", origin).send({ vehicleId, startAt: at(3), endAt: at(6) });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe("VEHICLE_UNAVAILABLE");
    const adjacent = await agent.post("/api/v1/bookings").set("Origin", origin).send({ vehicleId, startAt: at(4), endAt: at(8) });
    expect(adjacent.status).toBe(201);
  });

  it("rejects maintenance conflicts and expires stale pending holds", async () => {
    const block = await agent.post(`/api/v1/organizations/${organizationId}/vehicles/${vehicleId}/maintenance-blocks`).set("Origin", origin).send({ startAt: at(20), endAt: at(24), reason: "Inspection" });
    expect(block.status).toBe(201);
    const maintenanceConflict = await agent.post("/api/v1/bookings").set("Origin", origin).send({ vehicleId, startAt: at(21), endAt: at(22) });
    expect(maintenanceConflict.status).toBe(409);

    const staleStart = new Date(start.getTime() + 40 * 60 * 60 * 1000);
    const stale = await getPrismaClient().booking.create({ data: { organizationId, vehicleId, customerId: userId, startAt: staleStart, endAt: new Date(staleStart.getTime() + 60 * 60 * 1000), billableDays: 1, dailyRateMinor: 125050, subtotalMinor: 125050, totalMinor: 125050, currency: "BDT", status: "PENDING_PAYMENT", holdExpiresAt: new Date(Date.now() - 1) } });
    const replacement = await agent.post("/api/v1/bookings").set("Origin", origin).send({ vehicleId, startAt: staleStart.toISOString(), endAt: new Date(staleStart.getTime() + 60 * 60 * 1000).toISOString() });
    expect(replacement.status).toBe(201);
    expect((await getPrismaClient().booking.findUnique({ where: { id: stale.id } }))?.status).toBe("EXPIRED");
  });

  it("allows only one of two concurrent overlapping reservation attempts", async () => {
    const responses = await Promise.all([0, 1].map(() => agent.post("/api/v1/bookings").set("Origin", origin).send({ vehicleId, startAt: at(60), endAt: at(64) })));
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)?.body.error.code).toBe("VEHICLE_UNAVAILABLE");
  });

  it("serializes a booking against an overlapping maintenance block", async () => {
    const bookingAttempt = agent.post("/api/v1/bookings").set("Origin", origin).send({ vehicleId, startAt: at(80), endAt: at(84) });
    const maintenanceAttempt = agent.post(`/api/v1/organizations/${organizationId}/vehicles/${vehicleId}/maintenance-blocks`).set("Origin", origin).send({ startAt: at(81), endAt: at(83), reason: "Concurrent inspection" });
    const [booking, maintenance] = await Promise.all([bookingAttempt, maintenanceAttempt]);
    expect([booking.status, maintenance.status].sort()).toEqual([201, 409]);
    const conflict = booking.status === 409 ? booking : maintenance;
    expect(conflict.body.error.code).toBe("VEHICLE_UNAVAILABLE");
  });

  it("limits customer booking reads to the signed-in customer's own rows", async () => {
    const mine = await agent.get("/api/v1/me/bookings");
    expect(mine.status).toBe(200);
    expect(mine.body.bookings.length).toBeGreaterThan(0);
    const other = await otherAgent.get(`/api/v1/bookings/${mine.body.bookings[0].id}`);
    expect(other.status).toBe(404);
    expect(other.body.error.code).toBe("BOOKING_NOT_FOUND");
    expect(slug).toBeTruthy();
  });
});
