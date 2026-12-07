# DriveSuite

DriveSuite is a portfolio project for a multi-tenant car-rental SaaS. It uses
React, Vite, Tailwind CSS, an Express API, PostgreSQL on Neon, and Prisma.
Phase 1 provides authentication and organizations. Phase 2 adds tenant-scoped
fleet management and public rental-company storefronts. Phase 3 adds date-based
availability, server-calculated quotes, maintenance blocks, and temporary booking
holds. Phase 4 adds an explicitly simulated checkout; no real payment is collected.
Phase 5 adds the business dashboard, customer booking management, cancellation,
reviews, and role-checked staff management.
Phase 6 adds browser-level checks, security headers and request logging,
accessibility and responsive refinements, and deployment guidance.

## Requirements

- Node.js 22.20 or newer
- npm
- Neon CLI, authenticated and linked to the project

## Configure Neon

Neon connection values are local-only in `.env.local` (or `.env` if present).
Never commit those files. For a new checkout, link the existing Neon project
with `neon init` and run `neon deploy` to apply the existing `neon.ts` policy.

Use the isolated `phase-3` Neon branch for development and migrations; do not
run development migrations against production. The branch is temporary and
expires after seven days. On a fresh checkout:

```powershell
neon checkout phase-3
npm run db:deploy
```

If that branch has expired, recreate it with `neon checkout phase-3 --create`
before running the migration command.

The app uses pooled `DATABASE_URL` for runtime queries and
`DATABASE_URL_UNPOOLED` for Prisma migrations.

## Run locally

In PowerShell, generate a local JWT key and start the app in the same terminal:

```powershell
npm install
npm run db:generate
$env:JWT_ACCESS_SECRET = node -p "require('node:crypto').randomBytes(32).toString('base64url')"
npm run dev
```

Open the frontend at <http://localhost:5173>. Vite proxies `/api` requests to
Express at <http://localhost:3000>. Configure the same `JWT_ACCESS_SECRET` in
your deployment environment. Google OAuth is optional; email/password works
without Google credentials.

- API health: <http://localhost:3000/api/v1/health>
- Database health: <http://localhost:3000/api/v1/health/database>
- Login: <http://localhost:5173/login>
- Registration: <http://localhost:5173/register>
- Workspace: <http://localhost:5173/dashboard>

The database health endpoint executes a Prisma query. The basic API health
endpoint does not require the database.

## Authentication and organizations

- Register and sign in with email/password; passwords are hashed with Argon2id.
- Short-lived JWT access tokens and rotating opaque refresh tokens use
  HttpOnly, SameSite cookies. Only a hash of each refresh token is stored.
- Refresh-token reuse revokes its entire session family. Logout revokes the
  current family.
- Optional Google sign-in uses OIDC authorization code flow, state, nonce, and
  PKCE. Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and
  `GOOGLE_REDIRECT_URI` to enable it.
- New users can create rental organizations and become their owner.
  Organization access and role permissions are checked by the API.

## Fleet and storefront

- Owners, admins, and fleet managers can create, edit, publish, and archive
  vehicles from `/dashboard/:orgSlug/vehicles`.
- Public pages live at `/rent/:orgSlug`, `/rent/:orgSlug/cars`, and
  `/rent/:orgSlug/cars/:vehicleId`. Only vehicles marked Available are public.
- Vehicle photos are stored as HTTP(S) URLs; uploads are not required.
- Search, location, category, transmission, seats, price filters, sorting, and
  pagination are supported.

## Availability and booking

- Quotes use the database vehicle rate in integer minor units (BDT paisa by
  default); the browser cannot set the total.
- Billable days are `max(1, ceil(duration / 24 hours))`; a partial day rounds up.
- Date intervals are half-open `[pickup, return)`, so adjacent reservations are
  allowed. Pending reservations hold availability for ten minutes.
- Maintenance blocks are restricted to authorized organization fleet staff.
- Booking and maintenance writes take the same per-vehicle PostgreSQL
  transaction advisory lock while checking conflicts; the booking exclusion
  constraint remains the database-level overlap guard for reservations.
- PostgreSQL enforces non-overlapping blocking reservations with a GiST
  exclusion constraint. Payment is not implemented in this phase; a hold starts
  with an `INITIATED` payment record and expires unless a later payment phase
  completes it.

## Demo checkout

- Checkout is a simulation labelled **DEMO PAYMENT — NO REAL MONEY IS CHARGED**.
- Customers can choose a simulated success, failure, or cancellation. No card
  number, expiration date, or security code is requested or stored.
- The server checks payment ownership and amount/currency, records each mock
  event with a unique server-generated ID, and confirms a booking only after a
  verified simulated success.
- Mock completion is enabled only when `PAYMENT_PROVIDER=mock` and
  `ALLOW_MOCK_PAYMENTS=true`; set these only for a demo environment.
- No live payment provider is configured or required.

## Business dashboard and customer bookings

- Business workspaces provide a database-backed overview, reservation list and
  status management, and a customer directory limited to people who booked
  that organization. Revenue is displayed by currency and counts only
  successful demo payment records.
- Booking progress follows server rules: confirmed bookings can start after
  pickup, active bookings can be completed after return, and pending or
  confirmed bookings may be cancelled before pickup. Customers can cancel only
  their own eligible bookings.
- Customers can submit one 1–5 star review with an optional comment after a
  booking is completed. A PostgreSQL unique constraint enforces one review per
  booking.
- Owners and admins can add existing accounts, change staff roles, and remove
  staff. Admins cannot assign or change another admin. The owner cannot be
  removed or reassigned through staff management. Since email delivery is not
  configured, adding an account does not send an invitation.
