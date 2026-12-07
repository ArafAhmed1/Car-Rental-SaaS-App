import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SslCommerzPaymentProvider,
} from "./sslcommerz-payment.provider.js";

const checkoutInput = {
  bookingId: "7d17db86-7d50-49ab-a847-c10375256e67",
  paymentId: "a0b27a17-3743-4fdb-9a65-2c2d47f8032d",
  amountMinor: 125_050,
  currency: "BDT",
  customerId: "65523304-c320-4f87-8fed-b0b0bbfca9bb",
  customerName: "DriveSuite Customer",
  customerEmail: "customer@example.test",
  billingDetails: {
    phone: "+8801712345678",
    address: "12 Example Road",
    city: "Dhaka",
    postcode: "1207",
  },
};

function configureSandbox() {
  vi.stubEnv("PAYMENT_PROVIDER", "sslcommerz");
  vi.stubEnv("SSLCOMMERZ_STORE_ID", "test-store");
  vi.stubEnv("SSLCOMMERZ_STORE_PASSWORD", "test-password");
  vi.stubEnv("SSLCOMMERZ_IS_SANDBOX", "true");
  vi.stubEnv("APP_URL", "https://rental.example");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("SSLCommerz sandbox provider", () => {
  it("creates a sandbox session with server-owned amount and callback URLs", async () => {
    configureSandbox();
    let requestBody = "";
    let requestUrl = "";
    const fetcher: typeof fetch = async (input, init) => {
      requestUrl = String(input);
      requestBody = String(init?.body);
      return Response.json({
        status: "SUCCESS",
        GatewayPageURL: "https://sandbox.sslcommerz.com/gwprocess/v4/gw.php?Q=test",
      });
    };

    const checkout = await new SslCommerzPaymentProvider(fetcher).createCheckout(checkoutInput);
    const form = new URLSearchParams(requestBody);

    expect(requestUrl).toBe("https://sandbox.sslcommerz.com/gwprocess/v4/api.php");
    expect(form.get("total_amount")).toBe("1250.50");
    expect(form.get("currency")).toBe("BDT");
    expect(form.get("cus_phone")).toBe(checkoutInput.billingDetails.phone);
    expect(form.get("value_a")).toBe(checkoutInput.paymentId);
    expect(form.get("success_url")).toBe(
      "https://rental.example/api/v1/payments/sslcommerz/success",
    );
    expect(checkout.providerTransactionId).toMatch(/^[a-f0-9]{24}$/);
    expect(checkout.checkoutUrl).toBe(
      "https://sandbox.sslcommerz.com/gwprocess/v4/gw.php?Q=test",
    );
  });

  it("rejects checkout URLs outside the configured sandbox host", async () => {
    configureSandbox();
    const fetcher: typeof fetch = async () =>
      Response.json({
        status: "SUCCESS",
        GatewayPageURL: "https://attacker.example/checkout",
      });

    await expect(
      new SslCommerzPaymentProvider(fetcher).createCheckout(checkoutInput),
    ).rejects.toMatchObject({ code: "PAYMENT_GATEWAY_INVALID_RESPONSE" });
  });

  it("verifies and parses the gateway validation result", async () => {
    configureSandbox();
    let requestUrl = "";
    const fetcher: typeof fetch = async (input) => {
      requestUrl = String(input);
      return Response.json({
        status: "VALID",
        tran_id: "transaction-123",
        val_id: "validation-123",
        amount: "1250.50",
        currency: "BDT",
        risk_level: "0",
        bank_tran_id: "bank-123",
      });
    };

    const result = await new SslCommerzPaymentProvider(fetcher).validatePayment("validation-123");
    const url = new URL(requestUrl);

    expect(url.origin).toBe("https://sandbox.sslcommerz.com");
    expect(url.searchParams.get("store_passwd")).toBe("test-password");
    expect(result).toEqual({
      status: "VALID",
      transactionId: "transaction-123",
      validationId: "validation-123",
      amountMinor: 125_050,
      currency: "BDT",
      riskLevel: 0,
      bankTransactionId: "bank-123",
    });
  });

  it("enforces sandbox-only configuration and supported minimum amounts", async () => {
    configureSandbox();
    vi.stubEnv("SSLCOMMERZ_IS_SANDBOX", "false");
    await expect(
      new SslCommerzPaymentProvider(async () => Response.json({})).createCheckout(checkoutInput),
    ).rejects.toMatchObject({ code: "PAYMENT_SANDBOX_REQUIRED" });

    configureSandbox();
    await expect(
      new SslCommerzPaymentProvider(async () => Response.json({})).createCheckout({
        ...checkoutInput,
        amountMinor: 999,
      }),
    ).rejects.toMatchObject({ code: "PAYMENT_AMOUNT_UNSUPPORTED" });
  });
});
