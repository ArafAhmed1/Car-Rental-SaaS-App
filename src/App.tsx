import { useEffect, useState } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { healthResponseSchema } from "../shared/health.js";
import { AuthPage, DashboardPage } from "./auth/AuthPages.js";
import { CheckoutPage } from "./payments/CheckoutPage.js";
import {
  BusinessBookingsPage,
  BusinessCustomersPage,
  BusinessOverviewPage,
  BusinessStaffPage,
} from "./dashboard/BusinessPages.js";
import {
  FleetManagementPage,
  OrganizationStorefrontPage,
  StorefrontDirectory,
  VehicleDetailPage,
  VehicleListingPage,
  CustomerBookingsPage,
  CustomerBookingDetailsPage,
} from "./vehicles/VehiclePages.js";

type ApiStatus = "checking" | "online" | "offline";

function App() {
  return (
    <Routes>
      <Route element={<AuthPage mode="login" />} path="/login" />
      <Route element={<AuthPage mode="register" />} path="/register" />
      <Route element={<DashboardPage />} path="/dashboard" />
      <Route element={<CustomerBookingsPage />} path="/customer/bookings" />
      <Route element={<CustomerBookingDetailsPage />} path="/customer/bookings/:bookingId" />
      <Route element={<CheckoutPage />} path="/checkout/:bookingId" />
      <Route element={<BusinessOverviewPage />} path="/dashboard/:orgSlug" />
      <Route element={<BusinessBookingsPage />} path="/dashboard/:orgSlug/bookings" />
      <Route element={<BusinessCustomersPage />} path="/dashboard/:orgSlug/customers" />
      <Route element={<BusinessStaffPage />} path="/dashboard/:orgSlug/staff" />
      <Route element={<FleetManagementPage />} path="/dashboard/:orgSlug/vehicles" />
      <Route element={<OrganizationStorefrontPage />} path="/rent/:orgSlug" />
      <Route element={<VehicleListingPage />} path="/rent/:orgSlug/cars" />
      <Route
        element={<VehicleDetailPage />}
        path="/rent/:orgSlug/cars/:vehicleId"
      />
      <Route element={<LandingPage />} path="*" />
    </Routes>
  );
}

