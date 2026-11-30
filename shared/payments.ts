import { z } from "zod";

export const demoPaymentOutcomeSchema = z.enum(["success", "failure", "cancellation"]);

export const checkoutResponseSchema = z.object({
  bookingId: z.string().uuid(),
  paymentId: z.string().uuid(),
  provider: z.literal("mock"),
  checkoutUrl: z.string().url(),
  amountMinor: z.number().int().nonnegative(),
  currency: z.string().length(3),
  status: z.enum(["PENDING"]),
});

export const completeMockPaymentRequestSchema = z.object({
  outcome: demoPaymentOutcomeSchema,
});

export const mockPaymentResultSchema = z.object({
  bookingId: z.string().uuid(),
  paymentId: z.string().uuid(),
  bookingStatus: z.enum(["PENDING_PAYMENT", "CONFIRMED"]),
  paymentStatus: z.enum(["FAILED", "CANCELLED", "SUCCEEDED"]),
  eventId: z.string().uuid(),
});

export type DemoPaymentOutcome = z.infer<typeof demoPaymentOutcomeSchema>;
export type CheckoutResponse = z.infer<typeof checkoutResponseSchema>;
export type MockPaymentResult = z.infer<typeof mockPaymentResultSchema>;
