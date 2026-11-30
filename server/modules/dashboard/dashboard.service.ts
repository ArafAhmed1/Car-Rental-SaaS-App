import type { BookingStatus } from "../../../generated/prisma/enums.js";
import { getPrismaClient } from "../../db/client.js";
import { AppError } from "../../errors/app-error.js";

export async function getDashboardOverview(organizationId: string) {
  const db = getPrismaClient();
  const now = new Date();
  const week = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const [bookingCount, fleetCount, activeRentalCount, upcomingPickupCount, revenue, organization] = await Promise.all([
    db.booking.count({ where: { organizationId } }),
    db.vehicle.count({ where: { organizationId, status: { not: "ARCHIVED" } } }),
    db.booking.count({ where: { organizationId, status: "ACTIVE" } }),
    db.booking.count({ where: { organizationId, status: "CONFIRMED", startAt: { gte: now, lte: week } } }),
    db.payment.groupBy({ by: ["currency"], where: { organizationId, status: "SUCCEEDED" }, _sum: { amountMinor: true } }),
    db.organization.findUnique({ where: { id: organizationId }, select: { currency: true } }),
  ]);
  if (!organization) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
  return {
    bookingCount,
    fleetCount,
    activeRentalCount,
    upcomingPickupCount,
    demoRevenue: revenue.map((item) => ({ currency: item.currency.trim(), amountMinor: item._sum.amountMinor ?? 0 })),
    currency: organization.currency.trim(),
  };
}

export async function listOrganizationBookings(organizationId: string, status?: BookingStatus) {
  const where = { organizationId, ...(status ? { status } : {}) };
  const [bookings, total] = await Promise.all([
    getPrismaClient().booking.findMany({
      where,
      orderBy: [{ startAt: "desc" }, { createdAt: "desc" }],
      take: 100,
      select: {
        id: true, startAt: true, endAt: true, status: true, totalMinor: true, currency: true,
        createdAt: true,
        customer: { select: { id: true, name: true, email: true } },
        vehicle: { select: { id: true, make: true, model: true, year: true } },
        payments: { select: { status: true } },
      },
    }),
    getPrismaClient().booking.count({ where }),
  ]);
  return { bookings, total };
}

export async function updateOrganizationBookingStatus(
  organizationId: string,
  bookingId: string,
  status: "ACTIVE" | "COMPLETED" | "CANCELLED",
) {
  return getPrismaClient().$transaction(async (tx) => {
    const booking = await tx.booking.findFirst({
      where: { id: bookingId, organizationId },
      select: { id: true, status: true, startAt: true, endAt: true },
    });
    if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");

    const now = new Date();
    const allowed = status === "ACTIVE"
      ? booking.status === "CONFIRMED" && booking.startAt <= now
      : status === "COMPLETED"
        ? booking.status === "ACTIVE" && booking.endAt <= now
        : (booking.status === "PENDING_PAYMENT" || booking.status === "CONFIRMED") && booking.startAt > now;
    if (!allowed) throw new AppError(409, "BOOKING_STATUS_CONFLICT", "This booking cannot move to that status under the current booking rules.");

    if (status === "CANCELLED") {
      await tx.payment.updateMany({ where: { bookingId, status: { in: ["INITIATED", "PENDING"] } }, data: { status: "CANCELLED" } });
    }
    const changed = await tx.booking.updateMany({
      where: { id: booking.id, organizationId, status: booking.status, ...(status === "CANCELLED" ? { startAt: { gt: now } } : {}) },
      data: { status, holdExpiresAt: null },
    });
    if (changed.count !== 1) throw new AppError(409, "BOOKING_STATUS_CONFLICT", "This booking was updated by another request.");
    return tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      select: { id: true, status: true, startAt: true, endAt: true },
    });
  });
}

export async function listOrganizationCustomers(organizationId: string) {
  const customers = await getPrismaClient().booking.groupBy({
    by: ["customerId"],
    where: { organizationId },
    _count: { _all: true },
    _max: { createdAt: true },
    orderBy: { _max: { createdAt: "desc" } },
  });
  if (customers.length === 0) return [];
  const users = await getPrismaClient().user.findMany({
    where: { id: { in: customers.map((customer) => customer.customerId) } },
    select: { id: true, name: true, email: true },
  });
  const usersById = new Map(users.map((user) => [user.id, user]));
  return customers.flatMap((customer) => {
    const user = usersById.get(customer.customerId);
    return user ? [{ ...user, bookingCount: customer._count._all, lastBookingAt: customer._max.createdAt }] : [];
  });
}