function LandingPage() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();

    async function checkApi() {
      try {
        const response = await fetch("/api/v1/health", {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Health request failed with status ${response.status}.`);
        }

        healthResponseSchema.parse(await response.json());
        setApiStatus("online");
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        console.error("Could not connect to the FleetFlow API.", error);
        setApiStatus("offline");
      }
    }

    void checkApi();
    return () => controller.abort();
  }, []);

  const statusText = {
    checking: "Checking API",
    online: "API connected",
    offline: "API unavailable",
  }[apiStatus];

  return (
    <main className="min-h-screen overflow-hidden bg-[#f5f7f4] text-[#202923]">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <a aria-label="FleetFlow home" className="flex items-center gap-3" href="/">
          <span className="grid size-10 place-items-center rounded-xl bg-[#174f3b] text-white">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.8">
              <path d="M3 13.5h18l-1.6-5a2 2 0 0 0-1.9-1.4H6.5a2 2 0 0 0-1.9 1.4L3 13.5Z" />
              <path d="M4.5 13.5v4m15-4v4M3 17.5h18M7 17.5v1m10-1v1" />
              <circle cx="7" cy="14.8" r=".7" />
              <circle cx="17" cy="14.8" r=".7" />
            </svg>
          </span>
          <span className="text-lg font-semibold tracking-tight">fleetflow</span>
        </a>
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-[#dce4dc] bg-white/70 px-3 py-2 text-xs font-medium text-[#526258] sm:flex">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${
                apiStatus === "online"
                  ? "bg-emerald-500"
                  : apiStatus === "offline"
                    ? "bg-rose-500"
                    : "animate-pulse bg-amber-400"
              }`}
            />
            <span aria-live="polite">{statusText}</span>
          </div>
          <Link
            className="rounded-xl px-3 py-2 text-sm font-medium text-[#526258] hover:bg-white"
            to="/login"
          >
            Sign in
          </Link>
          <Link
            className="rounded-xl bg-[#174f3b] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#103d2d]"
            to="/register"
          >
            Get started
          </Link>
        </div>
      </header>

      <section className="relative mx-auto grid w-full max-w-7xl gap-14 px-6 pb-20 pt-14 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:px-10 lg:pb-28 lg:pt-20">
        <div className="relative z-10">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d6e4d9] bg-[#edf4ee] px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#286448]">
            <span className="size-1.5 rounded-full bg-[#37825a]" />
            Rental operations, in sync
          </p>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.04] tracking-[-0.055em] sm:text-6xl lg:text-[4.5rem]">
            Run your fleet.
            <br />
            <span className="font-serif font-normal italic text-[#41815e]">
              Not around it.
            </span>
          </h1>
          <p className="mt-7 max-w-xl text-base leading-7 text-[#68746b] sm:text-lg sm:leading-8">
            A clearer way for independent rental teams to bring vehicles,
            bookings, and day-to-day operations together.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-[#69766d]">
            <span className="flex items-center gap-2">
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 fill-none stroke-[#41815e]" strokeWidth="1.8">
                <path d="m4 10 4 4 8-8" />
              </svg>
              One home for your fleet
            </span>
            <span className="hidden size-1 rounded-full bg-[#b8c2b9] sm:block" />
            <span>Built for rental teams</span>
          </div>
          <Link
            className="mt-9 inline-flex rounded-xl bg-[#174f3b] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#103d2d]"
            to="/register"
          >
            Create your rental workspace
          </Link>
          <a
            className="ml-3 mt-9 inline-flex rounded-xl border border-[#dce4dc] bg-white px-5 py-3 text-sm font-semibold text-[#286448] transition hover:bg-[#f8faf7]"
            href="#rental-companies"
          >
            Explore rental fleets
          </a>
        </div>

        <div className="relative mx-auto w-full max-w-[500px]">
          <div aria-hidden="true" className="absolute -right-14 -top-20 size-72 rounded-full bg-[#e2ece3] blur-3xl" />
          <div className="relative overflow-hidden rounded-[1.75rem] border border-[#e1e7df] bg-white p-3 shadow-[0_28px_90px_-40px_rgba(29,63,42,0.28)]">
            <div className="rounded-[1.2rem] bg-[#f8faf7] p-5 sm:p-7">
              <div className="flex items-center justify-between border-b border-[#e9eee8] pb-5">
                <div>
                  <p className="text-xs font-medium text-[#89938b]">Workspace preview</p>
                  <h2 className="mt-1 text-base font-semibold">Your rental business</h2>
                </div>
                <span className="rounded-full bg-[#e8f2e9] px-2.5 py-1 text-[11px] font-medium text-[#39714e]">
                  Getting started
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 py-5">
                <PreviewCard label="Vehicles" value="Fleet" icon="01" />
                <PreviewCard label="Reservations" value="Bookings" icon="02" />
                <PreviewCard label="Availability" value="Schedule" icon="03" />
                <PreviewCard label="Performance" value="Overview" icon="04" />
              </div>
              <div className="rounded-xl border border-dashed border-[#d7e1d7] bg-white px-4 py-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#edf4ee] text-[#39714e]">
                    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 fill-none stroke-current" strokeWidth="1.5">
                      <path d="M10 3v14M3 10h14" />
                    </svg>
                  </span>
                  <div>
                    <p className="text-sm font-medium">Your workspace starts here</p>
                    <p className="mt-1 text-xs leading-5 text-[#849087]">
                      Manage your fleet and share a public storefront. Booking
                      requests arrive in Phase 3.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div aria-hidden="true" className="absolute -bottom-5 -left-7 -z-10 size-28 rounded-full border border-[#dce7dc]" />
        </div>
      </section>

      <section className="border-y border-[#e4e9e3] bg-white/55">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-8 sm:grid-cols-3 sm:gap-6 lg:px-10">
          <Feature title="A calmer overview" description="Keep the moving parts of your rental operation in one place." />
          <Feature title="Made for your business" description="A dedicated workspace for each independent rental team." />
          <Feature title="Built in clear steps" description="A reliable foundation before the complex workflows arrive." />
        </div>
      </section>

      <StorefrontDirectory />

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-7 text-xs text-[#8a948b] sm:flex-row sm:items-center sm:justify-between lg:px-10">
        <span>FleetFlow · A car-rental SaaS portfolio project</span>
        <span>Demo payments only — no real transactions</span>
      </footer>
    </main>
  );
}

function PreviewCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: string;
}) {
  return (
    <div className="rounded-xl border border-[#e9eee8] bg-white p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-[#89938b]">{label}</span>
        <span className="text-[10px] font-medium tracking-wide text-[#9ba69d]">{icon}</span>
      </div>
      <p className="mt-3 text-sm font-semibold text-[#35433a]">{value}</p>
    </div>
  );
}

function Feature({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex gap-3">
      <span aria-hidden="true" className="mt-1 size-2 shrink-0 rounded-full bg-[#5c936f]" />
      <div>
        <h2 className="text-sm font-semibold text-[#35433a]">{title}</h2>
        <p className="mt-1.5 max-w-sm text-sm leading-6 text-[#768178]">{description}</p>
      </div>
    </div>
  );
}

export default App;
