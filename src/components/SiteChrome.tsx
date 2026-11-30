import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthSession } from "../auth/AuthContext.js";

interface HeaderOrganization {
  name: string;
  slug: string;
  address: string | null;
}

function Brand({ to = "/" }: { to?: string }) {
  return (
    <Link className="group flex shrink-0 items-center gap-3" to={to}>
      <span className="grid size-10 place-items-center rounded-[14px] bg-[#153f32] text-white shadow-sm transition group-hover:bg-[#205b46]">
        <svg aria-hidden="true" className="size-[19px] fill-none stroke-current" strokeWidth="1.8" viewBox="0 0 24 24">
          <path d="M3 13.5h18l-1.6-5a2 2 0 0 0-1.9-1.4H6.5a2 2 0 0 0-1.9 1.4L3 13.5Z" />
          <path d="M4.5 13.5v4m15-4v4M3 17.5h18M7 17.5v1m10-1v1" />
          <circle cx="7" cy="14.8" r=".7" /><circle cx="17" cy="14.8" r=".7" />
        </svg>
      </span>
      <span className="text-[19px] font-semibold tracking-[-0.045em] text-[#1e3029]">fleetflow<span className="text-[#5f9776]">.</span></span>
    </Link>
  );
}

export function SiteHeader({ organization }: { organization?: HeaderOrganization }) {
  const { account, loading, signOut } = useAuthSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const returnTo = `${location.pathname}${location.search}`;
  const workspaceHref = "/dashboard";
  const brandHref = organization ? `/rent/${encodeURIComponent(organization.slug)}` : "/";

  async function handleSignOut() {
    setSignOutError("");
    try {
      await signOut();
      setMenuOpen(false);
      navigate("/", { replace: true });
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#e7ebe6] bg-white/95 shadow-[0_3px_18px_-16px_rgba(22,48,37,.28)] backdrop-blur-xl">
      <div className="mx-auto flex min-h-[76px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <div className="flex min-w-0 items-center gap-8 xl:gap-12">
          <Brand to={brandHref} />
          {organization && (
            <div className="hidden min-w-0 border-l border-[#e7ebe6] pl-7 md:block">
              <Link className="block max-w-48 truncate text-sm font-semibold text-[#273a31] hover:text-[#286448]" to={brandHref}>{organization.name}</Link>
              <p className="mt-0.5 max-w-48 truncate text-xs text-[#748078]">{organization.address ?? "Rental fleet"}</p>
            </div>
          )}
          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            <Link className="rounded-lg px-3 py-2 text-sm font-medium text-[#59675e] transition hover:bg-[#f4f7f3] hover:text-[#1f4b37]" to={organization ? `${brandHref}/cars` : "/#rental-companies"}>{organization ? "Browse cars" : "Explore fleets"}</Link>
            {!organization && <Link className="rounded-lg px-3 py-2 text-sm font-medium text-[#59675e] transition hover:bg-[#f4f7f3] hover:text-[#1f4b37]" to="/register">For rental teams</Link>}
          </nav>
        </div>

        <div className="relative flex shrink-0 items-center gap-2 sm:gap-3">
          {loading ? (
            <div aria-label="Checking account" className="h-9 w-24 animate-pulse rounded-xl bg-[#f0f3ef]" />
          ) : account ? (
            <>
              <Link className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[#526258] transition hover:bg-[#f4f7f3] sm:inline-flex" to="/customer/bookings">My bookings</Link>
              <Link className="hidden rounded-lg bg-[#edf4ee] px-3.5 py-2 text-sm font-semibold text-[#24553b] transition hover:bg-[#e4eee5] sm:inline-flex" to={workspaceHref}>Workspace</Link>
              <button aria-expanded={menuOpen} aria-label="Open account menu" className="flex size-10 items-center justify-center rounded-full border border-[#dce5dc] bg-[#f3f7f2] text-sm font-bold text-[#24553b] transition hover:border-[#adc5b2]" onClick={() => setMenuOpen((open) => !open)} type="button">
                {account.user.name.trim().slice(0, 1).toUpperCase()}
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-[#e1e7df] bg-white p-2 shadow-[0_18px_55px_-25px_rgba(23,50,36,.35)]">
                  <div className="border-b border-[#edf0ec] px-3 py-3">
                    <p className="truncate text-sm font-semibold text-[#26382f]">{account.user.name}</p>
                    <p className="mt-1 truncate text-xs text-[#68766d]">{account.user.email}</p>
                  </div>
                  <Link className="mt-1 flex rounded-xl px-3 py-2.5 text-sm font-medium text-[#45554b] hover:bg-[#f4f7f3] sm:hidden" onClick={() => setMenuOpen(false)} to="/customer/bookings">My bookings</Link>
                  <Link className="flex rounded-xl px-3 py-2.5 text-sm font-medium text-[#45554b] hover:bg-[#f4f7f3]" onClick={() => setMenuOpen(false)} to={workspaceHref}>Workspace</Link>
                  <button className="flex w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50" onClick={() => void handleSignOut()} type="button">Sign out</button>
                  {signOutError && <p aria-live="polite" className="px-3 py-2 text-xs text-rose-700" role="alert">{signOutError}</p>}
                </div>
              )}
            </>
          ) : (
            <>
              <Link className="rounded-lg px-3 py-2 text-sm font-semibold text-[#46564c] transition hover:bg-[#f4f7f3]" state={{ returnTo }} to="/login">Sign in</Link>
              <Link className="rounded-xl bg-[#153f32] px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#205b46] sm:px-4" state={{ returnTo }} to="/register">Create account</Link>
            </>
          )}
        </div>
      </div>
      {account && !loading && (
        <nav aria-label="Mobile account navigation" className="flex gap-2 overflow-x-auto border-t border-[#eef1ed] px-5 py-2 sm:hidden">
          <Link className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold text-[#526258] hover:bg-[#f4f7f3]" to="/customer/bookings">My bookings</Link>
          <Link className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold text-[#24553b] hover:bg-[#edf4ee]" to={workspaceHref}>Workspace</Link>
          <button className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50" onClick={() => void handleSignOut()} type="button">Sign out</button>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-[#e5eae4] bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
        <div>
          <Brand />
          <p className="mt-3 max-w-md text-xs leading-5 text-[#68766d]">Rental operations and customer bookings, in one clear workspace.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#526258]">
          <Link className="hover:text-[#24553b]" to="/#rental-companies">Explore fleets</Link>
          <Link className="hover:text-[#24553b]" to="/dashboard">Business workspace</Link>
          <span className="text-[#59665d]">Demo payments only · no real transactions</span>
        </div>
      </div>
      <div className="border-t border-[#eef1ed] px-5 py-3 text-center text-[11px] text-[#606c63] sm:px-8 lg:px-12">© {new Date().getFullYear()} FleetFlow · Portfolio demonstration</div>
    </footer>
  );
}

export function SiteLayout({ children }: { children: ReactNode }) {
  return <><SiteHeader /><div className="min-h-[calc(100vh-77px)]">{children}</div><SiteFooter /></>;
}
