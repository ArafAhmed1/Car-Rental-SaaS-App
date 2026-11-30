import { getPrismaClient } from "../../db/client.js";
import { AppError, isUniqueConstraintError } from "../../errors/app-error.js";

export async function cancelCustomerBooking(customerId: string, bookingId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const now = new Date();
    const booking = await tx.booking.findFirst({
      where: { id: bookingId, customerId },
      select: { id: true, organizationId: true, status: true, startAt: true },
    });
    if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
    if (!(booking.status === "PENDING_PAYMENT" || booking.status === "CONFIRMED") || booking.startAt <= now) {
      throw new AppError(409, "BOOKING_CANNOT_BE_CANCELLED", "Bookings can be cancelled before pickup while they are awaiting payment or confirmed.");
    }
    await tx.payment.updateMany({ where: { bookingId, status: { in: ["INITIATED", "PENDING"] } }, data: { status: "CANCELLED" } });
    const changed = await tx.booking.updateMany({
      where: { id: booking.id, customerId, status: booking.status, startAt: { gt: now } },
      data: { status: "CANCELLED", holdExpiresAt: null },
    });
    if (changed.count !== 1) throw new AppError(409, "BOOKING_CANNOT_BE_CANCELLED", "This booking was updated by another request.");
    return { bookingId, status: "CANCELLED" as const };
  });
}

export async function createBookingReview(customerId: string, bookingId: string, input: { rating: number; comment: string }) {
  const booking = await getPrismaClient().booking.findFirst({
    where: { id: bookingId, customerId },
    select: { id: true, organizationId: true, vehicleId: true, status: true },
  });
  if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  if (booking.status !== "COMPLETED") throw new AppError(409, "BOOKING_NOT_REVIEWABLE", "You can review a vehicle after the rental is completed.");
  try {
    return await getPrismaClient().review.create({
      data: {
        bookingId: booking.id,
        organizationId: booking.organizationId,
        vehicleId: booking.vehicleId,
        customerId,
        rating: input.rating,
        comment: input.comment,
      },
      select: { id: true, rating: true, comment: true, createdAt: true },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) throw new AppError(409, "REVIEW_ALREADY_EXISTS", "A review has already been submitted for this booking.");
    throw error;
  }
}
