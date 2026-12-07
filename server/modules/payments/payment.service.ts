import { randomUUID } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client.js";
import type {
  DemoPaymentOutcome,
  PaymentProviderName,
  SslCheckoutDetails,
} from "../../../shared/payments.js";
import { getPrismaClient } from "../../db/client.js";
import { AppError } from "../../errors/app-error.js";
import { MockPaymentProvider } from "./providers/mock-payment.provider.js";
import {
  SslCommerzPaymentProvider,
  sslCommerzEnabled,
} from "./providers/sslcommerz-payment.provider.js";
import type { PaymentProvider, PaymentVerification } from "./payment.types.js";

const mockPaymentProvider = new MockPaymentProvider();
const sslCommerzProvider = new SslCommerzPaymentProvider();

export function mockPaymentsEnabled(): boolean {
  return (process.env.PAYMENT_PROVIDER ?? "mock") === "mock" &&
    process.env.ALLOW_MOCK_PAYMENTS === "true";
}

function ensureMockPaymentsEnabled(): void {
  if (!mockPaymentsEnabled()) {
    throw new AppError(404, "PAYMENTS_UNAVAILABLE", "Demo payment is not available.");
  }
}

export function configuredPaymentProvider(): PaymentProviderName {
  if ((process.env.PAYMENT_PROVIDER ?? "mock") === "sslcommerz") {
    return sslCommerzEnabled() ? "sslcommerz" : "disabled";
  }
  return mockPaymentsEnabled() ? "mock" : "disabled";
}

function mockCheckoutUrl(bookingId: string): string {
  return new URL(`/checkout/${bookingId}`, process.env.APP_URL ?? "http://localhost:5173").toString();
}

function storedProviderName(value: string): "mock" | "sslcommerz" {
  if (value === "mock" || value === "sslcommerz") return value;
  throw new AppError(500, "PAYMENT_PROVIDER_INVALID", "Stored payment provider is invalid.");
}

