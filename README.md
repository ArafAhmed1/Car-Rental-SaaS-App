# FleetFlow

FleetFlow is a portfolio project for a multi-tenant car-rental SaaS. Phase 0
sets up a React and Vite frontend, Tailwind CSS, a shared Express API, and a
health endpoint. The app is being built phase by phase; authentication, the
database, vehicles, and reservations are not implemented yet.

## Requirements

- Node.js 20.19 or newer
- npm

## Run locally

```powershell
npm install
npm run dev
```

Open the frontend at <http://localhost:5173>. Vite proxies `/api` requests to
the Express development server at <http://localhost:3000>.

The health endpoint is <http://localhost:3000/api/v1/health>. `DATABASE_URL`,
JWT secrets, OAuth credentials, and all third-party credentials are optional
in Phase 0. Copy `.env.example` to `.env` only when you configure a later phase.

## Quality checks

```powershell
npm run typecheck
npm test
npm run build
```

## Stack and scope

- React, TypeScript, Vite, and Tailwind CSS
- Express API, shared Zod response schema, and Vercel function entry
- PostgreSQL with Prisma, custom JWT-based authentication, and optional Google
  OAuth/OIDC are planned for Phase 1
- Payment workflows will use a clearly labelled local demo provider; no real
  card details are collected

This is a non-commercial portfolio demonstration. A Vercel Hobby deployment
is not intended for a commercial rental business. See [BUILD_SPEC.md](./BUILD_SPEC.md)
for the product requirements and implementation phases. [COPILOT_INSTRUCTIONS.md](./COPILOT_INSTRUCTIONS.md)
contains additional project guidance; it is not in Copilot's automatic instruction-file location.
