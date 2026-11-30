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
  const base = `/dashboard/${encodeURIComponent(orgSlug)}`;
  const nav: Array<[string, string]> = [
    ["Overview", base],
  ];
  if (roleCan(membership.role, "manageBookings")) {
    nav.push(["Bookings", `${base}/bookings`], ["Customers", `${base}/customers`]);
  }
  if (roleCan(membership.role, "manageVehicles")) nav.push(["Fleet", `${base}/vehicles`]);
  if (roleCan(membership.role, "manageStaff")) nav.push(["Staff", `${base}/staff`]);
  return (
    <main className="min-h-screen bg-[#f5f7f4] px-5 py-8 text-[#202923] sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link className="text-sm font-medium text-[#426e4f] hover:underline" to="/dashboard">← Workspaces</Link>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-1 text-sm text-[#626c65]">{membership.name} · {membership.role.replaceAll("_", " ")}</p>
          </div>
          <Link className="rounded-xl border border-[#dce4dc] bg-white px-4 py-2.5 text-sm font-semibold text-[#286448]" to={`/rent/${encodeURIComponent(orgSlug)}`}>View storefront</Link>
        </header>
        <nav aria-label="Business dashboard" className="mt-6 flex gap-2 overflow-x-auto border-b border-[#dce4dc] pb-3">
          {nav.map(([label, path]) => <NavLink className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-[#174f3b] text-white" : "text-[#526258] hover:bg-white"}`} end={label === "Overview"} key={label} to={path}>{label}</NavLink>)}
        </nav>
        {children}
      </div>
    </main>
  );
}

function BusinessGuard({ children, title }: { children: (membership: Membership, orgSlug: string) => ReactNode; title: string }) {
  const context = useBusinessMembership();
  if (context.busy) return <main className="grid min-h-screen place-items-center bg-[#f5f7f4] text-sm text-[#626c65]">Loading workspace…</main>;
  if (!context.membership) return <main className="mx-auto max-w-xl px-6 py-20 text-[#202923]"><h1 className="text-2xl font-semibold">Workspace unavailable</h1><p className="mt-3 text-sm text-[#626c65]">{context.error}</p><Link className="mt-5 inline-flex text-sm font-semibold text-[#286448]" to="/dashboard">Return to workspaces</Link></main>;
  return <BusinessLayout membership={context.membership} orgSlug={context.orgSlug} title={title}>{children(context.membership, context.orgSlug)}</BusinessLayout>;
}

export function BusinessOverviewPage() {
  return <BusinessGuard title="Business overview">{(membership) => <OverviewContent organizationId={membership.organizationId} />}</BusinessGuard>;
}

function OverviewContent({ organizationId }: { organizationId: string }) {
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

  if (!overview) return <p aria-live="polite" className="mt-6 rounded-xl border border-[#e1e7df] bg-white p-5 text-sm text-[#5f6b61]">{message}</p>;
  const cards = [
    ["Bookings", String(overview.bookingCount), "All reservations for this business"],
    ["Fleet", String(overview.fleetCount), "Vehicles excluding archived cars"],
    ["Active rentals", String(overview.activeRentalCount), "Currently in progress"],
    ["Upcoming pickups", String(overview.upcomingPickupCount), "Confirmed pickups in the next seven days"],
    ...overview.demoRevenue.map((entry) => ["Demo revenue · " + entry.currency, new Intl.NumberFormat("en-BD", { style: "currency", currency: entry.currency }).format(entry.amountMinor / 100), "Recorded simulated payment successes"]),
  ];
  return <section aria-label="Business metrics" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([label, value, description]) => <article className="rounded-2xl border border-[#e1e7df] bg-white p-5" key={label}><p className="text-sm font-medium text-[#626c65]">{label}</p><p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p><p className="mt-2 text-xs text-[#626c65]">{description}</p></article>)}</section>;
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

  return <section className="mt-6 rounded-2xl border border-[#e1e7df] bg-white p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Reservations</h2><p className="mt-1 text-sm text-[#626c65]">Manage booking progress and customer requests.</p></div>
      <label className="text-sm font-medium">Filter by status <select className="ml-2 rounded-lg border border-[#dce4dc] bg-white px-3 py-2" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="ALL">All bookings</option>{["PENDING_PAYMENT", "CONFIRMED", "ACTIVE", "COMPLETED", "CANCELLED", "EXPIRED"].map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
    </div>
    {message && <p aria-live="polite" className="mt-5 rounded-xl bg-[#f5f7f4] p-4 text-sm text-[#5f6b61]">{message}</p>}
    {busy ? <p className="mt-5 text-sm text-[#626c65]">Loading bookings…</p> : <div className="mt-5 space-y-3">{bookings.map((booking) => <article className="rounded-xl border border-[#e9eee8] p-4" key={booking.id}><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{booking.vehicle.year} {booking.vehicle.make} {booking.vehicle.model}</h3><p className="mt-1 text-sm text-[#626c65]">{booking.customer.name} · <a className="underline" href={`mailto:${encodeURIComponent(booking.customer.email)}`}>{booking.customer.email}</a></p><p className="mt-2 text-sm text-[#526258]">{new Date(booking.startAt).toLocaleString()} → {new Date(booking.endAt).toLocaleString()}</p></div><span className="rounded-full bg-[#edf4ee] px-3 py-1 text-xs font-medium">{booking.status.replaceAll("_", " ")}</span></div><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-semibold">{new Intl.NumberFormat("en-BD", { style: "currency", currency: booking.currency }).format(booking.totalMinor / 100)}</p><div className="flex gap-2">{booking.status === "CONFIRMED" && <button className="rounded-lg bg-[#174f3b] px-3 py-2 text-sm font-semibold text-white" onClick={() => void changeStatus(booking, "ACTIVE")} type="button">Start rental</button>}{booking.status === "ACTIVE" && <button className="rounded-lg bg-[#174f3b] px-3 py-2 text-sm font-semibold text-white" onClick={() => void changeStatus(booking, "COMPLETED")} type="button">Mark completed</button>}{["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status) && new Date(booking.startAt) > new Date() && <button className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700" onClick={() => void changeStatus(booking, "CANCELLED")} type="button">Cancel booking</button>}</div></div></article>)}</div>}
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
  return <section className="mt-6 rounded-2xl border border-[#e1e7df] bg-white p-5 sm:p-6"><h2 className="text-lg font-semibold">Customers who booked this business</h2>{message && <p aria-live="polite" className="mt-4 text-sm text-[#626c65]">{message}</p>}<div className="mt-4 divide-y divide-[#edf0ec]">{customers.map((customer) => <article className="flex flex-wrap items-center justify-between gap-3 py-4" key={customer.id}><div><h3 className="font-medium">{customer.name}</h3><a className="text-sm text-[#426e4f] underline" href={`mailto:${encodeURIComponent(customer.email)}`}>{customer.email}</a></div><p className="text-sm text-[#626c65]">{customer.bookingCount} booking{customer.bookingCount === 1 ? "" : "s"}{customer.lastBookingAt ? ` · last ${new Date(customer.lastBookingAt).toLocaleDateString()}` : ""}</p></article>)}</div></section>;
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

  if (!roleCan(membership.role, "manageStaff")) return <p className="mt-6 rounded-xl border border-[#e1e7df] bg-white p-5 text-sm text-[#626c65]">Your role does not allow staff management.</p>;
  return <section className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_350px]">
    <div className="rounded-2xl border border-[#e1e7df] bg-white p-5 sm:p-6"><h2 className="text-lg font-semibold">Workspace staff</h2><p className="mt-1 text-sm text-[#626c65]">Only existing FleetFlow accounts can be added. The owner role is protected.</p>{message && <p aria-live="polite" className="mt-4 rounded-lg bg-[#f5f7f4] p-3 text-sm text-[#526258]" role="status">{message}</p>}{busy ? <p className="mt-4 text-sm text-[#626c65]">Loading staff…</p> : <div className="mt-4 divide-y divide-[#edf0ec]">{members.map((member) => <article className="flex flex-wrap items-center justify-between gap-3 py-4" key={member.id}><div><p className="font-medium">{member.user.name}</p><p className="text-sm text-[#626c65]">{member.user.email}</p></div>{member.role === "OWNER" ? <span className="rounded-full bg-[#edf4ee] px-3 py-1 text-xs font-semibold">Owner</span> : <div className="flex items-center gap-2"><label className="sr-only" htmlFor={`role-${member.id}`}>Role for {member.user.name}</label><select className="rounded-lg border border-[#dce4dc] bg-white px-2 py-2 text-sm" id={`role-${member.id}`} onChange={(event) => void updateMember(member.id, event.target.value)} value={member.role}><option value="FLEET_MANAGER">Fleet manager</option><option value="BOOKING_AGENT">Booking agent</option>{canAssignAdmin && <option value="ADMIN">Admin</option>}</select><button aria-label={`Remove ${member.user.name}`} className="rounded-lg border border-rose-200 px-2.5 py-2 text-xs font-medium text-rose-700" onClick={() => void removeMember(member.id)} type="button">Remove</button></div>}</article>)}</div>}</div>
    <form className="rounded-2xl border border-[#e1e7df] bg-white p-5" onSubmit={addMember}><h2 className="text-lg font-semibold">Add existing account</h2><p className="mt-2 text-sm leading-6 text-[#626c65]">The person must register first. Email invitations are not configured and will not be sent.</p><label className="mt-4 block text-sm font-medium">Account email<input autoComplete="email" className="mt-2 w-full rounded-xl border border-[#dce4dc] px-3 py-2.5" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} /></label><label className="mt-4 block text-sm font-medium">Role<select className="mt-2 w-full rounded-xl border border-[#dce4dc] bg-white px-3 py-2.5" onChange={(event) => setRole(staffRoleSchema.parse(event.target.value))} value={role}><option value="FLEET_MANAGER">Fleet manager</option><option value="BOOKING_AGENT">Booking agent</option>{canAssignAdmin && <option value="ADMIN">Admin</option>}</select></label><button className="mt-5 w-full rounded-xl bg-[#174f3b] px-4 py-3 text-sm font-semibold text-white">Add staff member</button></form>
  </section>;
}
