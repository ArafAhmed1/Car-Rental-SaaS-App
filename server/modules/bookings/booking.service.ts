import { Prisma } from "../../../generated/prisma/client.js";
import { getPrismaClient } from "../../db/client.js";
import { AppError } from "../../errors/app-error.js";
import type { BookingDates } from "../../../shared/bookings.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const HOLD_MS = 10 * 60 * 1000;
const blockingStatuses = ["PENDING_PAYMENT", "CONFIRMED", "ACTIVE"] as const;

function validatedInterval(input: BookingDates) {
  const startAt = new Date(input.startAt);
  const endAt = new Date(input.endAt);
  const now = Date.now();
  if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime()) || startAt >= endAt || startAt.getTime() < now) {
    throw new AppError(400, "INVALID_DATES", "Choose a future pickup time before the return time.");
  }
  const billableDays = Math.max(1, Math.ceil((endAt.getTime() - startAt.getTime()) / DAY_MS));
  return { startAt, endAt, billableDays };
}

function quoteFor(vehicle: { id: string; dailyRateMinor: number; currency: string }, interval: ReturnType<typeof validatedInterval>) {
  const subtotalMinor = vehicle.dailyRateMinor * interval.billableDays;
  if (!Number.isSafeInteger(subtotalMinor)) {
    throw new AppError(400, "QUOTE_TOO_LARGE", "The selected rental period is too long.");
  }
  return {
    vehicleId: vehicle.id,
    startAt: interval.startAt.toISOString(),
    endAt: interval.endAt.toISOString(),
    billableDays: interval.billableDays,
    dailyRateMinor: vehicle.dailyRateMinor,
    subtotalMinor,
    discountMinor: 0,
    taxMinor: 0,
    totalMinor: subtotalMinor,
    currency: vehicle.currency.trim(),
  };
}

async function publicVehicle(vehicleId: string) {
  const vehicle = await getPrismaClient().vehicle.findFirst({
    where: { id: vehicleId, status: "AVAILABLE" },
    select: { id: true, dailyRateMinor: true, currency: true },
  });
  if (!vehicle) throw new AppError(404, "VEHICLE_NOT_FOUND", "Available vehicle not found.");
  return vehicle;
}

async function intervalAvailable(vehicleId: string, startAt: Date, endAt: Date, now: Date) {
  const db = getPrismaClient();
  const [booking, maintenance] = await Promise.all([
    db.booking.findFirst({
      where: {
        vehicleId,
        status: { in: [...blockingStatuses] },
        ...(now ? { OR: [{ status: { not: "PENDING_PAYMENT" } }, { holdExpiresAt: { gt: now } }] } : {}),
        startAt: { lt: endAt },
        endAt: { gt: startAt },
      },
      select: { id: true },
    }),
    db.maintenanceBlock.findFirst({
      where: { vehicleId, startAt: { lt: endAt }, endAt: { gt: startAt } },
      select: { id: true },
    }),
  ]);
  return !booking && !maintenance;
}

export async function quoteBooking(input: BookingDates) {
  const interval = validatedInterval(input);
  const vehicle = await publicVehicle(input.vehicleId);
  const quote = quoteFor(vehicle, interval);
  return { ...quote, available: await intervalAvailable(input.vehicleId, interval.startAt, interval.endAt, new Date()) };
}

export async function checkVehicleAvailability(input: BookingDates) {
  const interval = validatedInterval(input);
  const vehicle = await publicVehicle(input.vehicleId);
  const quote = quoteFor(vehicle, interval);
  return { ...quote, available: await intervalAvailable(input.vehicleId, interval.startAt, interval.endAt, new Date()) };
}

function isExclusionConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2034") return true;
    const details = `${error.message} ${JSON.stringify(error.meta ?? {})}`;
    return details.includes("23P01") || details.includes("bookings_no_overlapping_blocking_vehicle_reservations");
  }
  if (typeof error === "object" && error !== null && "cause" in error) {
    return isExclusionConflict(error.cause);
  }
  return false;
}

