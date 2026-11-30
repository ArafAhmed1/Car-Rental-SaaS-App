import type { DemoPaymentOutcome } from "../../../../shared/payments.js";
import type { PaymentProvider } from "../payment.types.js";

export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";

  async createCheckout(input: {
    bookingId: string;
    amountMinor: number;
    currency: string;
    customerId: string;
  }) {
    const appUrl = process.env.APP_URL ?? "http://localhost:5173";
    const checkoutUrl = new URL(`/checkout/${input.bookingId}`, appUrl).toString();
    return {
      checkoutUrl,
      providerTransactionId: `mock_${input.bookingId}`,
    };
  }

  async verifyPayment(input: {
    providerTransactionId: string;
    amountMinor: number;
    currency: string;
    outcome: DemoPaymentOutcome;
  }) {
    if (!/^mock_[0-9a-f-]{36}$/i.test(input.providerTransactionId)) {
      throw new Error("Mock provider transaction is invalid.");
    }
    return {
      successful: input.outcome === "success",
      amountMinor: input.amountMinor,
      currency: input.currency,
    };
  }
}
