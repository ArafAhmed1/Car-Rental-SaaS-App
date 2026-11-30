# FleetFlow security review

Review scope: application code and local deployment configuration at Phase 6.
This is a code review, not a penetration test or a guarantee of production
readiness.

## Controls present

- Passwords are hashed with Argon2id. Access JWTs are short-lived; refresh
  tokens are opaque, stored as hashes, rotated, and revoked on reuse.
- Authentication cookies are HttpOnly and SameSite=Lax; they are Secure when
  `NODE_ENV=production`.
- Cookie-authenticated mutations check the configured application origin.
  Authorization and organization membership are enforced in Express routes.
- Authentication endpoints have request limits, request bodies are size-limited,
  and untrusted API input is validated with Zod.
- The API and Vercel responses disable framing, MIME sniffing, and unnecessary
  browser permissions. The static app has a Content Security Policy.
- API errors avoid returning internal exception details. Request logs omit
  query values, bodies, cookies, and client IPs; each response includes a
  generated request ID.
- PostgreSQL constraints and transactions protect important booking/payment
  invariants; authorization tests and Neon integration tests cover tenant and
  customer boundaries.

## Deployment requirements and remaining work

- Set a unique, high-entropy `JWT_ACCESS_SECRET`, production `APP_URL`, and the
  correct Neon branch URLs in server-only deployment settings. Do not expose
  them through `VITE_` variables.
- Use a separate Neon branch and credentials for previews. Verify the active
  branch before migrations, seeding, or any database-backed tests; production
  must not receive development writes.
- The authentication rate limiter currently uses the default in-memory store.
  Serverless instances do not share that state, so its limit is per instance
  and does not provide a global abuse quota. Use a shared store before relying
  on it for a public, high-traffic deployment.
- Configure Google redirect URLs only for trusted deployment origins. Keep
  optional OIDC credentials server-side.
- This review does not include an external penetration test, dependency audit
  beyond the package manager audit result, operational alerting, or a review of
  Vercel/Neon account settings.

## Checks performed

- Unit tests: 20 passed.
- Playwright/axe browser tests: 2 passed, including a 375px viewport check.
- Neon integration tests on the verified `phase-3` branch: 25 passed.
- TypeScript typecheck and Vite production build passed. The build emits two
  non-fatal Rollup notices about pure annotation comments in installed Zod
  files.
- `git diff --check` passed; `npm install` reported zero audit vulnerabilities.

Re-run `npm test`, `npm run test:e2e`, `npm run typecheck`, and `npm run build`
after changes. Run Neon-backed integration tests only after verifying the
isolated branch with `neon status`.