export async function createBooking(customerId: string, input: BookingDates) {
  const interval = validatedInterval(input);
  const db = getPrismaClient();
  try {
    return await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.vehicleId}::text, 0))`;
      const vehicle = await tx.vehicle.findFirst({
        where: { id: input.vehicleId, status: "AVAILABLE" },
        select: { id: true, organizationId: true, dailyRateMinor: true, currency: true },
      });
      if (!vehicle) throw new AppError(404, "VEHICLE_NOT_FOUND", "Available vehicle not found.");

      const now = new Date();
      await tx.booking.updateMany({
        where: { vehicleId: vehicle.id, status: "PENDING_PAYMENT", holdExpiresAt: { lte: now } },
        data: { status: "EXPIRED", holdExpiresAt: null },
      });
      const conflict = await tx.booking.findFirst({
        where: { vehicleId: vehicle.id, status: { in: [...blockingStatuses] }, startAt: { lt: interval.endAt }, endAt: { gt: interval.startAt } },
        select: { id: true },
      });
      const maintenance = await tx.maintenanceBlock.findFirst({
        where: { vehicleId: vehicle.id, startAt: { lt: interval.endAt }, endAt: { gt: interval.startAt } },
        select: { id: true },
      });
      if (conflict || maintenance) throw new AppError(409, "VEHICLE_UNAVAILABLE", "This vehicle is not available for the selected dates.");

      const quote = quoteFor(vehicle, interval);
      const holdExpiresAt = new Date(now.getTime() + HOLD_MS);
      const booking = await tx.booking.create({
        data: {
          organizationId: vehicle.organizationId,
          vehicleId: vehicle.id,
          customerId,
          startAt: interval.startAt,
          endAt: interval.endAt,
          billableDays: quote.billableDays,
          dailyRateMinor: quote.dailyRateMinor,
          subtotalMinor: quote.subtotalMinor,
          discountMinor: quote.discountMinor,
          taxMinor: quote.taxMinor,
          totalMinor: quote.totalMinor,
          currency: quote.currency,
          status: "PENDING_PAYMENT",
          holdExpiresAt,
        },
        include: { vehicle: { select: { make: true, model: true } }, organization: { select: { name: true } } },
      });
      const payment = await tx.payment.create({
        data: { organizationId: vehicle.organizationId, bookingId: booking.id, amountMinor: quote.totalMinor, currency: quote.currency, status: "INITIATED" },
      });
      return { ...booking, payments: [payment] };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isExclusionConflict(error)) throw new AppError(409, "VEHICLE_UNAVAILABLE", "This vehicle is not available for the selected dates.");
    throw error;
  }
}

export async function listCustomerBookings(customerId: string) {
  return getPrismaClient().booking.findMany({
    where: { customerId }, orderBy: { createdAt: "desc" },
    select: { id: true, startAt: true, endAt: true, billableDays: true, dailyRateMinor: true, subtotalMinor: true, discountMinor: true, taxMinor: true, totalMinor: true, currency: true, status: true, holdExpiresAt: true, createdAt: true, vehicle: { select: { id: true, make: true, model: true, year: true } }, organization: { select: { name: true, slug: true } }, payments: { select: { amountMinor: true, currency: true, status: true, createdAt: true } }, review: { select: { id: true, rating: true, comment: true, createdAt: true } } },
  });
}

export async function getCustomerBooking(customerId: string, bookingId: string) {
  const booking = await getPrismaClient().booking.findFirst({
    where: { id: bookingId, customerId },
    select: { id: true, startAt: true, endAt: true, billableDays: true, dailyRateMinor: true, subtotalMinor: true, discountMinor: true, taxMinor: true, totalMinor: true, currency: true, status: true, holdExpiresAt: true, createdAt: true, vehicle: { select: { id: true, make: true, model: true, year: true } }, organization: { select: { name: true, slug: true } }, payments: { select: { amountMinor: true, currency: true, status: true, createdAt: true } }, review: { select: { id: true, rating: true, comment: true, createdAt: true } } },
  });
  if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  return booking;
}

export async function createMaintenanceBlock(organizationId: string, vehicleId: string, input: { startAt: string; endAt: string; reason?: string }) {
  const startAt = new Date(input.startAt);
  const endAt = new Date(input.endAt);
  if (startAt >= endAt || startAt < new Date()) throw new AppError(400, "INVALID_DATES", "Choose a future interval with pickup before return.");
  return getPrismaClient().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${vehicleId}::text, 0))`;
    const vehicle = await tx.vehicle.findFirst({ where: { id: vehicleId, organizationId }, select: { id: true } });
    if (!vehicle) throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
    const [booking, maintenance] = await Promise.all([
      tx.booking.findFirst({ where: { vehicleId, status: { in: [...blockingStatuses] }, OR: [{ status: { not: "PENDING_PAYMENT" } }, { holdExpiresAt: { gt: new Date() } }], startAt: { lt: endAt }, endAt: { gt: startAt } }, select: { id: true } }),
      tx.maintenanceBlock.findFirst({ where: { vehicleId, startAt: { lt: endAt }, endAt: { gt: startAt } }, select: { id: true } }),
    ]);
    if (booking || maintenance) throw new AppError(409, "VEHICLE_UNAVAILABLE", "The vehicle already has a reservation or maintenance block during those dates.");
    return tx.maintenanceBlock.create({ data: { organizationId, vehicleId, startAt, endAt, reason: input.reason } });
  });
}
