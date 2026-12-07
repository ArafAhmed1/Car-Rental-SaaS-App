import type {
  DemoPaymentOutcome,
  SslCheckoutDetails,
} from "../../../shared/payments.js";

export interface CreateCheckoutInput {
  bookingId: string;
  paymentId: string;
  amountMinor: number;
  currency: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  billingDetails?: SslCheckoutDetails;
}

export interface CheckoutSession {
  checkoutUrl: string;
  providerTransactionId: string;
}

export interface PaymentVerification {
  successful: boolean;
  amountMinor: number;
  currency: string;
}

export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: CreateCheckoutInput): Promise<CheckoutSession>;
  verifyPayment(input: {
    providerTransactionId: string;
    amountMinor: number;
    currency: string;
    outcome: DemoPaymentOutcome;
  }): Promise<PaymentVerification>;
}