export async function startCheckout(
  customerId: string,
  bookingId: string,
  billingDetails?: SslCheckoutDetails,
) {
  const db = getPrismaClient();
  const booking = await db.booking.findFirst({
    where: { id: bookingId, customerId },
    select: {
      id: true,
      customerId: true,
      totalMinor: true,
      currency: true,
      status: true,
      holdExpiresAt: true,
      customer: { select: { name: true, email: true } },
      payments: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  if (booking.status !== "PENDING_PAYMENT" || !booking.holdExpiresAt || booking.holdExpiresAt <= new Date()) {
    throw new AppError(409, "BOOKING_NOT_PAYABLE", "This booking is no longer awaiting payment.");
  }

  const payment = booking.payments[0];
  if (!payment) throw new AppError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
  if (payment.status === "PENDING" && payment.providerTransactionId) {
    const storedUrl = payment.checkoutUrl ??
      (payment.provider === "mock" ? mockCheckoutUrl(booking.id) : null);
    if (!storedUrl) {
      throw new AppError(503, "PAYMENT_CHECKOUT_UNAVAILABLE", "The existing payment checkout cannot be resumed.");
    }
    return {
      bookingId: booking.id,
      paymentId: payment.id,
      provider: storedProviderName(payment.provider),
      checkoutUrl: storedUrl,
      amountMinor: payment.amountMinor,
      currency: payment.currency.trim(),
      status: "PENDING" as const,
    };
  }
  if (payment.status !== "INITIATED" && payment.status !== "FAILED" && payment.status !== "CANCELLED") {
    throw new AppError(409, "PAYMENT_ALREADY_PROCESSED", "This payment has already been processed.");
  }
  if (payment.amountMinor !== booking.totalMinor || payment.currency.trim() !== booking.currency.trim()) {
    throw new AppError(409, "PAYMENT_AMOUNT_MISMATCH", "Payment amount does not match the booking.");
  }

  const selectedProvider = configuredPaymentProvider();
  if (selectedProvider === "disabled") {
    throw new AppError(404, "PAYMENTS_UNAVAILABLE", "Checkout is not available.");
  }

  const provider = selectedProvider === "sslcommerz"
    ? sslCommerzProvider
    : mockPaymentProvider;
  const session = await provider.createCheckout({
    bookingId: booking.id,
    paymentId: payment.id,
    amountMinor: payment.amountMinor,
    currency: payment.currency.trim(),
    customerId: booking.customerId,
    customerName: booking.customer.name,
    customerEmail: booking.customer.email,
    billingDetails,
  });
  const changed = await db.payment.updateMany({
    where: {
      id: payment.id,
      status: payment.status,
      providerTransactionId: payment.providerTransactionId,
    },
    data: {
      provider: provider.name,
      providerTransactionId: session.providerTransactionId,
      checkoutUrl: session.checkoutUrl,
      status: "PENDING",
    },
  });
  if (changed.count !== 1) {
    const latest = await db.payment.findUnique({
      where: { id: payment.id },
      select: { provider: true, providerTransactionId: true, checkoutUrl: true, status: true },
    });
    if (latest?.status === "PENDING" && latest.providerTransactionId && latest.checkoutUrl) {
      return {
        bookingId: booking.id,
        paymentId: payment.id,
        provider: storedProviderName(latest.provider),
        checkoutUrl: latest.checkoutUrl,
        amountMinor: payment.amountMinor,
        currency: payment.currency.trim(),
        status: "PENDING" as const,
      };
    }
    throw new AppError(409, "PAYMENT_ALREADY_PROCESSED", "This payment has already been processed.");
  }

  return {
    bookingId: booking.id,
    paymentId: payment.id,
    provider: storedProviderName(provider.name),
    checkoutUrl: session.checkoutUrl,
    amountMinor: payment.amountMinor,
    currency: payment.currency.trim(),
    status: "PENDING" as const,
  };
}

export async function processSslCommerzCallback(
  transactionId: string,
  validationId: string,
) {
  const db = getPrismaClient();
  const existing = await db.payment.findFirst({
    where: { provider: "sslcommerz", providerTransactionId: transactionId },
    select: { id: true, amountMinor: true, currency: true },
  });
  if (!existing) {
    throw new AppError(404, "PAYMENT_NOT_FOUND", "SSLCommerz transaction was not found.");
  }

  const verification = await sslCommerzProvider.validatePayment(validationId);
  if (
    verification.transactionId !== transactionId ||
    verification.validationId !== validationId ||
    verification.amountMinor !== existing.amountMinor ||
    verification.currency.trim().toUpperCase() !== existing.currency.trim().toUpperCase()
  ) {
    throw new AppError(
      409,
      "PAYMENT_VERIFICATION_MISMATCH",
      "SSLCommerz transaction details do not match the booking.",
    );
  }

  let paymentStatus: "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  if (verification.status === "VALID" || verification.status === "VALIDATED") {
    paymentStatus = "SUCCEEDED";
  } else if (verification.status === "FAILED") {
    paymentStatus = "FAILED";
  } else if (
    verification.status === "CANCELLED" ||
    verification.status === "EXPIRED" ||
    verification.status === "UNATTEMPTED"
  ) {
    paymentStatus = "CANCELLED";
  } else {
    throw new AppError(
      409,
      "PAYMENT_NOT_VERIFIED",
      "SSLCommerz has not verified this transaction.",
    );
  }

  const riskReview = paymentStatus === "SUCCEEDED" && verification.riskLevel === 1;
  if (riskReview) paymentStatus = "PENDING";

  return db.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { id: existing.id, provider: "sslcommerz", providerTransactionId: transactionId },
      select: {
        id: true,
        bookingId: true,
        status: true,
        booking: {
          select: {
            status: true,
            holdExpiresAt: true,
          },
        },
      },
    });
    if (!payment) throw new AppError(404, "PAYMENT_NOT_FOUND", "SSLCommerz transaction was not found.");

    const now = new Date();
    const targetStatus = payment.status === "PENDING" ? paymentStatus : payment.status;
    await tx.paymentEvent.createMany({
      data: [{
        paymentId: payment.id,
        provider: "sslcommerz",
        providerEventId: validationId,
        eventType: `SSLCOMMERZ_${verification.status}`,
        payloadJson: {
          status: verification.status,
          transactionId,
          validationId,
          amountMinor: verification.amountMinor,
          currency: verification.currency,
          riskLevel: verification.riskLevel,
          bankTransactionId: verification.bankTransactionId,
        } satisfies Prisma.InputJsonValue,
        processedAt: now,
      }],
      skipDuplicates: true,
    });

    if (payment.status === "PENDING" && targetStatus !== "PENDING") {
      const changed = await tx.payment.updateMany({
        where: { id: payment.id, providerTransactionId: transactionId, status: "PENDING" },
        data: { status: targetStatus },
      });
      if (changed.count !== 1) {
        const latest = await tx.payment.findUnique({
          where: { id: payment.id },
          select: { status: true },
        });
        if (latest?.status !== targetStatus) {
          throw new AppError(409, "PAYMENT_ALREADY_PROCESSED", "This payment has already been processed.");
        }
      }

      if (changed.count === 1 && targetStatus === "SUCCEEDED") {
        const confirmed = await tx.booking.updateMany({
          where: {
            id: payment.bookingId,
            status: "PENDING_PAYMENT",
            holdExpiresAt: { gt: now },
          },
          data: { status: "CONFIRMED", holdExpiresAt: null },
        });
        if (confirmed.count !== 1 && payment.booking.status === "PENDING_PAYMENT") {
          await tx.booking.updateMany({
            where: {
              id: payment.bookingId,
              status: "PENDING_PAYMENT",
              holdExpiresAt: { lte: now },
            },
            data: { status: "EXPIRED", holdExpiresAt: null },
          });
        }
      } else if (
        changed.count === 1 &&
        payment.booking.status === "PENDING_PAYMENT" &&
        payment.booking.holdExpiresAt &&
        payment.booking.holdExpiresAt <= now
      ) {
        await tx.booking.updateMany({
          where: { id: payment.bookingId, status: "PENDING_PAYMENT", holdExpiresAt: { lte: now } },
          data: { status: "EXPIRED", holdExpiresAt: null },
        });
      }
    }

    const booking = await tx.booking.findUnique({
      where: { id: payment.bookingId },
      select: { status: true },
    });
    return {
      bookingId: payment.bookingId,
      paymentStatus: targetStatus,
      bookingStatus: booking?.status ?? payment.booking.status,
      riskReview,
    };
  });
}

