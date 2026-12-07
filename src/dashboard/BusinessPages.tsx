import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import {
  authMeResponseSchema,
  apiErrorResponseSchema,
  type AuthMeResponse,
} from "../../shared/auth.js";
import {
  addStaffRequestSchema,
  dashboardOverviewSchema,
  organizationBookingListSchema,
  organizationCustomersSchema,
  organizationMembersSchema,
  staffRoleSchema,
  updateBookingStatusSchema,
  updateStaffRequestSchema,
} from "../../shared/phase5.js";
import { roleCan } from "../../shared/organization-permissions.js";
import { fetchWithSession } from "../lib/api.js";
import { useAuthSession } from "../auth/AuthContext.js";

type Membership = AuthMeResponse["memberships"][number];
type Overview = z.infer<typeof dashboardOverviewSchema>;
type StaffRole = "ADMIN" | "FLEET_MANAGER" | "BOOKING_AGENT";

async function messageFor(response: Response) {
  try {
    const parsed = apiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success) return parsed.data.error.message;
  } catch {
    return `Request failed (${response.status}).`;
  }
  return `Request failed (${response.status}).`;
}

function useBusinessMembership() {
  const { orgSlug = "" } = useParams();
  const navigate = useNavigate();
  const [membership, setMembership] = useState<Membership | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetchWithSession("/api/v1/auth/me").then(async (response) => {
      if (response.status === 401) {
        navigate("/login", { replace: true, state: { returnTo: window.location.pathname } });
        return null;
      }
      if (!response.ok) throw new Error(await messageFor(response));
      return authMeResponseSchema.parse(await response.json());
    }).then((account) => {
      if (!active || !account) return;
      const current = account.memberships.find((item) => item.slug === orgSlug) ?? null;
      setMembership(current);
      if (!current) setError("This rental workspace is not available to your account.");
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Workspace could not be loaded.");
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [navigate, orgSlug]);

  return { membership, busy, error, orgSlug };
}

function BusinessLayout({
  membership,
  orgSlug,
  title,
  children,
}: {
  membership: Membership;
  orgSlug: string;
  title: string;
  children: ReactNode;
}) {
  const { account, signOut } = useAuthSession();
  const navigate = useNavigate();
  const base = `/dashboard/${encodeURIComponent(orgSlug)}`;
  const nav: Array<[string, string]> = [
    ["Overview", base],
  ];
  if (roleCan(membership.role, "manageBookings")) {
    nav.push(["Bookings", `${base}/bookings`], ["Customers", `${base}/customers`]);
  }
  if (roleCan(membership.role, "manageVehicles")) nav.push(["Fleet", `${base}/vehicles`]);
  if (roleCan(membership.role, "manageStaff")) nav.push(["Staff", `${base}/staff`]);
  async function handleSignOut() {
    await signOut();
    navigate("/", { replace: true });
  }
  return (
    <div className="min-h-screen bg-[#f3f4f6] text-[#1f2937]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[270px] flex-col border-r border-white/5 bg-[#111827] px-5 py-6 text-white lg:flex">
        <Link className="flex items-center gap-3 px-2" to="/">
          <span className="grid size-10 place-items-center rounded-[15px] bg-[#f97316] text-[#111827]">
            <svg aria-hidden="true" className="size-5 fill-none stroke-current" strokeWidth="1.8" viewBox="0 0 24 24">
              <path d="M3 13.5h18l-1.6-5a2 2 0 0 0-1.9-1.4H6.5a2 2 0 0 0-1.9 1.4L3 13.5ZM4.5 13.5v4m15-4v4M3 17.5h18" />
            </svg>
          </span>
          <span className="text-lg font-bold tracking-[-.05em]">DriveSuite<span className="text-[#f97316]">.</span></span>
        </Link>
        <Link className="mt-9 rounded-[20px] border border-white/10 bg-white/[.055] p-4 transition hover:bg-white/[.09]" to="/dashboard">
          <span className="block text-[9px] font-bold uppercase tracking-[.18em] text-white/45">Workspace</span>
          <span className="mt-2 block truncate text-sm font-bold text-white">{membership.name}</span>
          <span className="mt-1 block text-xs capitalize text-white/55">{membership.role.replaceAll("_", " ").toLowerCase()}</span>
        </Link>
        <nav aria-label="Business dashboard" className="mt-8 space-y-1">
          <p className="mb-3 px-3 text-[9px] font-bold uppercase tracking-[.2em] text-white/35">Manage</p>
          {nav.map(([label, path], index) => (
            <NavLink
              className={({ isActive }) => `group flex items-center gap-3 rounded-2xl px-3 py-3 text-[13px] font-semibold transition ${isActive ? "bg-[#f97316] text-[#111827]" : "text-white/65 hover:bg-white/[.07] hover:text-white"}`}
              end={label === "Overview"}
              key={label}
              to={path}
            >
              <span aria-hidden="true" className={`grid size-8 place-items-center rounded-xl text-[11px] ${index === 0 ? "bg-black/[.06]" : "bg-white/[.08]"}`}>
                {["◫", "▤", "♙", "▦", "♧"][index % 5]}
              </span>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto rounded-[22px] bg-[#f97316] p-4 text-[#111827]">
          <p className="text-xs font-bold">Your storefront is live</p>
          <p className="mt-1 text-xs leading-5 text-[#1f2937]/75">Customers can browse your published vehicles.</p>
          <Link className="mt-3 inline-flex text-xs font-bold hover:underline" to={`/rent/${encodeURIComponent(orgSlug)}`}>
            Open storefront <span aria-hidden="true" className="ml-1">↗</span>
          </Link>
        </div>
        <div className="mt-4 flex items-center gap-3 border-t border-white/10 pt-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-sm font-bold text-[#f97316]">
            {account?.user.name.trim().slice(0, 1).toUpperCase() || "U"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{account?.user.name ?? "Account"}</p>
            <p className="truncate text-[10px] text-white/45">{account?.user.email ?? ""}</p>
          </div>
          <button aria-label="Sign out" className="rounded-lg p-2 text-xs font-semibold text-white/55 transition hover:bg-rose-400/10 hover:text-rose-200" onClick={() => void handleSignOut()} title="Sign out" type="button">↗</button>
        </div>
      </aside>
      <div className="lg:pl-[270px]">
        <header className="sticky top-0 z-20 border-b border-[#e2e8f0] bg-[#f3f4f6]/90 backdrop-blur-xl">
          <div className="mx-auto flex min-h-[72px] max-w-[1500px] items-center justify-between gap-4 px-5 sm:px-8 xl:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <Link className="text-sm font-bold tracking-tight text-[#1f2937] lg:hidden" to="/">DriveSuite<span className="text-[#f97316]">.</span></Link>
              <span className="hidden text-xs text-[#64748b] lg:block">{membership.name} <span className="mx-2">/</span></span>
              <h1 className="truncate text-sm font-bold text-[#1f2937] sm:text-base">{title}</h1>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <Link className="hidden rounded-full border border-[#e2e8f0] bg-white/70 px-4 py-2.5 text-xs font-bold text-[#64748b] transition hover:bg-white sm:inline-flex" to={`/rent/${encodeURIComponent(orgSlug)}`}>View storefront <span aria-hidden="true" className="ml-1">↗</span></Link>
              <Link aria-label="Back to workspaces" className="grid size-10 place-items-center rounded-full bg-[#111827] text-xs font-bold text-[#f97316] hover:bg-[#1f2937]" to="/dashboard">{account?.user.name.trim().slice(0, 1).toUpperCase() || "U"}</Link>
              <button aria-label="Sign out" className="rounded-full px-2.5 py-2 text-xs font-semibold text-[#64748b] hover:bg-rose-50 hover:text-rose-700 lg:hidden" onClick={() => void handleSignOut()} type="button">Sign out</button>
            </div>
          </div>
          <nav aria-label="Business dashboard" className="flex gap-1 overflow-x-auto border-t border-[#e2e8f0] px-4 py-2 lg:hidden">
            {nav.map(([label, path]) => (
              <NavLink className={({ isActive }) => `whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold ${isActive ? "bg-[#f97316] text-[#111827]" : "text-[#64748b] hover:bg-white"}`} end={label === "Overview"} key={label} to={path}>{label}</NavLink>
            ))}
          </nav>
        </header>
        <main className="mx-auto min-h-[calc(100vh-73px)] max-w-[1500px] px-5 py-8 sm:px-8 sm:py-10 xl:px-10">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#f97316]">Business workspace</p>
              <h2 className="mt-2 text-2xl font-bold tracking-[-.045em] text-[#1f2937] sm:text-[32px]">{title}</h2>
              <p className="mt-2 text-sm text-[#64748b]">A clear view of your rental operations.</p>
            </div>
            <span className="rounded-full border border-[#e2e8f0] bg-white px-3.5 py-2 text-[10px] font-bold uppercase tracking-wide text-[#64748b]">{membership.role.replaceAll("_", " ").toLowerCase()}</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

function BusinessGuard({ children, title }: { children: (membership: Membership, orgSlug: string) => ReactNode; title: string }) {
  const context = useBusinessMembership();
  if (context.busy) return <main className="grid min-h-screen place-items-center bg-[#f3f4f6] text-sm text-[#64748b]">Loading workspace…</main>;
  if (!context.membership) return <main className="mx-auto max-w-xl px-6 py-20 text-[#1f2937]"><h1 className="text-2xl font-semibold">Workspace unavailable</h1><p className="mt-3 text-sm text-[#64748b]">{context.error}</p><Link className="mt-5 inline-flex text-sm font-semibold text-[#c2410c]" to="/dashboard">Return to workspaces</Link></main>;
  return <BusinessLayout membership={context.membership} orgSlug={context.orgSlug} title={title}>{children(context.membership, context.orgSlug)}</BusinessLayout>;
}

export function BusinessOverviewPage() {
  return <BusinessGuard title="Business overview">{(membership, orgSlug) => <OverviewContent membership={membership} orgSlug={orgSlug} />}</BusinessGuard>;
}

function OverviewContent({ membership, orgSlug }: { membership: Membership; orgSlug: string }) {
  const organizationId = membership.organizationId;
  const [overview, setOverview] = useState<Overview | null>(null);
  const [message, setMessage] = useState("Loading your business metrics…");
  useEffect(() => {
    let active = true;
    void fetchWithSession(`/api/v1/organizations/${encodeURIComponent(organizationId)}/dashboard/overview`).then(async (response) => {
      if (!response.ok) throw new Error(await messageFor(response));
      const body: unknown = await response.json();
      if (typeof body !== "object" || body === null || !("overview" in body)) throw new Error("The dashboard response was invalid.");
      return dashboardOverviewSchema.parse(body.overview);
    }).then((data) => { if (active) { setOverview(data); setMessage(""); } }).catch((reason: unknown) => { if (active) setMessage(reason instanceof Error ? reason.message : "Metrics could not be loaded."); });
    return () => { active = false; };
  }, [organizationId]);

  if (!overview) return <p aria-live="polite" className="mt-6 rounded-xl border border-[#e2e8f0] bg-white p-5 text-sm text-[#64748b]">{message}</p>;
  const cards = [
    ["Bookings", String(overview.bookingCount), "All reservations for this business"],
    ["Fleet", String(overview.fleetCount), "Vehicles excluding archived cars"],
    ["Active rentals", String(overview.activeRentalCount), "Currently in progress"],
    ["Upcoming pickups", String(overview.upcomingPickupCount), "Confirmed pickups in the next seven days"],
    ...overview.demoRevenue.map((entry) => ["Demo revenue · " + entry.currency, new Intl.NumberFormat("en-BD", { style: "currency", currency: entry.currency }).format(entry.amountMinor / 100), "Recorded simulated payment successes"]),
  ];
  const actions: Array<[string, string, string, string]> = [];
  if (roleCan(membership.role, "manageBookings")) actions.push(["Review reservations", "See upcoming pickups and booking requests.", `/dashboard/${encodeURIComponent(orgSlug)}/bookings`, "Open bookings"]);
  if (roleCan(membership.role, "manageVehicles")) actions.push(["Manage your fleet", "Update listings, rates, and vehicle details.", `/dashboard/${encodeURIComponent(orgSlug)}/vehicles`, "Open fleet"]);
  actions.push(["View your storefront", "Check what customers see when they browse.", `/rent/${encodeURIComponent(orgSlug)}`, "Visit storefront"]);
  return <>
    <section aria-label="Business metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([label, value, description], index) => <article className="group relative overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_8px_28px_-24px_rgba(15,23,42,.25)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-25px_rgba(15,23,42,.32)]" key={label}><div aria-hidden="true" className="absolute -right-5 -top-8 size-24 rounded-full bg-[#ffedd5] transition group-hover:scale-110" /><div className="relative"><div className="flex items-center justify-between gap-2"><p className="text-[11px] font-bold uppercase tracking-[.1em] text-[#64748b]">{label}</p><span className="grid size-8 place-items-center rounded-xl bg-[#ffedd5] text-xs font-bold text-[#c2410c]">{String(index + 1).padStart(2, "0")}</span></div><p className="mt-5 text-[32px] font-semibold leading-none tracking-[-.045em] text-[#1f2937]">{value}</p><p className="mt-3 text-xs leading-5 text-[#64748b]">{description}</p></div></article>)}</section>
    <section className="mt-10"><div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#c2410c]">Keep things moving</p><h3 className="mt-1 text-lg font-semibold tracking-tight">Quick actions</h3></div><span className="text-xs text-[#64748b]">Based on your access</span></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{actions.map(([title, description, href, cta], index) => <Link className="group rounded-2xl border border-[#e2e8f0] bg-white p-5 transition hover:border-[#f97316] hover:shadow-[0_14px_35px_-25px_rgba(15,23,42,.35)]" key={title} to={href}><span className="grid size-10 place-items-center rounded-xl bg-[#ffedd5] text-sm font-bold text-[#c2410c]">{["↗", "▦", "⌂"][index % 3]}</span><h4 className="mt-4 text-sm font-semibold text-[#1f2937]">{title}</h4><p className="mt-1 min-h-10 text-xs leading-5 text-[#64748b]">{description}</p><span className="mt-4 inline-flex text-xs font-bold text-[#c2410c] group-hover:gap-2">{cta} <span aria-hidden="true" className="ml-1">→</span></span></Link>)}</div></section>
  </>;
}

type ManagedBooking = ReturnType<typeof organizationBookingListSchema.parse>["bookings"][number];

export function BusinessBookingsPage() {
  return <BusinessGuard title="Booking management">{(membership) => <BookingsContent organizationId={membership.organizationId} />}</BusinessGuard>;
}

function BookingsContent({ organizationId }: { organizationId: string }) {
  const [bookings, setBookings] = useState<ManagedBooking[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const suffix = statusFilter === "ALL" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
      const response = await fetchWithSession(`/api/v1/organizations/${encodeURIComponent(organizationId)}/bookings${suffix}`);
      if (!response.ok) throw new Error(await messageFor(response));
      const result = organizationBookingListSchema.parse(await response.json());
      setBookings(result.bookings);
      setMessage(result.total === 0 ? "No bookings match this view." : "");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Bookings could not be loaded."); }
    finally { setBusy(false); }
  }, [organizationId, statusFilter]);
  useEffect(() => { void load(); }, [load]);

  async function changeStatus(booking: ManagedBooking, status: "ACTIVE" | "COMPLETED" | "CANCELLED") {
    const input = updateBookingStatusSchema.safeParse({ status });
    if (!input.success) return;
    setMessage("");
    try {
      const response = await fetchWithSession(`/api/v1/organizations/${encodeURIComponent(organizationId)}/bookings/${encodeURIComponent(booking.id)}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input.data) });
      if (!response.ok) throw new Error(await messageFor(response));
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Booking could not be updated."); }
  }

  return <section className="mt-6 rounded-2xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Reservations</h2><p className="mt-1 text-sm text-[#64748b]">Manage booking progress and customer requests.</p></div>
      <label className="text-sm font-medium">Filter by status <select className="ml-2 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="ALL">All bookings</option>{["PENDING_PAYMENT", "CONFIRMED", "ACTIVE", "COMPLETED", "CANCELLED", "EXPIRED"].map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
    </div>
    {message && <p aria-live="polite" className="mt-5 rounded-xl bg-[#f3f4f6] p-4 text-sm text-[#64748b]">{message}</p>}
    {busy ? <p className="mt-5 text-sm text-[#64748b]">Loading bookings…</p> : <div className="mt-5 space-y-3">{bookings.map((booking) => <article className="rounded-xl border border-[#e2e8f0] p-4" key={booking.id}><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{booking.vehicle.year} {booking.vehicle.make} {booking.vehicle.model}</h3><p className="mt-1 text-sm text-[#64748b]">{booking.customer.name} · <a className="underline" href={`mailto:${encodeURIComponent(booking.customer.email)}`}>{booking.customer.email}</a></p><p className="mt-2 text-sm text-[#64748b]">{new Date(booking.startAt).toLocaleString()} → {new Date(booking.endAt).toLocaleString()}</p></div><span className="rounded-full bg-[#ffedd5] px-3 py-1 text-xs font-medium">{booking.status.replaceAll("_", " ")}</span></div><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-semibold">{new Intl.NumberFormat("en-BD", { style: "currency", currency: booking.currency }).format(booking.totalMinor / 100)}</p><div className="flex gap-2">{booking.status === "CONFIRMED" && <button className="rounded-lg bg-[#111827] px-3 py-2 text-sm font-semibold text-white" onClick={() => void changeStatus(booking, "ACTIVE")} type="button">Start rental</button>}{booking.status === "ACTIVE" && <button className="rounded-lg bg-[#111827] px-3 py-2 text-sm font-semibold text-white" onClick={() => void changeStatus(booking, "COMPLETED")} type="button">Mark completed</button>}{["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status) && new Date(booking.startAt) > new Date() && <button className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700" onClick={() => void changeStatus(booking, "CANCELLED")} type="button">Cancel booking</button>}</div></div></article>)}</div>}
  </section>;
}

export function BusinessCustomersPage() {
  return <BusinessGuard title="Customer directory">{(membership) => <CustomersContent organizationId={membership.organizationId} />}</BusinessGuard>;
}

function CustomersContent({ organizationId }: { organizationId: string }) {
  const [customers, setCustomers] = useState<ReturnType<typeof organizationCustomersSchema.parse>["customers"]>([]);
  const [message, setMessage] = useState("Loading customers…");
  useEffect(() => {
    let active = true;
    void fetchWithSession(`/api/v1/organizations/${encodeURIComponent(organizationId)}/customers`).then(async (response) => {
      if (!response.ok) throw new Error(await messageFor(response));
      return organizationCustomersSchema.parse(await response.json());
    }).then((result) => { if (active) { setCustomers(result.customers); setMessage(result.customers.length ? "" : "Customers appear here after they book this business."); } }).catch((reason: unknown) => { if (active) setMessage(reason instanceof Error ? reason.message : "Customers could not be loaded."); });
    return () => { active = false; };
  }, [organizationId]);
  return <section className="mt-6 rounded-2xl border border-[#e2e8f0] bg-white p-5 sm:p-6"><h2 className="text-lg font-semibold">Customers who booked this business</h2>{message && <p aria-live="polite" className="mt-4 text-sm text-[#64748b]">{message}</p>}<div className="mt-4 divide-y divide-[#e2e8f0]">{customers.map((customer) => <article className="flex flex-wrap items-center justify-between gap-3 py-4" key={customer.id}><div><h3 className="font-medium">{customer.name}</h3><a className="text-sm text-[#c2410c] underline" href={`mailto:${encodeURIComponent(customer.email)}`}>{customer.email}</a></div><p className="text-sm text-[#64748b]">{customer.bookingCount} booking{customer.bookingCount === 1 ? "" : "s"}{customer.lastBookingAt ? ` · last ${new Date(customer.lastBookingAt).toLocaleDateString()}` : ""}</p></article>)}</div></section>;
}

export function BusinessStaffPage() {
  return <BusinessGuard title="Staff management">{(membership) => <StaffContent membership={membership} />}</BusinessGuard>;
}

function StaffContent({ membership }: { membership: Membership }) {
  const [members, setMembers] = useState<ReturnType<typeof organizationMembersSchema.parse>["members"]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("FLEET_MANAGER");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const org = encodeURIComponent(membership.organizationId);
  const canAssignAdmin = membership.role === "OWNER";

  const load = useCallback(async () => {
    try {
      const response = await fetchWithSession(`/api/v1/organizations/${org}/members`);
      if (!response.ok) throw new Error(await messageFor(response));
      setMembers(organizationMembersSchema.parse(await response.json()).members);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Staff could not be loaded."); }
    finally { setBusy(false); }
  }, [org]);
  useEffect(() => { void load(); }, [load]);

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = addStaffRequestSchema.safeParse({ email, role });
    if (!input.success) { setMessage("Enter a valid email and staff role."); return; }
    setMessage("");
    try {
      const response = await fetchWithSession(`/api/v1/organizations/${org}/members`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input.data) });
      if (!response.ok) throw new Error(await messageFor(response));
      setEmail("");
      setMessage("Staff member added. No invitation email was sent.");
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Staff member could not be added."); }
  }

  async function updateMember(memberId: string, nextRole: string) {
    const input = updateStaffRequestSchema.safeParse({ role: nextRole });
    if (!input.success) return;
    setMessage("");
    try {
      const response = await fetchWithSession(`/api/v1/organizations/${org}/members/${encodeURIComponent(memberId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input.data) });
      if (!response.ok) throw new Error(await messageFor(response));
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Staff role could not be updated."); }
  }

  async function removeMember(memberId: string) {
    if (!window.confirm("Remove this person from the rental business?")) return;
    try {
      const response = await fetchWithSession(`/api/v1/organizations/${org}/members/${encodeURIComponent(memberId)}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await messageFor(response));
      await load();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Staff member could not be removed."); }
  }

  if (!roleCan(membership.role, "manageStaff")) return <p className="mt-6 rounded-xl border border-[#e2e8f0] bg-white p-5 text-sm text-[#64748b]">Your role does not allow staff management.</p>;
  return <section className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_350px]">
    <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 sm:p-6"><h2 className="text-lg font-semibold">Workspace staff</h2><p className="mt-1 text-sm text-[#64748b]">Only existing DriveSuite accounts can be added. The owner role is protected.</p>{message && <p aria-live="polite" className="mt-4 rounded-lg bg-[#f3f4f6] p-3 text-sm text-[#64748b]" role="status">{message}</p>}{busy ? <p className="mt-4 text-sm text-[#64748b]">Loading staff…</p> : <div className="mt-4 divide-y divide-[#e2e8f0]">{members.map((member) => <article className="flex flex-wrap items-center justify-between gap-3 py-4" key={member.id}><div><p className="font-medium">{member.user.name}</p><p className="text-sm text-[#64748b]">{member.user.email}</p></div>{member.role === "OWNER" ? <span className="rounded-full bg-[#ffedd5] px-3 py-1 text-xs font-semibold">Owner</span> : <div className="flex items-center gap-2"><label className="sr-only" htmlFor={`role-${member.id}`}>Role for {member.user.name}</label><select className="rounded-lg border border-[#e2e8f0] bg-white px-2 py-2 text-sm" id={`role-${member.id}`} onChange={(event) => void updateMember(member.id, event.target.value)} value={member.role}><option value="FLEET_MANAGER">Fleet manager</option><option value="BOOKING_AGENT">Booking agent</option>{canAssignAdmin && <option value="ADMIN">Admin</option>}</select><button aria-label={`Remove ${member.user.name}`} className="rounded-lg border border-rose-200 px-2.5 py-2 text-xs font-medium text-rose-700" onClick={() => void removeMember(member.id)} type="button">Remove</button></div>}</article>)}</div>}</div>
    <form className="rounded-2xl border border-[#e2e8f0] bg-white p-5" onSubmit={addMember}><h2 className="text-lg font-semibold">Add existing account</h2><p className="mt-2 text-sm leading-6 text-[#64748b]">The person must register first. Email invitations are not configured and will not be sent.</p><label className="mt-4 block text-sm font-medium">Account email<input autoComplete="email" className="mt-2 w-full rounded-xl border border-[#e2e8f0] px-3 py-2.5" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} /></label><label className="mt-4 block text-sm font-medium">Role<select className="mt-2 w-full rounded-xl border border-[#e2e8f0] bg-white px-3 py-2.5" onChange={(event) => setRole(staffRoleSchema.parse(event.target.value))} value={role}><option value="FLEET_MANAGER">Fleet manager</option><option value="BOOKING_AGENT">Booking agent</option>{canAssignAdmin && <option value="ADMIN">Admin</option>}</select></label><button className="mt-5 w-full rounded-xl bg-[#111827] px-4 py-3 text-sm font-semibold text-white">Add staff member</button></form>
  </section>;
}
