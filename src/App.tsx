import { useEffect, useState, type FormEvent } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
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
  FeaturedVehicleDiscovery,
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
      <ScrollToHash />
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

function ScrollToHash() {
  const { hash, key, pathname } = useLocation();

  useEffect(() => {
    if (!hash) return;

    document.getElementById(hash.slice(1))?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [hash, key, pathname]);

  return null;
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
      <main className="marketplace-page min-h-screen overflow-hidden text-[#1f2937]">
        <section className="mx-auto max-w-[1480px] px-3 pt-4 sm:px-6 sm:pt-6">
          <div className="relative isolate mb-12 flex min-h-[580px] overflow-hidden rounded-[30px] bg-[#111827] sm:min-h-[650px] sm:rounded-[38px] lg:min-h-[690px]">
            <img
              alt=""
              aria-hidden="true"
              className="absolute inset-0 -z-20 size-full object-cover object-center"
              fetchPriority="high"
              src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=2200&q=85"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(10,17,28,.91)_0%,rgba(10,17,28,.72)_40%,rgba(10,17,28,.12)_100%),linear-gradient(0deg,rgba(10,17,28,.54),transparent_60%)]"
            />
            <div className="flex w-full flex-col justify-center px-6 pb-32 pt-14 sm:px-10 sm:pb-36 lg:px-16">
              <p className="inline-flex w-fit items-center gap-2.5 rounded-full border border-white/20 bg-black/15 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[.19em] text-white/90 backdrop-blur-md sm:text-[11px]">
                <span className="size-2 rounded-full bg-[#f97316] shadow-[0_0_16px_rgba(249,115,22,.7)]" />
                Better journeys begin here
              </p>
              <h1 className="mt-7 max-w-3xl text-[2.4rem] font-semibold leading-[1.02] tracking-[-.07em] text-white sm:text-7xl sm:leading-[.99] lg:text-[6.25rem]">
                Take the scenic
                <br />
                route <span className="font-serif font-normal italic tracking-[-.065em] text-[#f97316]">
                  this time.
                </span>
              </h1>
              <p className="mt-6 max-w-lg text-sm leading-6 text-white/75 sm:text-base sm:leading-7">
                Find a car that fits the way you travel. Explore trusted local
                fleets, compare the details, and set off on your own terms.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-semibold text-white/80 sm:text-sm">
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="text-[#f97316]">✳</span>
                  Clear daily rates
                </span>
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="text-[#f97316]">✳</span>
                  Book with confidence
                </span>
              </div>
            </div>
            <div className="absolute bottom-24 right-8 hidden max-w-[225px] rounded-[20px] border border-white/20 bg-[#111827]/55 px-4 py-3.5 text-white shadow-xl backdrop-blur-md sm:block lg:bottom-28 lg:right-10">
              <p className="text-[9px] font-bold uppercase tracking-[.18em] text-white/55">A little more freedom</p>
              <p className="mt-1.5 text-sm font-semibold">Your plans. Your pace. Your ride.</p>
            </div>

            <form
              className="absolute inset-x-4 bottom-4 z-10 mx-auto grid max-w-4xl gap-2.5 rounded-[22px] border border-white/65 bg-white p-2.5 shadow-[0_25px_70px_-35px_rgba(0,0,0,.5)] sm:inset-x-8 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4 sm:rounded-[26px] sm:p-3"
              onSubmit={searchFleets}
            >
              <label className="flex min-w-0 items-center gap-3 px-3 py-2 sm:px-5">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#ffedd5] text-[#c2410c]">
                  <svg className="size-5 fill-none stroke-current" strokeWidth="1.7" viewBox="0 0 20 20">
                    <path d="M16 8.3c0 4.3-6 9-6 9s-6-4.7-6-9a6 6 0 1 1 12 0Z" />
                    <circle cx="10" cy="8" r="2" />
                  </svg>
                </span>
                <span className="block min-w-0 flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-[.15em] text-[#64748b]">Pickup location</span>
                  <input
                    aria-label="Search rental fleets by pickup location"
                    className="mt-1 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[#1f2937] outline-none placeholder:font-normal placeholder:text-[#64748b] focus:ring-0"
                    onChange={(event) => setDestination(event.target.value)}
                    placeholder="City, neighborhood, or rental company"
                    value={destination}
                  />
                </span>
              </label>
              <button
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-[17px] bg-[#f97316] px-6 text-sm font-bold text-[#111827] transition hover:bg-[#fb923c] focus-visible:outline-[#f97316] sm:min-w-48"
                type="submit"
              >
                Find a car <span aria-hidden="true">↗</span>
              </button>
            </form>
          </div>
        </section>

        <section className="mx-auto max-w-[1480px] px-5 pb-3 pt-8 sm:px-8 lg:px-12">
          <div className="grid gap-6 rounded-[28px] border border-[#e2e8f0] bg-white px-5 py-6 sm:grid-cols-3 sm:px-8 sm:py-7">
            <Feature title="Browse local fleets" description="Explore vehicles listed by rental teams in your area." />
            <Feature title="Check your dates" description="Get an availability check and price for your trip." />
            <Feature title="Manage your booking" description="Keep reservations and trip details together." />
          </div>
        </section>

        <FeaturedVehicleDiscovery />
        <HowItWorksSection />
        <StorefrontDirectory
          destination={appliedDestination}
          onClearSearch={() => {
            setAppliedDestination("");
            setDestination("");
          }}
        />
        <RentalFaqSection />
      </main>
      <SiteFooter />
    </>
  );
}

function HowItWorksSection() {
  const steps = [
    {
      number: "01",
      title: "Explore local fleets",
      description:
        "Browse rental teams and compare cars by category, seating, location, and daily rate.",
    },
    {
      number: "02",
      title: "Choose your dates",
      description:
        "Open a car listing, set your pickup and return times, and check its availability.",
    },
    {
      number: "03",
      title: "Reserve and go",
      description:
        "Review your quote, place a reservation, and keep track of the trip from your bookings.",
    },
  ];

  return (
    <section className="how-it-works-section py-16 sm:py-20">
      <div className="mx-auto max-w-[1480px] px-5 sm:px-8 lg:px-12">
        <div className="max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[.19em] text-[#f97316]">
            Simple from the start
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-.055em] text-[#1f2937] sm:text-4xl">
            Your next trip, in three steps.
          </h2>
          <p className="mt-3 text-sm leading-6 text-[#64748b]">
            From finding a local car to managing your reservation, the important
            details stay clear.
          </p>
        </div>
        <ol className="mt-9 grid gap-4 md:grid-cols-3">
          {steps.map((step) => (
            <li
              className="rounded-[24px] border border-[#e2e8f0] bg-white p-6 sm:p-7"
              key={step.number}
            >
              <span className="grid size-11 place-items-center rounded-full bg-[#111827] text-[11px] font-bold tracking-wide text-[#f97316]">
                {step.number}
              </span>
              <h3 className="mt-6 text-lg font-bold tracking-[-.025em] text-[#1f2937]">
                {step.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#64748b]">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function RentalFaqSection() {
  const faqs = [
    {
      question: "How do I check whether a car is available?",
      answer:
        "Choose a vehicle, enter your pickup and return times, and request a quote. DriveSuite checks those dates against existing reservations and maintenance blocks.",
    },
    {
      question: "What does the booking quote include?",
      answer:
        "The quote shows the daily rate, billable days, and total. Any discount or tax is displayed as its own line so you can review the breakdown before reserving.",
    },
    {
      question: "Is the checkout a real payment?",
      answer:
        "No. DriveSuite is a portfolio demonstration and checkout only simulates payment outcomes. It does not collect card details or charge real money.",
    },
    {
      question: "Can I cancel a reservation?",
      answer:
        "A customer can cancel a booking before pickup while it is awaiting payment or confirmed. Open My bookings to manage an eligible reservation.",
    },
    {
      question: "Where can I see my reservations?",
      answer:
        "Sign in and open My bookings to review your reservations, their status, and trip details.",
    },
  ];

  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto grid max-w-[1280px] gap-9 px-5 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:gap-16 lg:px-12">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.19em] text-[#f97316]">
            Good to know
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-.055em] text-[#1f2937] sm:text-4xl">
            A few helpful answers.
          </h2>
          <p className="mt-3 max-w-sm text-sm leading-6 text-[#64748b]">
            The details on availability, reservations, and demo checkout—before
            you set off.
          </p>
          <Link
            className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#c2410c] transition hover:gap-3"
            to="/#rental-companies"
          >
            Browse rental fleets <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="space-y-3">
          {faqs.map((faq) => (
            <details
              className="group rounded-[20px] border border-[#e2e8f0] bg-white px-5 py-4 open:border-[#f97316] sm:px-6"
              key={faq.question}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-left text-sm font-bold text-[#1f2937] [&::-webkit-details-marker]:hidden">
                {faq.question}
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ffedd5] text-lg font-normal text-[#c2410c] transition group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="max-w-2xl pt-3 pr-10 text-sm leading-6 text-[#64748b]">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Feature({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex gap-3.5">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#ffedd5] text-[11px] font-bold tracking-wide text-[#c2410c]">✳</span>
      <div>
        <h2 className="text-sm font-bold tracking-[-.01em] text-[#1f2937]">{title}</h2>
        <p className="mt-1.5 text-xs leading-5 text-[#64748b]">{description}</p>
      </div>
    </div>
  );
}

export default App;
