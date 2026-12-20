# ADR-005: Better Auth for hosts only; players use room code + HMAC token

Status: Accepted · 2026-12-20 · Revises the auth part of ARCHITECTURE ADR-005 (email/password and anonymous guest dropped)

## Context

Players join from phones in a classroom in seconds. Hosts need an account to save episodes.

## Decision

- Hosts: Better Auth with Google OAuth, same-origin `/api/auth` on the API. `BETTER_AUTH_URL` is per environment (localhost in dev, Cloud Run URL in prod). One Google OAuth client lists both redirect URIs; consent screen in Testing mode with the team and the lecturer as test users.
- Players: 4-character room code, then an HMAC-signed room-scoped token (`room, seat, role, exp`). No account.
- `@better-auth/infra` and the MCP plugin are not used.

## Consequences

- Zero signup friction for players; OAuth setup only touches the host.
- Room codes must be rate-limited (SECURITY.md §3).
