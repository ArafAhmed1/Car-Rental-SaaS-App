# FleetFlow

FleetFlow is a portfolio project for a multi-tenant car-rental SaaS. It uses
React, Vite, Tailwind CSS, an Express API, PostgreSQL on Neon, and Prisma.
Phase 1 provides authentication and organizations. Phase 2 adds tenant-scoped
fleet management and public rental-company storefronts. Phase 3 adds date-based
availability, server-calculated quotes, maintenance blocks, and temporary booking
holds. Phase 4 adds an explicitly simulated checkout; no real payment is collected.
Phase 5 adds the business dashboard, customer booking management, cancellation,
reviews, and role-checked staff management.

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
the `citydrive` and `premium-wheels` demo storefronts without modifying users.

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

The optional Neon-backed integration tests run on the currently linked branch:

```powershell
$env:RUN_DB_INTEGRATION = "true"
$env:JWT_ACCESS_SECRET = node -p "require('node:crypto').randomBytes(32).toString('base64url')"
npx neon-env run -- node .\node_modules\vitest\vitest.mjs run server/phase1.integration.test.ts server/phase3.integration.test.ts server/phase4.integration.test.ts server/phase5.integration.test.ts
```

## Stack and scope

- React, TypeScript, Vite, and Tailwind CSS
- Express API, shared Zod contracts, and Vercel function entry
- Neon PostgreSQL through Prisma and the `pg` driver adapter
- Email/password authentication, JWT access tokens, rotating refresh sessions,
  optional Google OAuth/OIDC, and organization memberships
- Implemented through Phase 5: fleet, storefront, reservations, demo payment,
  business metrics, customer booking management, reviews, and staff roles

This is a non-commercial portfolio demonstration. A Vercel Hobby deployment
is not intended for a commercial rental business. Payment flows will be clearly
labelled simulations; no real card details are collected.
