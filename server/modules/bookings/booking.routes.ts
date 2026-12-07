import { Router } from "express";
import { bookingDatesSchema } from "../../../shared/bookings.js";
import { AppError } from "../../errors/app-error.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireSameOrigin } from "../../security/origin.js";
import { createBooking, getCustomerBooking, listCustomerBookings, quoteBooking } from "./booking.service.js";
import { startCheckout } from "../payments/payment.service.js";
import { cancelCustomerBooking, createBookingReview } from "./customer-booking.service.js";
import { reviewRequestSchema } from "../../../shared/phase5.js";
import { sslCheckoutDetailsSchema } from "../../../shared/payments.js";
import { configuredPaymentProvider } from "../payments/payment.service.js";

export const bookingRouter = Router();
export const customerBookingsRouter = Router();

function parseDates(value: unknown) {
  const parsed = bookingDatesSchema.safeParse(value);
  if (!parsed.success) throw new AppError(400, "INVALID_REQUEST", "Vehicle and rental dates are required.");
  return parsed.data;
}

bookingRouter.post("/quote", async (request, response) => {
  response.json({ quote: await quoteBooking(parseDates(request.body)) });
});

bookingRouter.post("/", requireAuth, requireSameOrigin, async (request, response) => {
  const booking = await createBooking(request.auth!.userId, parseDates(request.body));
  response.status(201).json({ booking });
});

bookingRouter.post("/:bookingId/checkout", requireAuth, requireSameOrigin, async (request, response) => {
  const id = request.params.bookingId;
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new AppError(400, "INVALID_REQUEST", "Booking ID is invalid.");
  }
  const provider = configuredPaymentProvider();
  let billingDetails;
  if (provider === "sslcommerz") {
    const parsed = sslCheckoutDetailsSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError(400, "INVALID_PAYMENT_DETAILS", "Phone number and billing address are required.");
    }
    billingDetails = parsed.data;
  }
  response.json({ checkout: await startCheckout(request.auth!.userId, id, billingDetails) });
});

customerBookingsRouter.get("/bookings", requireAuth, async (request, response) => {
  response.json({ bookings: await listCustomerBookings(request.auth!.userId) });
});

bookingRouter.get("/:bookingId", requireAuth, async (request, response) => {
  const id = request.params.bookingId;
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new AppError(400, "INVALID_REQUEST", "Booking ID is invalid.");
  }
  response.json({ booking: await getCustomerBooking(request.auth!.userId, id) });
});

bookingRouter.post("/:bookingId/cancel", requireAuth, requireSameOrigin, async (request, response) => {
  const id = request.params.bookingId;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) throw new AppError(400, "INVALID_REQUEST", "Booking ID is invalid.");
  response.json({ booking: await cancelCustomerBooking(request.auth!.userId, id) });
});

bookingRouter.post("/:bookingId/reviews", requireAuth, requireSameOrigin, async (request, response) => {
  const id = request.params.bookingId;
  const parsed = reviewRequestSchema.safeParse(request.body);
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id) || !parsed.success) throw new AppError(400, "INVALID_REQUEST", "Review details are invalid.");
  const review = await createBookingReview(request.auth!.userId, id, parsed.data);
  response.status(201).json({ review });
});
