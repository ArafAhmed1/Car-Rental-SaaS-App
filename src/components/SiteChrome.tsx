import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthSession } from "../auth/AuthContext.js";

interface HeaderOrganization {
  name: string;
  slug: string;
  address: string | null;
}

function Brand({ to = "/", light = false }: { to?: string; light?: boolean }) {
  return (
    <Link
      aria-label="FleetFlow home"
      className="group flex shrink-0 items-center gap-2.5"
      to={to}
    >
      <span
        className={`grid size-10 place-items-center rounded-[15px] transition ${
          light
            ? "bg-[#f97316] text-[#111827] group-hover:bg-white"
            : "bg-[#111827] text-white group-hover:bg-[#1f2937]"
        }`}
      >
        <svg
          aria-hidden="true"
          className="size-[19px] fill-none stroke-current"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <path d="M3 13.5h18l-1.6-5a2 2 0 0 0-1.9-1.4H6.5a2 2 0 0 0-1.9 1.4L3 13.5Z" />
          <path d="M4.5 13.5v4m15-4v4M3 17.5h18M7 17.5v1m10-1v1" />
          <circle cx="7" cy="14.8" r=".7" />
          <circle cx="17" cy="14.8" r=".7" />
        </svg>
      </span>
      <span
        className={`text-[19px] font-bold tracking-[-0.06em] ${
          light ? "text-white" : "text-[#1f2937]"
        }`}
      >
        fleetflow<span className="text-[#f97316]">.</span>
      </span>
    </Link>
  );
}

