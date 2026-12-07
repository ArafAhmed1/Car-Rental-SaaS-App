import { randomBytes } from "node:crypto";
import { AppError } from "../../../errors/app-error.js";
import type { CreateCheckoutInput } from "../payment.types.js";

const sessionEndpoint = "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";
const validationEndpoint =
  "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php";

export interface SslCommerzValidation {
  status: string;
  transactionId: string;
  validationId: string;
  amountMinor: number;
  currency: string;
  riskLevel: number;
  bankTransactionId: string;
}

interface SslCommerzCredentials {
  storeId: string;
  storePassword: string;
  appUrl: URL;
}

function credentials(): SslCommerzCredentials {
  const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;
  const appUrlValue = process.env.APP_URL;

  if (!storeId || !storePassword || !appUrlValue) {
    throw new AppError(
      503,
      "PAYMENT_PROVIDER_MISCONFIGURED",
      "SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD, and APP_URL are required.",
    );
  }
  if (process.env.SSLCOMMERZ_IS_SANDBOX !== "true") {
    throw new AppError(
      503,
      "PAYMENT_SANDBOX_REQUIRED",
      "SSLCommerz is restricted to sandbox mode.",
    );
  }

  let appUrl: URL;
  try {
    appUrl = new URL(appUrlValue);
  } catch {
    throw new AppError(503, "APP_URL_INVALID", "APP_URL must be an absolute URL.");
  }
  if (
    appUrl.protocol !== "https:" &&
    appUrl.hostname !== "localhost" &&
    appUrl.hostname !== "127.0.0.1"
  ) {
    throw new AppError(503, "APP_URL_HTTPS_REQUIRED", "APP_URL must use HTTPS.");
  }

  return { storeId, storePassword, appUrl };
}

export function sslCommerzEnabled(): boolean {
  if ((process.env.PAYMENT_PROVIDER ?? "mock") !== "sslcommerz") {
    return false;
  }
  credentials();
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function responseJson(response: Response): Promise<unknown> {
  const body = await response.text();
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new AppError(
      502,
      "PAYMENT_GATEWAY_INVALID_RESPONSE",
      "SSLCommerz returned an invalid response.",
    );
  }
}

async function gatewayFetch(
  fetcher: typeof fetch,
  input: URL | string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetcher(input, init);
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`SSLCommerz gateway request failed (${errorName}).`);
    throw new AppError(
      502,
      "PAYMENT_GATEWAY_UNAVAILABLE",
      "Could not connect to the SSLCommerz sandbox.",
    );
  }
}

function amountMinorFromDecimal(value: unknown): number {
  if (typeof value !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(value)) {
    throw new AppError(
      502,
      "PAYMENT_GATEWAY_INVALID_RESPONSE",
      "SSLCommerz returned an invalid payment amount.",
    );
  }
  const [whole = "0", fraction = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount)) {
    throw new AppError(
      502,
      "PAYMENT_GATEWAY_INVALID_RESPONSE",
      "SSLCommerz returned an invalid payment amount.",
    );
  }
  return amount;
}

export class SslCommerzPaymentProvider {
  readonly name = "sslcommerz";

  constructor(private readonly fetcher: typeof fetch = fetch) {}

