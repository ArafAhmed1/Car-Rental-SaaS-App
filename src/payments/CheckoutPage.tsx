import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  checkoutResponseSchema,
  mockPaymentResultSchema,
  paymentProviderResponseSchema,
  sslCheckoutDetailsSchema,
  type CheckoutResponse,
  type DemoPaymentOutcome,
  type MockPaymentResult,
  type PaymentProviderName,
} from "../../shared/payments.js";
import { fetchWithSession } from "../lib/api.js";
import { SiteLayout } from "../components/SiteChrome.js";

async function responseMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "error" in body) {
      const error = body.error;
      if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") return error.message;
    }
  } catch {
    // Use the generic message below for non-JSON errors.
  }
  return "Checkout could not be completed. Please try again.";
}

function moneyLabel(amountMinor: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amountMinor / 100);
}

export function CheckoutPage() {
  const { bookingId = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [checkout, setCheckout] = useState<CheckoutResponse | null>(null);
  const [result, setResult] = useState<MockPaymentResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [provider, setProvider] = useState<PaymentProviderName>("disabled");
  const [providerLoading, setProviderLoading] = useState(true);
  const paymentOutcome = new URLSearchParams(location.search).get("payment");

  useEffect(() => {
    let active = true;
    void fetch("/api/v1/payments/provider")
      .then(async (response) => {
        if (!response.ok) throw new Error("Checkout provider could not be loaded.");
        return paymentProviderResponseSchema.parse(await response.json());
      })
      .then((response) => {
        if (active) setProvider(response.provider);
      })
      .catch(() => {
        if (active) setMessage("Checkout is currently unavailable. Please try again later.");
      })
      .finally(() => {
        if (active) setProviderLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function startCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      let checkoutDetails = {};
      if (provider === "sslcommerz") {
        const formData = new FormData(event.currentTarget);
        const parsed = sslCheckoutDetailsSchema.safeParse({
          phone: formData.get("phone"),
          address: formData.get("address"),
          city: formData.get("city"),
          postcode: formData.get("postcode"),
        });
        if (!parsed.success) {
          throw new Error("Enter a valid phone number and billing address.");
        }
        checkoutDetails = parsed.data;
      }
      const response = await fetchWithSession(`/api/v1/bookings/${encodeURIComponent(bookingId)}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(checkoutDetails),
      });
      if (response.status === 401) {
        navigate("/login", { state: { returnTo: location.pathname } });
        return;
      }
      if (!response.ok) throw new Error(await responseMessage(response));
      const body: unknown = await response.json();
      if (typeof body !== "object" || body === null || !("checkout" in body)) throw new Error("Checkout response was invalid.");
      const session = checkoutResponseSchema.parse(body.checkout);
      setCheckout(session);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout could not be started.");
    } finally {
      setBusy(false);
    }
  }

  async function completeCheckout(event: FormEvent<HTMLFormElement>, outcome: DemoPaymentOutcome) {
    event.preventDefault();
    if (!checkout) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetchWithSession(`/api/v1/payments/mock/${checkout.paymentId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome }),
      });
      if (!response.ok) throw new Error(await responseMessage(response));
      const body: unknown = await response.json();
      if (typeof body !== "object" || body === null || !("result" in body)) throw new Error("Payment result was invalid.");
      setResult(mockPaymentResultSchema.parse(body.result));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The demo checkout could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  const outcomeMessage = result?.paymentStatus === "SUCCEEDED"
    ? "Demo payment succeeded. Your booking is confirmed."
    : result?.paymentStatus === "FAILED"
      ? "Demo payment failed. Your booking was not confirmed."
      : result?.paymentStatus === "CANCELLED"
        ? "Demo payment was cancelled. Your booking was not confirmed."
        : "";
  const gatewayMessage = paymentOutcome === "success"
    ? "Sandbox payment verified. Your booking is confirmed."
    : paymentOutcome === "paid_unconfirmed"
      ? "The sandbox payment was received, but the booking could not be confirmed. Contact the rental company before making another payment."
      : paymentOutcome === "failed"
        ? "The sandbox payment failed. Your booking was not confirmed."
        : paymentOutcome === "cancelled"
          ? "The sandbox payment was cancelled. Your booking was not confirmed."
          : paymentOutcome === "review"
            ? "The payment needs additional verification. Your booking is not confirmed yet."
            : paymentOutcome === "unverified"
              ? "We could not verify the payment status yet. Check your bookings before trying again."
              : "";

  return (
    <SiteLayout><main className="bg-[#f2f9fb] px-5 py-10 text-[#183b56] sm:px-8">
      <section className="mx-auto max-w-xl border-t-2 border-[#0891b2] bg-white p-6 sm:p-9">
        <Link className="text-sm font-medium text-[#0e7490] hover:underline" to="/customer/bookings">← Your bookings</Link>
        {provider === "mock" && (
          <p className="mt-7 rounded-none border border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm font-bold tracking-wide text-amber-950">
            DEMO PAYMENT — NO REAL MONEY IS CHARGED
          </p>
        )}
        {provider === "sslcommerz" && (
          <p className="mt-7 rounded-none border border-emerald-300 bg-emerald-50 px-4 py-3 text-center text-sm font-bold tracking-wide text-emerald-950">
            SSLCOMMERZ SANDBOX — TEST TRANSACTION ONLY
          </p>
        )}
        <h1 className="mt-6 text-2xl font-semibold">
          {provider === "sslcommerz" ? "Continue to secure checkout" : "Complete your checkout"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#536b7b]">
          {provider === "sslcommerz"
            ? "You will be redirected to SSLCommerz's hosted sandbox. Enter test payment details there; DriveSuite never handles card numbers or security codes."
            : "This demo simulates payment results. No card details are collected and no money is charged."}
        </p>

        {gatewayMessage && (
          <p aria-live="polite" className={`mt-5 rounded-none p-4 text-sm ${paymentOutcome === "success" ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950"}`} role="status">
            {gatewayMessage}
          </p>
        )}

        {!checkout && !result && !paymentOutcome && provider !== "disabled" && (
          <form className="mt-7 grid gap-4" onSubmit={(event) => void startCheckout(event)}>
            {provider === "sslcommerz" && (
              <>
                <label className="block text-sm font-medium">
                  Phone number
                  <input autoComplete="tel" className="mt-2 w-full border border-[#d2e5ea] bg-white px-3 py-2.5" name="phone" required />
                </label>
                <label className="block text-sm font-medium">
                  Billing address
                  <input autoComplete="street-address" className="mt-2 w-full border border-[#d2e5ea] bg-white px-3 py-2.5" maxLength={50} name="address" required />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    City
                    <input autoComplete="address-level2" className="mt-2 w-full border border-[#d2e5ea] bg-white px-3 py-2.5" maxLength={50} name="city" required />
                  </label>
                  <label className="block text-sm font-medium">
                    Postcode
                    <input autoComplete="postal-code" className="mt-2 w-full border border-[#d2e5ea] bg-white px-3 py-2.5" maxLength={30} name="postcode" required />
                  </label>
                </div>
                <p className="text-xs leading-5 text-[#536b7b]">These contact details are sent to SSLCommerz for this checkout only and are not saved to your DriveSuite account.</p>
              </>
            )}
            <button className="w-full rounded-none bg-[#123b5d] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">
              {busy
                ? "Preparing checkout…"
                : provider === "sslcommerz"
                  ? "Continue to SSLCommerz Sandbox"
                  : "Start demo checkout"}
            </button>
          </form>
        )}

        {provider === "disabled" && !providerLoading && !paymentOutcome && (
          <p className="mt-7 text-sm text-rose-800" role="alert">Checkout is not configured for this environment.</p>
        )}

        {checkout && !result && (
          <div className="mt-6 rounded-none bg-[#f2f9fb] p-5">
            <div className="flex items-center justify-between gap-4 text-sm">
              <span className="text-[#536b7b]">Booking total</span>
              <strong>{moneyLabel(checkout.amountMinor, checkout.currency)}</strong>
            </div>
            {checkout.provider === "sslcommerz" ? (
              <>
                <p className="mt-3 text-xs leading-5 text-[#536b7b]">You will complete this test transaction on SSLCommerz's hosted sandbox page. No real money is charged.</p>
                <button className="mt-5 w-full rounded-none bg-[#123b5d] px-4 py-3 text-sm font-semibold text-white" onClick={() => window.location.assign(checkout.checkoutUrl)} type="button">
                  Proceed to SSLCommerz Sandbox
                </button>
              </>
            ) : (
              <>
                <p className="mt-3 text-xs text-[#536b7b]">Choose a simulated result. Each choice is verified and recorded by the server.</p>
                <div className="mt-5 grid gap-3">
                  <form onSubmit={(event) => void completeCheckout(event, "success")}>
                    <button className="w-full rounded-none bg-[#123b5d] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">Simulate successful payment</button>
                  </form>
                  <form onSubmit={(event) => void completeCheckout(event, "failure")}>
                    <button className="w-full rounded-none border border-[#d2e5ea] px-4 py-3 text-sm font-semibold text-[#183b56] disabled:opacity-60" disabled={busy} type="submit">Simulate failed payment</button>
                  </form>
                  <form onSubmit={(event) => void completeCheckout(event, "cancellation")}>
                    <button className="w-full rounded-none border border-[#d2e5ea] px-4 py-3 text-sm font-semibold text-[#183b56] disabled:opacity-60" disabled={busy} type="submit">Cancel demo payment</button>
                  </form>
                </div>
              </>
            )}
          </div>
        )}

        {outcomeMessage && <p aria-live="polite" className="mt-6 rounded-none bg-[#cffafe] p-4 text-sm font-medium text-[#0e7490]">{outcomeMessage}</p>}
        {message && <p aria-live="assertive" className="mt-5 rounded-none bg-rose-50 p-4 text-sm text-rose-800" role="alert">{message}</p>}
        {(result || paymentOutcome) && <Link className="mt-6 inline-flex rounded-none bg-[#123b5d] px-4 py-3 text-sm font-semibold text-white" to="/customer/bookings">Return to your bookings</Link>}
      </section>
    </main></SiteLayout>
  );
}
