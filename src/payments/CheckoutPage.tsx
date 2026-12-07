import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { checkoutResponseSchema, mockPaymentResultSchema, type CheckoutResponse, type DemoPaymentOutcome, type MockPaymentResult } from "../../shared/payments.js";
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
  return "The demo checkout could not be completed. Please try again.";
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

  async function startCheckout() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetchWithSession(`/api/v1/bookings/${encodeURIComponent(bookingId)}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (response.status === 401) {
        navigate("/login", { state: { returnTo: location.pathname } });
        return;
      }
      if (!response.ok) throw new Error(await responseMessage(response));
      const body: unknown = await response.json();
      if (typeof body !== "object" || body === null || !("checkout" in body)) throw new Error("Checkout response was invalid.");
      setCheckout(checkoutResponseSchema.parse(body.checkout));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The demo checkout could not be started.");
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

  return (
    <SiteLayout><main className="bg-[#f3f4f6] px-5 py-10 text-[#1f2937] sm:px-8">
      <section className="mx-auto max-w-xl rounded-3xl border border-[#e2e8f0] bg-white p-6 shadow-sm sm:p-9">
        <Link className="text-sm font-medium text-[#c2410c] hover:underline" to="/customer/bookings">← Your bookings</Link>
        <p className="mt-7 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm font-bold tracking-wide text-amber-950">
          DEMO PAYMENT — NO REAL MONEY IS CHARGED
        </p>
        <h1 className="mt-6 text-2xl font-semibold">Complete your demo checkout</h1>
        <p className="mt-2 text-sm leading-6 text-[#64748b]">
          This is a simulation for the DriveSuite portfolio demo. Do not enter card details; no card fields are used and no charge will be made.
        </p>

        {!checkout && !result && (
          <button className="mt-7 w-full rounded-xl bg-[#111827] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} onClick={() => void startCheckout()} type="button">
            {busy ? "Preparing demo checkout…" : "Start demo checkout"}
          </button>
        )}

        {checkout && !result && (
          <div className="mt-6 rounded-2xl bg-[#f3f4f6] p-5">
            <div className="flex items-center justify-between gap-4 text-sm">
              <span className="text-[#64748b]">Booking total</span>
              <strong>{moneyLabel(checkout.amountMinor, checkout.currency)}</strong>
            </div>
            <p className="mt-3 text-xs text-[#64748b]">Choose a simulated result. Each choice is verified and recorded by the server.</p>
            <div className="mt-5 grid gap-3">
              <form onSubmit={(event) => void completeCheckout(event, "success")}>
                <button className="w-full rounded-xl bg-[#111827] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">Simulate successful payment</button>
              </form>
              <form onSubmit={(event) => void completeCheckout(event, "failure")}>
                <button className="w-full rounded-xl border border-[#e2e8f0] px-4 py-3 text-sm font-semibold text-[#1f2937] disabled:opacity-60" disabled={busy} type="submit">Simulate failed payment</button>
              </form>
              <form onSubmit={(event) => void completeCheckout(event, "cancellation")}>
                <button className="w-full rounded-xl border border-[#e2e8f0] px-4 py-3 text-sm font-semibold text-[#1f2937] disabled:opacity-60" disabled={busy} type="submit">Cancel demo payment</button>
              </form>
            </div>
          </div>
        )}

        {outcomeMessage && <p aria-live="polite" className="mt-6 rounded-xl bg-[#ffedd5] p-4 text-sm font-medium text-[#c2410c]">{outcomeMessage}</p>}
        {message && <p aria-live="assertive" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800" role="alert">{message}</p>}
        {result && <Link className="mt-6 inline-flex rounded-xl bg-[#111827] px-4 py-3 text-sm font-semibold text-white" to="/customer/bookings">Return to your bookings</Link>}
      </section>
    </main></SiteLayout>
  );
}
