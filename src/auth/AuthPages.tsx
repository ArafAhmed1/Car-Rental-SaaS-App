import {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { fetchWithSession } from "../lib/api.js";
import { useAuthSession } from "./AuthContext.js";
import { SiteFooter, SiteHeader } from "../components/SiteChrome.js";
import {
  type AccountType,
  apiErrorResponseSchema,
  authMeResponseSchema,
  authProvidersResponseSchema,
  createOrganizationRequestSchema,
  createOrganizationResponseSchema,
  loginRequestSchema,
  organizationResponseSchema,
  registerRequestSchema,
  type AuthMeResponse,
} from "../../shared/auth.js";

type AuthMode = "login" | "register";

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const parsed = apiErrorResponseSchema.safeParse(body);
    if (parsed.success) {
      return parsed.data.error.message;
    }
  } catch {
    return "Could not complete the request. Please try again.";
  }

  return "Could not complete the request. Please try again.";
}

function AuthShell({
  mode,
  returnTo,
  children,
}: {
  mode: AuthMode;
  returnTo?: string;
  children: ReactNode;
}) {
  const isRegister = mode === "register";

  return (
    <>
      <SiteHeader />
      <main className="bg-white p-0 text-[#183b56]">
        <div className="grid min-h-[calc(100vh-68px)] overflow-hidden bg-white lg:grid-cols-[1.05fr_.95fr]">
          <aside className="relative hidden min-h-[620px] overflow-hidden bg-[#123b5d] p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
            <img
              alt=""
              aria-hidden="true"
              className="absolute inset-0 size-full object-cover opacity-65"
              src="https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1400&q=85"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,18,32,.25)_0%,rgba(11,18,32,.3)_35%,rgba(11,18,32,.94)_100%)]" />
            <div className="relative z-10 inline-flex w-fit items-center gap-2 rounded-full border border-white/25 bg-black/15 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[.17em] text-white/85 backdrop-blur">
              <span className="size-1.5 rounded-full bg-[#06b6d4]" />
              DriveSuite · Rental, reimagined
            </div>
            <div className="relative z-10 max-w-xl">
              <p className="text-[11px] font-bold uppercase tracking-[.18em] text-[#06b6d4]">
                {isRegister ? "Your next chapter" : "Welcome back"}
              </p>
              <h2 className="mt-4 text-5xl font-semibold leading-[1.02] tracking-[-.06em] xl:text-6xl">
                {isRegister
                  ? "The right start for your journey."
                  : "Great journeys start with a fresh view."}
              </h2>
              <p className="mt-5 max-w-md text-sm leading-6 text-white/70">
                {isRegister
                  ? "Choose your starting point. You can use both customer and rental business features with one account."
                  : "Your bookings and rental workspace are right where you left them."}
              </p>
            </div>
            <p className="relative z-10 text-xs font-medium text-white/50">
              Find a car. Make a plan. Enjoy the drive.
            </p>
          </aside>
          <section className="flex items-center px-6 py-10 sm:px-12 sm:py-14 lg:px-14 xl:px-16">
            <div className="mx-auto w-full max-w-[430px]">
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#0e7490]">
                {isRegister ? "Get started" : "Your account"}
              </p>
              <h1 className="mt-3 text-[2rem] font-semibold leading-tight tracking-[-.055em] text-[#183b56] sm:text-[2.5rem]">
                {isRegister ? "Create your account" : "Welcome back."}
              </h1>
              <p className="mt-3 text-sm leading-6 text-[#536b7b]">
                {isRegister
                  ? "Choose whether you want to rent a car or run a rental business."
                  : "Sign in to manage your bookings and rental workspace."}
              </p>
              {children}
              <p className="mt-7 border-t border-[#d2e5ea] pt-5 text-center text-sm text-[#536b7b]">
                {isRegister ? "Already have an account?" : "New to DriveSuite?"}{" "}
                <Link
                  className="font-bold text-[#0e7490] hover:underline"
                  to={isRegister ? "/login" : "/register"}
                  state={returnTo ? { returnTo } : undefined}
                >
                  {isRegister ? "Sign in" : "Create an account"}
                </Link>
              </p>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAccount: setSessionAccount } = useAuthSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleProviderLoading, setGoogleProviderLoading] = useState(true);
  const [accountType, setAccountType] = useState<AccountType>("CUSTOMER");
  const isRegister = mode === "register";
  const returnTo = safeAuthReturnPath(location.state);

  useEffect(() => {
    let active = true;
    void fetch("/api/v1/auth/providers")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Could not load sign-in providers.");
        }
        return authProvidersResponseSchema.parse(await response.json());
      })
      .then((providers) => {
        if (active) {
          setGoogleEnabled(providers.google);
        }
      })
      .catch(() => {
        if (active) {
          setGoogleEnabled(false);
        }
      })
      .finally(() => {
        if (active) {
          setGoogleProviderLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const oauthError = new URLSearchParams(location.search).get("error");
    if (oauthError === "google_failed" || oauthError === "google_cancelled") {
      setMessage(
        oauthError === "google_cancelled"
          ? "Google sign-in was cancelled."
          : "Google sign-in could not be completed. Try again or use email and password.",
      );
    }
  }, [location.search]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    const formData = new FormData(event.currentTarget);
    const name = formData.get("name");
    const email = formData.get("email");
    const password = formData.get("password");
    const input = isRegister
      ? registerRequestSchema.safeParse({ name, email, password, accountType })
      : loginRequestSchema.safeParse({ email, password });

    if (!input.success) {
      setMessage(
        isRegister
          ? "Enter your name, a valid email, and a password with at least 12 characters."
          : "Enter a valid email and password.",
      );
      setBusy(false);
      return;
    }

    try {
      const response = await fetch(
        `/api/v1/auth/${isRegister ? "register" : "login"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input.data),
        },
      );

      if (!response.ok) {
        throw new Error(await errorMessage(response));
      }

      const session = authMeResponseSchema.parse(await response.json());
      setSessionAccount(session);
      const defaultPath =
        session.user.accountType === "RENTAL_BUSINESS" ? "/dashboard" : "/";
      navigate(returnTo ?? defaultPath, { replace: true });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not complete the request. Please try again.",
      );
      setBusy(false);
    }
  }

  return (
    <AuthShell mode={mode} returnTo={returnTo}>
      <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
        {isRegister && (
          <fieldset className="space-y-2.5">
            <legend className="mb-2 text-sm font-medium text-[#183b56]">
              How will you use DriveSuite?
            </legend>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-none border p-3.5 transition ${
                accountType === "CUSTOMER"
                  ? "border-[#06b6d4] bg-[#fff7ed]"
                  : "border-[#d2e5ea] bg-white hover:bg-[#eaf6f8]"
              }`}
            >
              <input
                checked={accountType === "CUSTOMER"}
                className="mt-1 accent-[#06b6d4]"
                name="accountType"
                onChange={() => setAccountType("CUSTOMER")}
                type="radio"
                value="CUSTOMER"
              />
              <span>
                <span className="block text-sm font-semibold text-[#183b56]">
                  I want to rent a car
                </span>
                <span className="mt-1 block text-xs leading-5 text-[#536b7b]">
                  Browse cars, check availability, and manage your bookings.
                </span>
              </span>
            </label>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-none border p-3.5 transition ${
                accountType === "RENTAL_BUSINESS"
                  ? "border-[#06b6d4] bg-[#fff7ed]"
                  : "border-[#d2e5ea] bg-white hover:bg-[#eaf6f8]"
              }`}
            >
              <input
                checked={accountType === "RENTAL_BUSINESS"}
                className="mt-1 accent-[#06b6d4]"
                name="accountType"
                onChange={() => setAccountType("RENTAL_BUSINESS")}
                type="radio"
                value="RENTAL_BUSINESS"
              />
              <span>
                <span className="block text-sm font-semibold text-[#183b56]">
                  I run a rental business
                </span>
                <span className="mt-1 block text-xs leading-5 text-[#536b7b]">
                  List vehicles and manage reservations, customers, and your team.
                </span>
              </span>
            </label>
          </fieldset>
        )}
        {isRegister && (
          <label className="block text-sm font-medium text-[#183b56]">
            Your name
            <input
              autoComplete="name"
              className="mt-2 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-4 py-3.5 outline-none transition placeholder:text-[#536b7b] focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              maxLength={100}
              minLength={2}
              name="name"
              required
            />
          </label>
        )}
        <label className="block text-sm font-medium text-[#183b56]">
          Email
          <input
            autoComplete="email"
            className="mt-2 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-4 py-3.5 outline-none transition placeholder:text-[#536b7b] focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
            name="email"
            required
            type="email"
          />
        </label>
        <label className="block text-sm font-medium text-[#183b56]">
          Password
          <input
            autoComplete={isRegister ? "new-password" : "current-password"}
            className="mt-2 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-4 py-3.5 outline-none transition placeholder:text-[#536b7b] focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
            minLength={isRegister ? 12 : 1}
            name="password"
            required
            type="password"
          />
          {isRegister && (
            <span className="mt-1.5 block text-xs text-[#536b7b]">
              Use at least 12 characters.
            </span>
          )}
        </label>
        {message && (
          <p
            aria-live="polite"
            className="rounded-none border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            role="alert"
          >
            {message}
          </p>
        )}
        <button
          className="w-full rounded-none bg-[#06b6d4] px-4 py-3.5 font-bold text-[#123b5d] transition hover:bg-[#0891b2] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-[#536b7b]">
        <span className="h-px flex-1 bg-[#d2e5ea]" />
        OR
        <span className="h-px flex-1 bg-[#d2e5ea]" />
      </div>
      {googleEnabled ? (
        <a
          className="relative flex min-h-12 w-full items-center justify-center rounded-md border border-[#dadce0] bg-white px-12 text-[15px] font-semibold text-[#202124] shadow-sm transition hover:bg-[#f8faff] hover:shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4285f4]"
          href={
            isRegister
              ? `/api/v1/auth/oauth/google?accountType=${accountType}`
              : "/api/v1/auth/oauth/google"
          }
        >
          <GoogleMark />
          <span>Continue with Google</span>
        </a>
      ) : googleProviderLoading ? (
        <button
          className="relative flex min-h-12 w-full items-center justify-center rounded-md border border-[#dadce0] bg-white px-12 text-sm font-medium text-[#3c4043] opacity-70"
          disabled
          type="button"
        >
          <GoogleMark />
          <span>Loading Google sign-in…</span>
        </button>
      ) : (
        <div>
          <button
            aria-describedby="google-oauth-unavailable"
            className="relative flex min-h-12 w-full cursor-not-allowed items-center justify-center rounded-md border border-[#dadce0] bg-white px-12 text-sm font-medium text-[#3c4043] opacity-70"
            disabled
            type="button"
          >
            <GoogleMark />
            <span>Continue with Google</span>
          </button>
          <p className="mt-2 text-center text-xs text-[#536b7b]" id="google-oauth-unavailable">
            Google sign-in is unavailable until OAuth credentials are configured.
          </p>
        </div>
      )}
    </AuthShell>
  );
}

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      className="absolute left-4 size-5"
      viewBox="0 0 48 48"
    >
      <path
        d="M43.611 20.083H42V20H24v8h11.303C33.653 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
        fill="#4285F4"
      />
      <path
        d="M6.306 14.691 13 19.6C14.79 15.15 19.04 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
        fill="#EA4335"
      />
      <path
        d="M24 44c5.155 0 9.479-1.708 12.637-4.635l-7.73-6.008C26.752 34.74 25.43 35 24 35c-5.2 0-9.62-3.31-11.28-7.93l-7.98 6.18C8.55 39.78 15.75 44 24 44z"
        fill="#34A853"
      />
      <path
        d="M12.72 27.07A12.6 12.6 0 0 1 12 24c0-1.06.14-2.09.4-3.07l-7.98-6.19A19.9 19.9 0 0 0 4 24c0 3.84.92 7.46 2.56 10.72l6.16-7.65z"
        fill="#FBBC05"
      />
    </svg>
  );
}

function safeAuthReturnPath(state: unknown): string | undefined {
  if (typeof state !== "object" || state === null || !("returnTo" in state)) {
    return undefined;
  }
  const returnTo = state.returnTo;
  if (
    typeof returnTo !== "string" ||
    !returnTo.startsWith("/") ||
    returnTo.startsWith("//") ||
    returnTo.startsWith("/login") ||
    returnTo.startsWith("/register")
  ) {
    return undefined;
  }
  return returnTo;
}

interface OrganizationDetails {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { setAccount: setSessionAccount } = useAuthSession();
  const [account, setAccount] = useState<AuthMeResponse | null>(null);
  const [selectedOrganization, setSelectedOrganization] =
    useState<OrganizationDetails | null>(null);
  const [organizationName, setOrganizationName] = useState("");
  const [busy, setBusy] = useState(true);
  const [savingOrganization, setSavingOrganization] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void fetchWithSession("/api/v1/auth/me")
      .then(async (response) => {
        if (response.status === 401) {
          navigate("/login", { replace: true });
          return null;
        }
        if (!response.ok) {
          throw new Error(await errorMessage(response));
        }
        return authMeResponseSchema.parse(await response.json());
      })
      .then((session) => {
        if (active && session) {
          setAccount(session);
          setSessionAccount(session);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setMessage(
            error instanceof Error ? error.message : "Could not load your account.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setBusy(false);
        }
      });

    return () => {
      active = false;
    };
  }, [navigate, setSessionAccount]);

  async function openOrganization(organizationId: string) {
    setMessage("");
    try {
      const response = await fetchWithSession(
        `/api/v1/organizations/${encodeURIComponent(organizationId)}`,
      );
      if (!response.ok) {
        throw new Error(await errorMessage(response));
      }

      const result = organizationResponseSchema.parse(await response.json());
      setSelectedOrganization(result.organization);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not open the workspace.",
      );
    }
  }

  async function createOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingOrganization(true);
    setMessage("");

    const input = createOrganizationRequestSchema.safeParse({
      name: organizationName,
    });
    if (!input.success) {
      setMessage("Enter a business name between 2 and 120 characters.");
      setSavingOrganization(false);
      return;
    }

    try {
      const response = await fetchWithSession("/api/v1/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      if (!response.ok) {
        throw new Error(await errorMessage(response));
      }

      const created = createOrganizationResponseSchema.parse(
        await response.json(),
      ).organization;
      setSelectedOrganization(created);
      setOrganizationName("");
      const sessionResponse = await fetchWithSession("/api/v1/auth/me");
      if (sessionResponse.ok) {
        const session = authMeResponseSchema.parse(await sessionResponse.json());
        setAccount(session);
        setSessionAccount(session);
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not create the rental workspace.",
      );
    } finally {
      setSavingOrganization(false);
    }
  }

  if (busy) {
    return (
      <><SiteHeader /><main className="grid min-h-[70vh] place-items-center bg-[#f2f9fb] text-sm text-[#536b7b]">Loading your workspace…</main><SiteFooter /></>
    );
  }

  if (!account) {
    return (
      <><SiteHeader /><main className="grid min-h-[70vh] place-items-center bg-[#f2f9fb] px-5 text-[#183b56]"><section className="w-full max-w-md rounded-none border border-[#d2e5ea] bg-white p-6"><h1 className="text-xl font-semibold">Workspace unavailable</h1><p aria-live="polite" className="mt-2 text-sm leading-6 text-[#536b7b]">{message || "Your account could not be loaded."}</p><Link className="mt-5 inline-flex rounded-none bg-[#123b5d] px-4 py-2.5 text-sm font-semibold text-white" to="/login">Return to sign in</Link></section></main><SiteFooter /></>
    );
  }

  return (
    <>
    <SiteHeader />
    <main className="min-h-[70vh] bg-[#f2f9fb] px-4 py-8 text-[#183b56] sm:px-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <section className="relative mt-3 overflow-hidden rounded-none bg-[#123b5d] px-6 py-8 text-white sm:px-10 sm:py-10">
          <div aria-hidden="true" className="absolute -right-12 -top-24 size-72 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -right-2 -top-14 size-52 rounded-full border border-white/10" />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.19em] text-[#06b6d4]">Your workspace</p>
              <h1 className="mt-3 text-3xl font-semibold tracking-[-.05em] sm:text-4xl">Welcome, {account.user.name}</h1>
              <p className="mt-2 text-sm text-white/60">{account.user.email}</p>
            </div>
            <div className="rounded-none border border-white/10 bg-white/[.06] px-5 py-4">
              <p className="text-[9px] font-bold uppercase tracking-[.16em] text-white/45">Your teams</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-[#06b6d4]">
                {account.memberships.length.toString().padStart(2, "0")}
              </p>
            </div>
          </div>
        </section>

        {message && (
          <p
            aria-live="polite"
            className="mt-6 rounded-none border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            role="alert"
          >
            {message}
          </p>
        )}

        <section className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
          <div className="rounded-none border border-[#d2e5ea] bg-white p-6 shadow-[0_18px_50px_-40px_rgba(15,23,42,.28)] sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold tracking-[-.025em]">Rental businesses</h2>
              <span className="rounded-full bg-[#cffafe] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-[#0e7490]">
                {account.memberships.length} workspace
                {account.memberships.length === 1 ? "" : "s"}
              </span>
            </div>

            {account.memberships.length > 0 ? (
              <ul className="mt-5 space-y-3">
                {account.memberships.map((membership) => (
                  <li key={membership.organizationId}>
                    <button
                      className="flex w-full items-center justify-between rounded-none border border-[#d2e5ea] px-4 py-4 text-left transition hover:border-[#06b6d4] hover:bg-[#eaf6f8]"
                      onClick={() =>
                        void openOrganization(membership.organizationId)
                      }
                      type="button"
                    >
                      <span>
                        <span className="block font-medium">{membership.name}</span>
                        <span className="mt-1 block text-xs text-[#536b7b]">
                          /{membership.slug}
                        </span>
                      </span>
                      <span className="rounded-full bg-[#eaf6f8] px-2.5 py-1 text-xs text-[#536b7b]">
                        {membership.role.replaceAll("_", " ").toLowerCase()}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm leading-6 text-[#536b7b]">
                Set up your first rental business to get started. Your account
                will become its owner.
              </p>
            )}
          </div>

          <div className="rounded-none border border-[#d2e5ea] bg-white p-6 shadow-[0_18px_50px_-40px_rgba(15,23,42,.28)] sm:p-7">
            <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#06b6d4]">For rental teams</p>
            <h2 className="mt-2 text-lg font-bold tracking-[-.025em]">Create a workspace</h2>
            <p className="mt-2 text-sm leading-6 text-[#536b7b]">
              Manage reservations, customers, fleet activity, and your public
              storefront.
            </p>
            <form className="mt-5 space-y-3" onSubmit={createOrganization}>
              <label className="block text-sm font-medium text-[#183b56]">
                Business name
                <input
                  className="mt-2 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-4 py-3.5 outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
                  maxLength={120}
                  minLength={2}
                  onChange={(event) => setOrganizationName(event.target.value)}
                  required
                  value={organizationName}
                />
              </label>
              <button
                className="w-full rounded-none bg-[#06b6d4] px-4 py-3.5 text-sm font-bold text-[#123b5d] transition hover:bg-[#0891b2] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={savingOrganization}
                type="submit"
              >
                {savingOrganization ? "Creating…" : "Create rental business"}
              </button>
            </form>
          </div>
        </section>

        {selectedOrganization && (
          <section className="mt-5 rounded-none border border-[#06b6d4] bg-[#cffafe] p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0e7490]">
              {selectedOrganization.role.replaceAll("_", " ")}
            </p>
            <h2 className="mt-2 text-xl font-semibold">
              {selectedOrganization.name}
            </h2>
            <p className="mt-1 text-sm text-[#536b7b]">
              Workspace URL: /rent/{selectedOrganization.slug}
            </p>
            <p className="mt-4 text-sm leading-6 text-[#536b7b]">
              Your organization access was verified by the API. Manage the
              vehicles shown in your public storefront.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                className="rounded-none bg-[#123b5d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#183b56]"
                to={`/dashboard/${encodeURIComponent(selectedOrganization.slug)}`}
              >
                Open business dashboard
              </Link>
              <Link
                className="rounded-none border border-[#06b6d4] bg-white px-4 py-2.5 text-sm font-semibold text-[#0e7490]"
                to={`/dashboard/${encodeURIComponent(selectedOrganization.slug)}/vehicles`}
              >
                Manage fleet
              </Link>
              <Link
                className="rounded-none border border-[#06b6d4] bg-white px-4 py-2.5 text-sm font-semibold text-[#0e7490]"
                to={`/rent/${encodeURIComponent(selectedOrganization.slug)}`}
              >
                View storefront
              </Link>
            </div>
          </section>
        )}
      </div>
    </main>
    <SiteFooter />
    </>
  );
}