  async createCheckout(input: CreateCheckoutInput) {
    const config = credentials();
    const billing = input.billingDetails;
    if (!billing || !input.customerName || !input.customerEmail) {
      throw new AppError(
        400,
        "PAYMENT_DETAILS_REQUIRED",
        "Provide your phone number and billing address to continue.",
      );
    }
    if (input.currency.trim().toUpperCase() !== "BDT") {
      throw new AppError(
        400,
        "PAYMENT_CURRENCY_UNSUPPORTED",
        "SSLCommerz sandbox checkout currently accepts BDT bookings only.",
      );
    }
    if (
      input.amountMinor < 1_000 ||
      input.amountMinor > 50_000_000 ||
      !Number.isSafeInteger(input.amountMinor)
    ) {
      throw new AppError(
        400,
        "PAYMENT_AMOUNT_UNSUPPORTED",
        "SSLCommerz sandbox supports payments from BDT 10.00 to BDT 500,000.00.",
      );
    }
    if (input.customerEmail.length > 50) {
      throw new AppError(
        400,
        "PAYMENT_EMAIL_UNSUPPORTED",
        "The account email is too long for SSLCommerz checkout.",
      );
    }

    const transactionId = randomBytes(12).toString("hex");
    const callbackBase = new URL("/api/v1/payments/sslcommerz", config.appUrl);
    const payload = new URLSearchParams({
      store_id: config.storeId,
      store_passwd: config.storePassword,
      total_amount: (input.amountMinor / 100).toFixed(2),
      currency: "BDT",
      tran_id: transactionId,
      success_url: new URL("success", `${callbackBase.href}/`).href,
      fail_url: new URL("fail", `${callbackBase.href}/`).href,
      cancel_url: new URL("cancel", `${callbackBase.href}/`).href,
      ipn_url: new URL("ipn", `${callbackBase.href}/`).href,
      shipping_method: "NO",
      product_name: "Car rental booking",
      product_category: "Car rental",
      product_profile: "non-physical-goods",
      cus_name: input.customerName.slice(0, 50),
      cus_email: input.customerEmail,
      cus_add1: billing.address,
      cus_city: billing.city,
      cus_postcode: billing.postcode,
      cus_country: "Bangladesh",
      cus_phone: billing.phone,
      value_a: input.paymentId,
      value_b: input.bookingId,
    });

    const response = await gatewayFetch(this.fetcher, sessionEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: payload,
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new AppError(
        502,
        "PAYMENT_GATEWAY_UNAVAILABLE",
        "Could not start the SSLCommerz sandbox checkout.",
      );
    }

    const result = await responseJson(response);
    if (
      !isRecord(result) ||
      result.status !== "SUCCESS" ||
      typeof result.GatewayPageURL !== "string"
    ) {
      throw new AppError(
        502,
        "PAYMENT_GATEWAY_REJECTED",
        "SSLCommerz did not accept the checkout request.",
      );
    }

    let checkoutUrl: URL;
    try {
      checkoutUrl = new URL(result.GatewayPageURL);
    } catch {
      throw new AppError(
        502,
        "PAYMENT_GATEWAY_INVALID_RESPONSE",
        "SSLCommerz returned an invalid checkout URL.",
      );
    }
    if (
      checkoutUrl.protocol !== "https:" ||
      checkoutUrl.hostname !== "sandbox.sslcommerz.com"
    ) {
      throw new AppError(
        502,
        "PAYMENT_GATEWAY_INVALID_RESPONSE",
        "SSLCommerz returned an unexpected checkout URL.",
      );
    }

    return { checkoutUrl: checkoutUrl.href, providerTransactionId: transactionId };
  }

  async validatePayment(validationId: string): Promise<SslCommerzValidation> {
    const config = credentials();
    const url = new URL(validationEndpoint);
    url.search = new URLSearchParams({
      val_id: validationId,
      store_id: config.storeId,
      store_passwd: config.storePassword,
      format: "json",
    }).toString();

    const response = await gatewayFetch(this.fetcher, url, {
      method: "GET",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new AppError(
        502,
        "PAYMENT_GATEWAY_UNAVAILABLE",
        "Could not verify the SSLCommerz transaction.",
      );
    }

    const result = await responseJson(response);
    if (
      !isRecord(result) ||
      typeof result.status !== "string" ||
      typeof result.tran_id !== "string" ||
      typeof result.val_id !== "string" ||
      typeof result.currency !== "string" ||
      (typeof result.risk_level !== "string" &&
        typeof result.risk_level !== "number")
    ) {
      throw new AppError(
        502,
        "PAYMENT_GATEWAY_INVALID_RESPONSE",
        "SSLCommerz returned incomplete transaction details.",
      );
    }

    const riskLevel = Number(result.risk_level);
    if (!Number.isInteger(riskLevel) || (riskLevel !== 0 && riskLevel !== 1)) {
      throw new AppError(
        502,
        "PAYMENT_GATEWAY_INVALID_RESPONSE",
        "SSLCommerz returned an invalid risk level.",
      );
    }

    return {
      status: result.status,
      transactionId: result.tran_id,
      validationId: result.val_id,
      amountMinor: amountMinorFromDecimal(result.amount),
      currency: result.currency,
      riskLevel,
      bankTransactionId:
        typeof result.bank_tran_id === "string" ? result.bank_tran_id : "",
    };
  }
}
