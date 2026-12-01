import { useState, type FormEvent } from "react";
import { Route, Routes } from "react-router-dom";
import { AuthPage, DashboardPage } from "./auth/AuthPages.js";
import { AuthProvider } from "./auth/AuthContext.js";
import { SiteFooter, SiteHeader } from "./components/SiteChrome.js";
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

function App() {
  return (
    <AuthProvider>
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
    </AuthProvider>
  );
}

function LandingPage() {
  const [destination, setDestination] = useState("");
  const [appliedDestination, setAppliedDestination] = useState("");

  function searchFleets(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedDestination(destination.trim());
    document.getElementById("rental-companies")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen overflow-hidden bg-[#f7f8f5] text-[#202923]">
        <section className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-7 lg:px-10 lg:pt-8">
          <div className="relative isolate flex min-h-[490px] overflow-hidden rounded-[30px] bg-[#14231d] sm:min-h-[550px] sm:rounded-[38px] lg:min-h-[590px]">
            <img
              alt=""
              aria-hidden="true"
              className="absolute inset-0 -z-20 size-full object-cover object-center"
              fetchPriority="high"
              src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=2200&q=85"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(10,22,17,.88)_0%,rgba(10,22,17,.68)_42%,rgba(10,22,17,.06)_100%),linear-gradient(0deg,rgba(10,22,17,.36),transparent_44%)]"
            />
            <div className="flex w-full flex-col justify-center px-6 py-12 sm:px-10 lg:px-16">
              <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[.17em] text-white/90 backdrop-blur">
                <span className="size-1.5 rounded-full bg-[#c4f06b]" />
                Your next drive starts here
              </p>
              <h1 className="mt-6 max-w-2xl text-5xl font-semibold leading-[1.02] tracking-[-.055em] text-white sm:text-6xl lg:text-[4.5rem]">
                Find your
                <br />
                <span className="font-serif font-normal italic text-[#c4f06b]">
                  kind of drive.
                </span>
              </h1>
              <p className="mt-5 max-w-lg text-sm leading-6 text-white/80 sm:text-base sm:leading-7">
                The right car makes the whole trip. Explore local rental fleets,
                compare your options, and book with confidence.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-medium text-white/80 sm:text-sm">
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-[#c4f06b] text-[11px] text-[#1a3022]">✓</span>
                  Straightforward daily pricing
                </span>
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-[#c4f06b] text-[11px] text-[#1a3022]">✓</span>
                  Instant availability checks
                </span>
              </div>
            </div>
            <div className="absolute bottom-5 right-5 hidden max-w-[220px] rounded-2xl border border-white/20 bg-[#14231d]/55 px-4 py-3 text-white shadow-xl backdrop-blur-md sm:block lg:bottom-8 lg:right-8">
              <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-white/65">Make room for</p>
              <p className="mt-1 text-sm font-semibold">wherever the road goes.</p>
            </div>
          </div>

          <form
            className="relative z-10 mx-auto -mt-7 grid max-w-5xl gap-3 rounded-2xl border border-[#e7eae4] bg-white p-3 shadow-[0_24px_70px_-38px_rgba(22,40,28,.32)] sm:grid-cols-[1fr_auto] sm:items-end sm:gap-4 sm:rounded-[22px] sm:p-4"
            onSubmit={searchFleets}
          >
            <label className="block min-w-0 px-2 py-1 sm:px-3">
              <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#718078]">
                <svg aria-hidden="true" className="size-4 fill-none stroke-[#39714e]" strokeWidth="1.7" viewBox="0 0 20 20">
                  <path d="M16 8.3c0 4.3-6 9-6 9s-6-4.7-6-9a6 6 0 1 1 12 0Z" />
                  <circle cx="10" cy="8" r="2" />
                </svg>
                Pickup location
              </span>
              <input
                aria-label="Search rental fleets by pickup location"
                className="mt-1.5 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[#24352b] outline-none placeholder:font-normal placeholder:text-[#9aa39c] focus:ring-0"
                onChange={(event) => setDestination(event.target.value)}
                placeholder="City, neighborhood, or rental company"
                value={destination}
              />
            </label>
            <button
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#c4f06b] px-6 text-sm font-bold text-[#1e3426] transition hover:bg-[#b6e65a] focus-visible:outline-[#244b35] sm:min-w-44"
              type="submit"
            >
              Explore cars
              <span aria-hidden="true">→</span>
            </button>
          </form>
        </section>

        <section className="mx-auto max-w-[1440px] px-5 pb-3 pt-16 sm:px-8 lg:px-12">
          <div className="grid gap-5 rounded-2xl border border-[#e8ebe5] bg-white px-5 py-5 sm:grid-cols-3 sm:px-7">
            <Feature title="Find your fit" description="Browse local cars by style, seats, and price." />
            <Feature title="Know before you go" description="See availability and your full quote up front." />
            <Feature title="Book in a few steps" description="Reserve your dates and manage your trip online." />
          </div>
        </section>

        <StorefrontDirectory
          destination={appliedDestination}
          onClearSearch={() => {
            setAppliedDestination("");
            setDestination("");
          }}
        />
      </main>
      <SiteFooter />
    </>
  );
}

function Feature({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex gap-3.5">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-[#edf4e9] text-sm font-bold text-[#39714e]">✓</span>
      <div>
        <h2 className="text-sm font-semibold text-[#293a2f]">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-[#718078]">{description}</p>
      </div>
    </div>
  );
}

export default App;
