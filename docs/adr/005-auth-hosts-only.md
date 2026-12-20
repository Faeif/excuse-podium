# ADR-005: Better Auth for hosts only (Email/Password + Google OAuth); players use room code + HMAC token

Status: Accepted · 2026-12-20 (Revised: enable email/password alongside Google OAuth for local dev & demo fallback; no email verification/SMTP required for v1)

## Context

Players join from phones in a classroom in seconds — forcing account signup for 20–30 students would kill the live demo. Hosts need an account to create/save episodes and open rooms. Requiring only Google OAuth slows local dev and creates a single point of failure if Google OAuth misbehaves on demo day, whereas requiring email verification/SMTP adds DNS/deliverability risk without a custom domain.

## Decision

- Hosts: **Better Auth** mounted at same-origin `/api/auth/*` on `services/api` (Hono), using the project's shared PostgreSQL `pg.Pool`.
  - `emailAndPassword: { enabled: true, requireEmailVerification: false }` — instant local dev & demo fallback without SMTP/DNS setup.
  - `socialProviders.google` enabled automatically whenever `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are present in env (Google Auth Platform in Testing mode with team + lecturer emails).
  - `BETTER_AUTH_URL` is per environment (`http://localhost:5173` in dev via Vite `/api` proxy; Cloud Run URL in prod).
- Players: 4-character room code, then an HMAC-signed room-scoped token (`room, seat, role, exp`). No Better Auth account.
- `@better-auth/infra` (`BETTER_AUTH_API_KEY`) is not used.

## Consequences

- Zero signup friction for classroom players; hosts can sign in with Google or email/password immediately.
- Room codes and auth endpoints must be rate-limited (SECURITY.md §3).
