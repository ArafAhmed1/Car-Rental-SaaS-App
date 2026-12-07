import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  completeMockPaymentRequestSchema,
} from "../../../shared/payments.js";
import { AppError } from "../../errors/app-error.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireSameOrigin } from "../../security/origin.js";
import {
  completeMockPayment,
  configuredPaymentProvider,
  processSslCommerzCallback,
} from "./payment.service.js";

export const paymentRouter = Router();
const paymentIdSchema = z.string().uuid();

paymentRouter.get("/provider", (_request, response) => {
  response.json({ provider: configuredPaymentProvider() });
});

paymentRouter.post(
  ["/sslcommerz/success", "/sslcommerz/fail", "/sslcommerz/cancel"],
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }),
  async (request, response) => {
    const outcome = request.path.split("/").at(-1) ?? "callback";
    const transactionId = typeof request.body?.tran_id === "string"
      ? request.body.tran_id
      : "";
    const validationId = typeof request.body?.val_id === "string"
      ? request.body.val_id
      : "";
    if (!transactionId || !validationId) {
      response.redirect(303, callbackAppUrl("/customer/bookings?payment=unverified"));
      return;
    }

    try {
      const result = await processSslCommerzCallback(transactionId, validationId);
      const paymentResult = result.paymentStatus === "SUCCEEDED"
        ? result.bookingStatus === "CONFIRMED" ? "success" : "paid_unconfirmed"
        : result.paymentStatus === "FAILED"
          ? "failed"
          : result.paymentStatus === "CANCELLED"
            ? "cancelled"
            : result.riskReview ? "review" : "unverified";
      response.redirect(
        303,
        callbackAppUrl(`/checkout/${result.bookingId}?payment=${paymentResult}`),
      );
    } catch (error) {
      const errorName = error instanceof Error ? error.name : "UnknownError";
      console.error(`SSLCommerz ${outcome} callback could not be verified (${errorName}).`);
      response.redirect(303, callbackAppUrl("/customer/bookings?payment=unverified"));
    }
  },
);

paymentRouter.post(
  "/sslcommerz/ipn",
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }),
  async (request, response) => {
    const transactionId = typeof request.body?.tran_id === "string"
      ? request.body.tran_id
      : "";
    const validationId = typeof request.body?.val_id === "string"
      ? request.body.val_id
      : "";
    if (!transactionId || !validationId) {
      response.status(202).json({ received: true, verified: false });
      return;
    }

    const result = await processSslCommerzCallback(transactionId, validationId);
    response.json({
      received: true,
      verified: true,
      paymentStatus: result.paymentStatus,
      bookingStatus: result.bookingStatus,
    });
  },
);

paymentRouter.post("/mock/:paymentId/complete", requireAuth, requireSameOrigin, async (request, response) => {
  const paymentId = paymentIdSchema.safeParse(request.params.paymentId);
  const body = completeMockPaymentRequestSchema.safeParse(request.body);
  if (!paymentId.success || !body.success) {
    throw new AppError(400, "INVALID_REQUEST", "Payment completion details are invalid.");
  }
  const result = await completeMockPayment(request.auth!.userId, paymentId.data, body.data.outcome);
  response.json({ result });
});

function callbackAppUrl(path: string): string {
  const appUrl = process.env.APP_URL ?? "http://localhost:5173";
  return new URL(path, appUrl).href;
}
