import { Router } from "express";
import { z } from "zod";
import { completeMockPaymentRequestSchema } from "../../../shared/payments.js";
import { AppError } from "../../errors/app-error.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireSameOrigin } from "../../security/origin.js";
import { completeMockPayment } from "./payment.service.js";

export const paymentRouter = Router();
const paymentIdSchema = z.string().uuid();

paymentRouter.post("/mock/:paymentId/complete", requireAuth, requireSameOrigin, async (request, response) => {
  const paymentId = paymentIdSchema.safeParse(request.params.paymentId);
  const body = completeMockPaymentRequestSchema.safeParse(request.body);
  if (!paymentId.success || !body.success) {
    throw new AppError(400, "INVALID_REQUEST", "Payment completion details are invalid.");
  }
  const result = await completeMockPayment(request.auth!.userId, paymentId.data, body.data.outcome);
  response.json({ result });
});