- Customer bookings and details are available at `/customer/bookings` and
  `/customer/bookings/:bookingId`; business sections are under
  `/dashboard/:orgSlug`.

Seed fictional demo fleets only on a development branch:

```powershell
$env:ALLOW_DEMO_SEED = "true"
npm run db:seed
Remove-Item Env:\ALLOW_DEMO_SEED
```

The seed command is idempotent and refuses production environments. It creates
8 demo storefronts with 30 vehicles without modifying users. Vehicle photos
are model-matched CC0 images from Wikimedia Commons.

## Prisma commands

```powershell
npm run db:generate
npm run db:migrate
npm run db:deploy
npm run db:status
npm run db:seed
```

Use `db:migrate` only on a development branch. Deploy committed migrations
using `db:deploy`.

## Quality checks

```powershell
npm run typecheck
npm test
npm run build
```

Browser tests use Playwright and axe-core. Install the browser once, then run
the suite; Playwright starts the local Vite and Express servers. Storefront
responses in these UI tests are mocked, so they do not create database records.

```powershell
npx playwright install chromium
npm run test:e2e
```

The browser suite checks the public landing page at a phone viewport, keyboard
navigation basics, login and registration labels, and automated WCAG rule
checks on those screens. Automated scans do not replace manual accessibility
review. Run the browser suite after UI changes.

The optional Neon-backed integration tests run on the currently linked branch:

```powershell
neon status
$env:RUN_DB_INTEGRATION = "true"
$env:JWT_ACCESS_SECRET = node -p "require('node:crypto').randomBytes(32).toString('base64url')"
$env:PAYMENT_PROVIDER = "mock"
$env:ALLOW_MOCK_PAYMENTS = "true"
npx neon-env run -- node .\node_modules\vitest\vitest.mjs run server/phase1.integration.test.ts server/phase3.integration.test.ts server/phase4.integration.test.ts server/phase5.integration.test.ts
```

## Stack and scope

- React, TypeScript, Vite, and Tailwind CSS
- Express API, shared Zod contracts, and Vercel function entry
- Neon PostgreSQL through Prisma and the `pg` driver adapter
- Email/password authentication, JWT access tokens, rotating refresh sessions,
  optional Google OAuth/OIDC, and organization memberships
- Implemented through Phase 6: fleet, storefront, reservations, demo payment,
  business metrics, customer booking management, reviews, and staff roles

## Architecture

```mermaid
flowchart LR
  Browser[Customer or staff browser] -->|React routes and static assets| Vercel[Vercel project]
  Browser -->|same-origin /api/v1| Express[Express API function]
  Express -->|Prisma + pg adapter| Neon[(Neon PostgreSQL)]
  Express --> Auth[JWT access and rotating refresh cookies]
  Express --> Payment[Mock payment provider]
```

The Vite build is served as static assets. `api/index.ts` exports the same
Express app used by local development, and `vercel.json` sends browser routes
back to `index.html` for React Router deep links. API security headers are set
by Express; Vercel routes `/api/*` requests to the Express function and also
applies security headers to static responses. Request logs contain a generated
request ID, method, path, status, and duration. They omit query strings,
request bodies, cookies, and IP addresses.

## Deploy to Vercel (portfolio demo)

Create or import one Vercel project for this repository, using the repository
root as the project root. Select Vite (or allow framework detection), set the
build command to `npm run build`, and the output directory to `dist`. The
Express entry at `api/index.ts` is deployed as a Vercel Function; the API rewrite
in `vercel.json` sends `/api/*` requests there, and the SPA rewrite supports
direct links such as `/login` and `/rent/citydrive`.
See Vercel's [Express deployment guide](https://vercel.com/docs/frameworks/backend/express)
and [Vite SPA guide](https://vercel.com/docs/frameworks/frontend/vite). Do not
add `app.listen()` to the function entry.

Add these server-side environment variables in Vercel Project Settings for each
environment you use:

- `DATABASE_URL`: Neon pooled connection string for application queries.
- `DATABASE_URL_UNPOOLED`: Neon direct connection string, used only for Prisma
  migrations from a trusted local environment or CI migration job.
- `JWT_ACCESS_SECRET`: a private random value of at least 32 bytes. Generate one
  with `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`.
- `APP_URL`: the full public origin of this deployment, such as
  `https://drivesuite.example` (no trailing path). This controls same-origin
  checks and OAuth redirects.
- `PAYMENT_PROVIDER=mock` and `ALLOW_MOCK_PAYMENTS=true` only when enabling the
  clearly labelled demo checkout. No real payment provider is connected.

For optional Google sign-in, configure the client ID and secret as server-only
variables, set `GOOGLE_REDIRECT_URI` to
`<APP_URL>/api/v1/auth/oauth/google/callback`, and register that exact callback
with Google. Email and password work without Google configuration.

Before any migration or integration test, run `neon status` and confirm the
active branch is the isolated development branch. This project must not apply
development migrations, seed data, or test writes to production. Use a pooled
URL at runtime and the direct URL only for migrations. Vercel Hobby is for this
personal portfolio demo and is not suitable for a commercial rental business.

Review [SECURITY_REVIEW.md](./SECURITY_REVIEW.md) before deployment. Keep all
database credentials and JWT/OIDC secrets server-side; never prefix them with
`VITE_`.

This is a non-commercial portfolio demonstration. A Vercel Hobby deployment
is not intended for a commercial rental business. Payment flows will be clearly
labelled simulations; no real card details are collected.