export function SiteHeader({ organization }: { organization?: HeaderOrganization }) {
  const { account, loading, signOut } = useAuthSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const returnTo = `${location.pathname}${location.search}`;
  const workspaceHref = "/dashboard";
  const brandHref = organization ? `/rent/${encodeURIComponent(organization.slug)}` : "/";
  const exploreHref = organization
    ? `${brandHref}/cars`
    : "/#rental-companies";
  const businessHref = account ? workspaceHref : "/register";
  const businessLabel = !account
    ? "For rental teams"
    : account.user.accountType === "RENTAL_BUSINESS"
      ? "Business workspace"
      : "Start a rental business";

  async function handleSignOut() {
    setSignOutError("");
    try {
      await signOut();
      setMenuOpen(false);
      setAccountMenuOpen(false);
      navigate("/", { replace: true });
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  function closeMenus() {
    setMenuOpen(false);
    setAccountMenuOpen(false);
  }

  const navLinkClass =
    "rounded-full px-4 py-2.5 text-[13px] font-semibold text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#111827]";

  return (
    <header className="site-header sticky top-0 z-40">
      <div className="mx-auto max-w-[1480px] px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="site-header__bar relative flex min-h-[68px] items-center justify-between gap-3 rounded-[22px] px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-5 xl:gap-8">
            <Brand to={brandHref} />
            {organization && (
              <div className="hidden min-w-0 border-l border-[#e2e8f0] pl-5 md:block">
                <Link
                  className="block max-w-48 truncate text-sm font-bold text-[#1f2937] hover:text-[#c2410c]"
                  to={brandHref}
                >
                  {organization.name}
                </Link>
                <p className="mt-0.5 max-w-48 truncate text-[11px] text-[#64748b]">
                  {organization.address ?? "Rental fleet"}
                </p>
              </div>
            )}
          </div>

          <nav
            aria-label="Main navigation"
            className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full bg-[#f8fafc] p-1 lg:flex"
          >
            <Link className={navLinkClass} to={exploreHref}>
              {organization ? "Browse cars" : "Explore fleets"}
            </Link>
            {!organization && (
              <Link className={navLinkClass} to={businessHref}>
                {businessLabel}
              </Link>
            )}
          </nav>

          <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
            {loading ? (
              <div
                aria-label="Checking account"
                className="h-10 w-24 animate-pulse rounded-full bg-[#f8fafc]"
              />
            ) : account ? (
              <>
                <Link
                  className="hidden rounded-full px-3 py-2 text-[13px] font-semibold text-[#64748b] transition hover:bg-[#f8fafc] sm:inline-flex"
                  to="/customer/bookings"
                >
                  My bookings
                </Link>
                <Link
                  className="hidden rounded-full bg-[#111827] px-4 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#1f2937] sm:inline-flex"
                  to={workspaceHref}
                >
                  Workspace
                </Link>
                <button
                  aria-expanded={accountMenuOpen}
                  aria-label="Open account menu"
                  className="hidden size-10 items-center justify-center rounded-full bg-[#ffedd5] text-sm font-bold text-[#1f2937] ring-1 ring-[#f97316] transition hover:bg-[#f97316] sm:inline-flex"
                  onClick={() => setAccountMenuOpen((open) => !open)}
                  type="button"
                >
                  {account.user.name.trim().slice(0, 1).toUpperCase()}
                </button>
                {accountMenuOpen && (
                  <div className="absolute right-0 top-12 z-50 w-64 rounded-[20px] border border-[#e2e8f0] bg-white p-2 shadow-[0_24px_70px_-30px_rgba(15,23,42,.35)]">
                    <div className="border-b border-[#e2e8f0] px-3 py-3">
                      <p className="truncate text-sm font-bold text-[#1f2937]">
                        {account.user.name}
                      </p>
                      <p className="mt-1 truncate text-xs text-[#64748b]">
                        {account.user.email}
                      </p>
                    </div>
                    <Link
                      className="mt-1 flex rounded-xl px-3 py-2.5 text-sm font-medium text-[#64748b] hover:bg-[#f8fafc]"
                      onClick={closeMenus}
                      to="/customer/bookings"
                    >
                      My bookings
                    </Link>
                    <Link
                      className="flex rounded-xl px-3 py-2.5 text-sm font-medium text-[#64748b] hover:bg-[#f8fafc]"
                      onClick={closeMenus}
                      to={workspaceHref}
                    >
                      Workspace
                    </Link>
                    <button
                      className="flex w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50"
                      onClick={() => void handleSignOut()}
                      type="button"
                    >
                      Sign out
                    </button>
                    {signOutError && (
                      <p aria-live="polite" className="px-3 py-2 text-xs text-rose-700" role="alert">
                        {signOutError}
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <Link
                  className="hidden rounded-full px-3 py-2 text-[13px] font-semibold text-[#64748b] transition hover:bg-[#f8fafc] sm:inline-flex"
                  state={{ returnTo }}
                  to="/login"
                >
                  Sign in
                </Link>
                <Link
                  className="rounded-full bg-[#f97316] px-3.5 py-2.5 text-[12px] font-bold text-[#111827] transition hover:bg-[#fb923c] sm:px-4 sm:text-[13px]"
                  state={{ returnTo }}
                  to="/register"
                >
                  <span className="sm:hidden">Join</span>
                  <span className="hidden sm:inline">Create account</span>
                </Link>
              </>
            )}
            <button
              aria-controls="mobile-navigation"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="grid size-10 place-items-center rounded-full border border-[#e2e8f0] text-[#1f2937] transition hover:bg-[#f8fafc] lg:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              type="button"
            >
              {menuOpen ? (
                <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              ) : (
                <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </div>

          {menuOpen && (
            <nav
              aria-label="Mobile navigation"
              className="absolute inset-x-0 top-[calc(100%+10px)] z-50 rounded-[22px] border border-[#e2e8f0] bg-white p-2 shadow-[0_24px_70px_-30px_rgba(15,23,42,.35)] lg:hidden"
              id="mobile-navigation"
            >
              <Link className="flex rounded-2xl px-4 py-3 text-sm font-semibold text-[#1f2937] hover:bg-[#f8fafc]" onClick={closeMenus} to={exploreHref}>
                {organization ? "Browse cars" : "Explore fleets"}
              </Link>
              {!organization && (
                <Link className="flex rounded-2xl px-4 py-3 text-sm font-semibold text-[#1f2937] hover:bg-[#f8fafc]" onClick={closeMenus} to={businessHref}>
                  {businessLabel}
                </Link>
              )}
              {account ? (
                <>
                  <Link className="flex rounded-2xl px-4 py-3 text-sm font-semibold text-[#1f2937] hover:bg-[#f8fafc]" onClick={closeMenus} to="/customer/bookings">
                    My bookings
                  </Link>
                  <button className="flex w-full rounded-2xl px-4 py-3 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50" onClick={() => void handleSignOut()} type="button">
                    Sign out
                  </button>
                </>
              ) : (
                <Link className="flex rounded-2xl px-4 py-3 text-sm font-semibold text-[#1f2937] hover:bg-[#f8fafc]" onClick={closeMenus} state={{ returnTo }} to="/login">
                  Sign in
                </Link>
              )}
            </nav>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer mt-12 px-3 pb-3 sm:px-6 sm:pb-6">
      <div className="site-footer__panel mx-auto max-w-[1440px] overflow-hidden rounded-[30px] sm:rounded-[38px]">
        <div className="grid gap-8 px-6 py-9 sm:px-10 sm:py-12 lg:grid-cols-[1.2fr_.8fr] lg:items-end lg:px-14 lg:py-14">
          <div>
            <Brand light />
            <p className="mt-7 max-w-2xl text-3xl font-semibold leading-[1.08] tracking-[-.045em] text-white sm:text-4xl lg:text-[3.4rem]">
              Good trips start with the right car.
            </p>
            <p className="mt-4 max-w-md text-sm leading-6 text-white/60">
              Find a local fleet, choose a car that fits, and make the next
              journey yours.
            </p>
          </div>
          <div className="flex flex-col items-start gap-3 lg:items-end">
            <Link
              className="inline-flex min-h-12 items-center gap-3 rounded-full bg-[#f97316] px-5 text-sm font-bold text-[#111827] transition hover:bg-white"
              to="/#rental-companies"
            >
              Explore local fleets <span aria-hidden="true">↗</span>
            </Link>
            <Link
              className="inline-flex min-h-12 items-center gap-3 rounded-full border border-white/20 px-5 text-sm font-semibold text-white/85 transition hover:border-white/50 hover:bg-white/5"
              to="/register"
            >
              List your fleet <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <div className="flex flex-col gap-5 border-t border-white/10 px-6 py-6 sm:px-10 md:flex-row md:items-center md:justify-between lg:px-14">
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-xs font-medium text-white/65">
            <Link className="transition hover:text-white" to="/#rental-companies">Explore fleets</Link>
            <Link className="transition hover:text-white" to="/customer/bookings">My bookings</Link>
            <Link className="transition hover:text-white" to="/dashboard">Business workspace</Link>
          </div>
          <p className="text-[11px] text-white/45">
            Demo payments only · no real transactions
          </p>
        </div>
        <div className="flex flex-col gap-2 border-t border-white/10 px-6 py-4 text-[11px] text-white/40 sm:flex-row sm:items-center sm:justify-between sm:px-10 lg:px-14">
          <span>© {new Date().getFullYear()} FleetFlow</span>
          <span>Built for better rental journeys.</span>
        </div>
      </div>
    </footer>
  );
}

export function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <div className="min-h-[calc(100vh-7rem)]">{children}</div>
      <SiteFooter />
    </>
  );
}