function paymentStatusForOutcome(outcome: DemoPaymentOutcome) {
  if (outcome === "success") return "SUCCEEDED" as const;
  if (outcome === "failure") return "FAILED" as const;
  return "CANCELLED" as const;
}

function eventTypeForOutcome(outcome: DemoPaymentOutcome): string {
  if (outcome === "success") return "MOCK_PAYMENT_SUCCEEDED";
  if (outcome === "failure") return "MOCK_PAYMENT_FAILED";
  return "MOCK_PAYMENT_CANCELLED";
}

function verificationMatchesBooking(
  verification: PaymentVerification,
  expected: { amountMinor: number; currency: string },
): boolean {
  return verification.amountMinor === expected.amountMinor &&
    verification.currency.trim().toUpperCase() === expected.currency.trim().toUpperCase();
}

export async function completeMockPayment(
  customerId: string,
  paymentId: string,
  outcome: DemoPaymentOutcome,
  provider: PaymentProvider = mockPaymentProvider,
) {
  ensureMockPaymentsEnabled();
  if (provider.name !== "mock") {
    throw new AppError(503, "PAYMENT_PROVIDER_UNAVAILABLE", "The configured payment provider is not available.");
  }

  const result = await getPrismaClient().$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { id: paymentId, booking: { customerId } },
      select: {
        id: true,
        organizationId: true,
        bookingId: true,
        provider: true,
        providerTransactionId: true,
        amountMinor: true,
        currency: true,
        status: true,
        booking: {
          select: {
            customerId: true,
            totalMinor: true,
            currency: true,
            status: true,
            holdExpiresAt: true,
          },
        },
      },
    });
    if (!payment) throw new AppError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
    if (payment.provider !== "mock" || !payment.providerTransactionId) {
      throw new AppError(409, "PAYMENT_NOT_READY", "This payment is not ready for demo completion.");
    }
    if (payment.status !== "PENDING" || payment.booking.status !== "PENDING_PAYMENT") {
      throw new AppError(409, "PAYMENT_ALREADY_PROCESSED", "This payment has already been processed.");
    }

    const now = new Date();
    if (!payment.booking.holdExpiresAt || payment.booking.holdExpiresAt <= now) {
      await tx.booking.updateMany({
        where: { id: payment.bookingId, customerId, status: "PENDING_PAYMENT", holdExpiresAt: { lte: now } },
        data: { status: "EXPIRED", holdExpiresAt: null },
      });
      await tx.payment.updateMany({ where: { id: payment.id, status: "PENDING" }, data: { status: "CANCELLED" } });
      return { expired: true as const };
    }

    const expected = { amountMinor: payment.booking.totalMinor, currency: payment.booking.currency.trim() };
    if (
      payment.amountMinor !== expected.amountMinor ||
      payment.currency.trim().toUpperCase() !== expected.currency.toUpperCase()
    ) {
      throw new AppError(409, "PAYMENT_AMOUNT_MISMATCH", "Payment amount does not match the booking.");
    }

    const verification = await provider.verifyPayment({
      providerTransactionId: payment.providerTransactionId,
      amountMinor: payment.amountMinor,
      currency: payment.currency.trim(),
      outcome,
    });
    if (!verificationMatchesBooking(verification, expected)) {
      throw new AppError(409, "PAYMENT_VERIFICATION_MISMATCH", "Verified payment amount does not match the booking.");
    }
    if (verification.successful !== (outcome === "success")) {
      throw new AppError(409, "PAYMENT_VERIFICATION_FAILED", "Payment verification did not match the selected demo outcome.");
    }

    const paymentStatus = paymentStatusForOutcome(outcome);
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, status: "PENDING", providerTransactionId: payment.providerTransactionId },
      data: { status: paymentStatus },
    });
    if (changed.count !== 1) {
      throw new AppError(409, "PAYMENT_ALREADY_PROCESSED", "This payment has already been processed.");
    }

    let bookingStatus: "PENDING_PAYMENT" | "CONFIRMED" = "PENDING_PAYMENT";
    if (verification.successful) {
      const confirmed = await tx.booking.updateMany({
        where: {
          id: payment.bookingId,
          customerId,
          status: "PENDING_PAYMENT",
          holdExpiresAt: { gt: now },
        },
        data: { status: "CONFIRMED", holdExpiresAt: null },
      });
      if (confirmed.count !== 1) {
        throw new AppError(409, "BOOKING_NOT_PAYABLE", "This booking is no longer awaiting payment.");
      }
      bookingStatus = "CONFIRMED";
    }

    const eventId = randomUUID();
    await tx.paymentEvent.create({
      data: {
        paymentId: payment.id,
        provider: "mock",
        providerEventId: eventId,
        eventType: eventTypeForOutcome(outcome),
        payloadJson: { outcome } satisfies Prisma.InputJsonValue,
        processedAt: now,
      },
    });

    return {
      expired: false as const,
      bookingId: payment.bookingId,
      paymentId: payment.id,
      bookingStatus,
      paymentStatus,
      eventId,
    };
  });

  if (result.expired) {
    throw new AppError(409, "BOOKING_HOLD_EXPIRED", "This booking hold has expired.");
  }
  return result;
}
