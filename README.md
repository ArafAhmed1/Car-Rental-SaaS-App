# FleetFlow

FleetFlow is a portfolio project for a multi-tenant car-rental SaaS. It uses
React, Vite, Tailwind CSS, an Express API, PostgreSQL on Neon, and Prisma.
Phase 1 provides the authentication and organization foundation; fleet and
booking features are planned for later phases.

## Requirements

- Node.js 22.20 or newer
- npm
- Neon CLI, authenticated and linked to the project

## Configure Neon

Neon connection values are local-only in `.env.local` (or `.env` if present).
Never commit those files. For a new checkout, link the existing Neon project
with `neon init` and run `neon deploy` to apply the existing `neon.ts` policy.

Use the isolated `phase-1` Neon branch for development and migrations; do not
run development migrations against production. The branch is temporary and
expires after seven days. On a fresh checkout:

```powershell
neon checkout phase-1
npm run db:deploy
```

If that branch has expired, recreate it with `neon checkout phase-1 --create`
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

## Prisma commands

```powershell
npm run db:generate
npm run db:migrate
npm run db:deploy
npm run db:status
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
npx neon-env run -- node .\node_modules\vitest\vitest.mjs run server/phase1.integration.test.ts
```

## Stack and scope

- React, TypeScript, Vite, and Tailwind CSS
- Express API, shared Zod contracts, and Vercel function entry
- Neon PostgreSQL through Prisma and the `pg` driver adapter
- Email/password authentication, JWT access tokens, rotating refresh sessions,
  optional Google OAuth/OIDC, and organization memberships
- Planned: fleet, storefront, reservation, and demo-payment features

This is a non-commercial portfolio demonstration. A Vercel Hobby deployment
is not intended for a commercial rental business. Payment flows will be clearly
labelled simulations; no real card details are collected.
