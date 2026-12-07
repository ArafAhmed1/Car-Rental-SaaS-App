# DriveSuite

DriveSuite is a multi-tenant car-rental SaaS built with React, Vite, Tailwind
CSS, an Express API, PostgreSQL on Neon, and Prisma. It includes authentication,
organization and staff management, public rental fleets, availability checks,
reservations, sandbox and demo checkout, customer bookings, reviews, and business dashboards.

## Requirements

- Node.js 22.20 or newer
- npm
- A Neon PostgreSQL database

## Configure the database

The local app connects directly to the project's default production database.
Set `DATABASE_URL` to its pooled connection string and `DATABASE_URL_UNPOOLED`
to its direct connection string in `.env.local` (or `.env`). Never commit those
files. Local signups, bookings, and fleet changes are live production data.
Use the direct URL for Prisma migrations and the pooled URL for app queries.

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

## Checkout

- `PAYMENT_PROVIDER=mock` uses a simulation labelled
  **DEMO PAYMENT — NO REAL MONEY IS CHARGED**. Enable it only with
  `ALLOW_MOCK_PAYMENTS=true`.
- `PAYMENT_PROVIDER=sslcommerz` redirects customers to SSLCommerz's hosted
  sandbox page. This integration is sandbox-only and cannot charge real money.
  SSLCommerz collects payment credentials; DriveSuite never handles card
  numbers or security codes.
- SSLCommerz requires store sandbox credentials, BDT bookings between BDT 10
  and BDT 500,000, and a public HTTPS `APP_URL` so its callbacks can reach the
  app. Customers enter a phone number and billing address for that checkout;
  these details are sent to SSLCommerz but are not stored in DriveSuite.
- IPN and browser callbacks are checked against the SSLCommerz transaction
  validation API. Booking confirmation depends on the verified transaction,
  amount, currency, risk status, and active reservation hold.
- Apply the new nullable `payments.checkout_url` column with
  `npm run db:deploy` before enabling SSLCommerz.

## Business dashboard and customer bookings

- Business workspaces provide a database-backed overview, reservation list and
  status management, and a customer directory limited to people who booked
  that organization. Revenue is displayed by currency and counts successful
  payment records.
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
  Express --> Payment[Mock or SSLCommerz sandbox]
  Payment -->|validated callback and IPN| Express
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
- `PAYMENT_PROVIDER=mock` and `ALLOW_MOCK_PAYMENTS=true` for the demo checkout,
  or `PAYMENT_PROVIDER=sslcommerz` with sandbox credentials for SSLCommerz.
- `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD`: sandbox store
  credentials from the SSLCommerz sandbox portal.
- `SSLCOMMERZ_IS_SANDBOX=true`; live SSLCommerz endpoints are intentionally not
  supported.

For Google sign-in, set the server-only `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`, set `GOOGLE_REDIRECT_URI` to
`<APP_URL>/api/v1/auth/oauth/google/callback`, and register that exact callback
with Google. For local auth testing, use the local API origin in the redirect
URI and register it in the Google OAuth client. Email and password continue to
work without Google configuration.

The local app is configured to write to production, which already contains the
demo fleet catalog. Do not run integration tests or demo seeding against it.
Review and back up the database before applying future production migrations.
Use a pooled URL at runtime and the direct URL only for migrations. Vercel
Hobby is for this personal portfolio demo and is not suitable for a commercial
rental business.

Review [SECURITY_REVIEW.md](./SECURITY_REVIEW.md) before deployment. Keep all
database credentials and JWT/OIDC secrets server-side; never prefix them with
`VITE_`.

This is a non-commercial portfolio demonstration. A Vercel Hobby deployment
is not intended for a commercial rental business. SSLCommerz stays in sandbox
mode; payment information is entered only on its hosted page.
