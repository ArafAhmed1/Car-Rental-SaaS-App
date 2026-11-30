import {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { fetchWithSession } from "../lib/api.js";
import {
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
    <main className="min-h-screen bg-[#f5f7f4] px-5 py-8 text-[#202923] sm:px-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link aria-label="FleetFlow home" className="flex items-center gap-3" to="/">
          <span className="grid size-10 place-items-center rounded-xl bg-[#174f3b] text-white">
            <span aria-hidden="true" className="text-sm font-bold">F</span>
          </span>
          <span className="text-lg font-semibold tracking-tight">fleetflow</span>
        </Link>
        <Link className="text-sm font-medium text-[#39714e] hover:underline" to="/">
          Back to home
        </Link>
      </header>

      <section className="mx-auto mt-12 max-w-md rounded-3xl border border-[#e1e7df] bg-white p-6 shadow-[0_24px_70px_-44px_rgba(29,63,42,0.35)] sm:mt-16 sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#568264]">
          {isRegister ? "Get started" : "Welcome back"}
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          {isRegister ? "Create your account" : "Sign in to FleetFlow"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#748077]">
          {isRegister
            ? "Create an account to set up your rental workspace."
            : "Manage your rental workspace from one place."}
        </p>
        {children}
        <p className="mt-6 border-t border-[#edf0ec] pt-5 text-center text-sm text-[#748077]">
          {isRegister ? "Already have an account?" : "New to FleetFlow?"}{" "}
          <Link
            className="font-semibold text-[#286448] hover:underline"
            to={isRegister ? "/login" : "/register"}
            state={returnTo ? { returnTo } : undefined}
          >
            {isRegister ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </section>
    </main>
  );
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(false);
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
      ? registerRequestSchema.safeParse({ name, email, password })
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

      authMeResponseSchema.parse(await response.json());
      navigate(returnTo ?? "/dashboard", { replace: true });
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
          <label className="block text-sm font-medium text-[#35433a]">
            Your name
            <input
              autoComplete="name"
              className="mt-2 w-full rounded-xl border border-[#dce4dc] bg-white px-3.5 py-3 outline-none transition focus:border-[#43805a] focus:ring-4 focus:ring-[#43805a]/10"
              maxLength={100}
              minLength={2}
              name="name"
              required
            />
          </label>
        )}
        <label className="block text-sm font-medium text-[#35433a]">
          Email
          <input
            autoComplete="email"
            className="mt-2 w-full rounded-xl border border-[#dce4dc] bg-white px-3.5 py-3 outline-none transition focus:border-[#43805a] focus:ring-4 focus:ring-[#43805a]/10"
            name="email"
            required
            type="email"
          />
        </label>
        <label className="block text-sm font-medium text-[#35433a]">
          Password
          <input
            autoComplete={isRegister ? "new-password" : "current-password"}
            className="mt-2 w-full rounded-xl border border-[#dce4dc] bg-white px-3.5 py-3 outline-none transition focus:border-[#43805a] focus:ring-4 focus:ring-[#43805a]/10"
            minLength={isRegister ? 12 : 1}
            name="password"
            required
            type="password"
          />
          {isRegister && (
            <span className="mt-1.5 block text-xs text-[#849087]">
              Use at least 12 characters.
            </span>
          )}
        </label>
        {message && (
          <p
            aria-live="polite"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            role="alert"
          >
            {message}
          </p>
        )}
        <button
          className="w-full rounded-xl bg-[#174f3b] px-4 py-3 font-semibold text-white transition hover:bg-[#103d2d] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
        </button>
      </form>

      {googleEnabled && (
        <>
          <div className="my-5 flex items-center gap-3 text-xs text-[#98a199]">
            <span className="h-px flex-1 bg-[#edf0ec]" />
            OR
            <span className="h-px flex-1 bg-[#edf0ec]" />
          </div>
          <a
            className="flex w-full items-center justify-center rounded-xl border border-[#dce4dc] bg-white px-4 py-3 text-sm font-semibold text-[#35433a] transition hover:bg-[#f8faf7]"
            href="/api/v1/auth/oauth/google"
          >
            Continue with Google
          </a>
        </>
      )}
    </AuthShell>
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
  }, [navigate]);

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
        setAccount(authMeResponseSchema.parse(await sessionResponse.json()));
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

  async function logout() {
    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error(await errorMessage(response));
      }
      navigate("/login", { replace: true });
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not sign out.",
      );
    }
  }

  if (busy) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f5f7f4] text-sm text-[#748077]">
        Loading your workspace…
      </main>
    );
  }

  if (!account) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f5f7f4] px-5 text-[#202923]">
        <section className="w-full max-w-md rounded-2xl border border-[#e1e7df] bg-white p-6">
          <h1 className="text-xl font-semibold">Workspace unavailable</h1>
          <p aria-live="polite" className="mt-2 text-sm leading-6 text-[#748077]">
            {message || "Your account could not be loaded."}
          </p>
          <Link
            className="mt-5 inline-flex rounded-xl bg-[#174f3b] px-4 py-2.5 text-sm font-semibold text-white"
            to="/login"
          >
            Return to sign in
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7f4] px-5 py-8 text-[#202923] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link className="text-lg font-semibold tracking-tight" to="/">
            fleetflow
          </Link>
          <button
            className="rounded-xl border border-[#dce4dc] bg-white px-4 py-2 text-sm font-semibold text-[#526258] hover:bg-[#f8faf7]"
            onClick={() => void logout()}
            type="button"
          >
            Sign out
          </button>
        </header>

        <section className="mt-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#568264]">
            Your workspace
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            Welcome, {account.user.name}
          </h1>
          <p className="mt-2 text-sm text-[#748077]">{account.user.email}</p>
        </section>

        {message && (
          <p
            aria-live="polite"
            className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            role="alert"
          >
            {message}
          </p>
        )}

        <section className="mt-8 grid gap-5 md:grid-cols-[1.2fr_.8fr]">
          <div className="rounded-2xl border border-[#e1e7df] bg-white p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Rental businesses</h2>
              <span className="rounded-full bg-[#edf4ee] px-3 py-1 text-xs font-medium text-[#39714e]">
                {account.memberships.length} workspace
                {account.memberships.length === 1 ? "" : "s"}
              </span>
            </div>

            {account.memberships.length > 0 ? (
              <ul className="mt-5 space-y-3">
                {account.memberships.map((membership) => (
                  <li key={membership.organizationId}>
                    <button
                      className="flex w-full items-center justify-between rounded-xl border border-[#e9eee8] px-4 py-3 text-left transition hover:border-[#9dbca5] hover:bg-[#f8faf7]"
                      onClick={() =>
                        void openOrganization(membership.organizationId)
                      }
                      type="button"
                    >
                      <span>
                        <span className="block font-medium">{membership.name}</span>
                        <span className="mt-1 block text-xs text-[#849087]">
                          /{membership.slug}
                        </span>
                      </span>
                      <span className="rounded-full bg-[#f0f3ef] px-2.5 py-1 text-xs text-[#647268]">
                        {membership.role.replaceAll("_", " ").toLowerCase()}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm leading-6 text-[#748077]">
                Set up your first rental business to get started. Your account
                will become its owner.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-[#e1e7df] bg-white p-6">
            <h2 className="text-lg font-semibold">Create a workspace</h2>
            <p className="mt-2 text-sm leading-6 text-[#748077]">
              Manage reservations, customers, fleet activity, and your public
              storefront.
            </p>
            <form className="mt-5 space-y-3" onSubmit={createOrganization}>
              <label className="block text-sm font-medium text-[#35433a]">
                Business name
                <input
                  className="mt-2 w-full rounded-xl border border-[#dce4dc] bg-white px-3.5 py-3 outline-none focus:border-[#43805a] focus:ring-4 focus:ring-[#43805a]/10"
                  maxLength={120}
                  minLength={2}
                  onChange={(event) => setOrganizationName(event.target.value)}
                  required
                  value={organizationName}
                />
              </label>
              <button
                className="w-full rounded-xl bg-[#174f3b] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#103d2d] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={savingOrganization}
                type="submit"
              >
                {savingOrganization ? "Creating…" : "Create rental business"}
              </button>
            </form>
          </div>
        </section>

        {selectedOrganization && (
          <section className="mt-5 rounded-2xl border border-[#d6e4d9] bg-[#edf4ee] p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#39714e]">
              {selectedOrganization.role.replaceAll("_", " ")}
            </p>
            <h2 className="mt-2 text-xl font-semibold">
              {selectedOrganization.name}
            </h2>
            <p className="mt-1 text-sm text-[#65736a]">
              Workspace URL: /rent/{selectedOrganization.slug}
            </p>
            <p className="mt-4 text-sm leading-6 text-[#65736a]">
              Your organization access was verified by the API. Manage the
              vehicles shown in your public storefront.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                className="rounded-xl bg-[#174f3b] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#103d2d]"
                to={`/dashboard/${encodeURIComponent(selectedOrganization.slug)}`}
              >
                Open business dashboard
              </Link>
              <Link
                className="rounded-xl border border-[#c7d7c9] bg-white px-4 py-2.5 text-sm font-semibold text-[#286448]"
                to={`/dashboard/${encodeURIComponent(selectedOrganization.slug)}/vehicles`}
              >
                Manage fleet
              </Link>
              <Link
                className="rounded-xl border border-[#c7d7c9] bg-white px-4 py-2.5 text-sm font-semibold text-[#286448]"
                to={`/rent/${encodeURIComponent(selectedOrganization.slug)}`}
              >
                View storefront
              </Link>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
