import { z } from "zod";

export const demoPaymentOutcomeSchema = z.enum(["success", "failure", "cancellation"]);

export const paymentProviderSchema = z.enum(["mock", "sslcommerz", "disabled"]);

export const paymentProviderResponseSchema = z.object({
  provider: paymentProviderSchema,
});

export const sslCheckoutDetailsSchema = z.object({
  phone: z.string().trim().min(7).max(20).regex(/^\+?[0-9 ()-]+$/),
  address: z.string().trim().min(3).max(50),
  city: z.string().trim().min(2).max(50),
  postcode: z.string().trim().min(2).max(30),
});

export const checkoutResponseSchema = z.object({
  bookingId: z.string().uuid(),
  paymentId: z.string().uuid(),
  provider: z.enum(["mock", "sslcommerz"]),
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
export type PaymentProviderName = z.infer<typeof paymentProviderSchema>;
export type SslCheckoutDetails = z.infer<typeof sslCheckoutDetailsSchema>;
export type CheckoutResponse = z.infer<typeof checkoutResponseSchema>;
export type MockPaymentResult = z.infer<typeof mockPaymentResultSchema>;
