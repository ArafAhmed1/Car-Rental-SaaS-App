# FleetFlow

FleetFlow is a portfolio project for a multi-tenant car-rental SaaS. It uses
React, Vite, Tailwind CSS, and an Express API. Phase 1 connects the API to Neon
PostgreSQL through Prisma; authentication, vehicles, and reservations are still
to be implemented.

## Requirements

- Node.js 22.20 or newer
- npm
- Neon CLI, authenticated and linked to a Neon project

## Configure Neon

Run `neon deploy` from the project root. It applies the checked-in Neon
configuration and writes database variables to `.env.local` (or `.env` if that
file already exists). Keep those files private; they are ignored by Git.
For a new checkout that is not linked to Neon yet, run `neon init` first.

The app uses the pooled `DATABASE_URL` for runtime queries. Prisma commands use
`DATABASE_URL_UNPOOLED` for direct database connections and migrations.

## Run locally

```powershell
npm install
npm run db:generate
npm run dev
```

Open the frontend at <http://localhost:5173>. Vite proxies `/api` requests to
the Express development server at <http://localhost:3000>.

- API health: <http://localhost:3000/api/v1/health>
- Database health: <http://localhost:3000/api/v1/health/database>

The database health endpoint executes a query through Prisma and returns
`503 DATABASE_UNAVAILABLE` if the database cannot be reached. The basic API
health endpoint does not require a database connection.

## Prisma commands

```powershell
npm run db:generate
npm run db:migrate
npm run db:deploy
npm run db:status
```

Migrations use the direct Neon URL. The application uses the pooled URL.
The Prisma schema is currently a provider/client scaffold; app models and
migrations will be added with the authentication and tenant features.

## Quality checks

```powershell
npm run typecheck
npm test
npm run build
```

## Stack and scope

- React, TypeScript, Vite, and Tailwind CSS
- Express API, shared Zod response schemas, and Vercel function entry
- Neon PostgreSQL through Prisma and the `pg` driver adapter
- Planned: email/password authentication with short-lived JWT access tokens
  and rotating refresh sessions, plus optional Google OAuth/OIDC
- Payment workflows will use a clearly labelled local demo provider; no real
  card details are collected

This is a non-commercial portfolio demonstration. A Vercel Hobby deployment
is not intended for a commercial rental business.
