# ADR-002: Hybrid Cloud Run + Proxmox K3s

Status: Accepted · 2026-12-20

## Context

Course grading rewards cloud deployment, hybrid infra and concurrency. GCP credits are limited. The team owns a Proxmox host.

## Decision

- API on Cloud Run (scales 0..N, HTTPS URL for free).
- Worker, Redis 7 and PostgreSQL 17 on Proxmox K3s, reached from Cloud Run over Tailscale.
- Every backend address is an env var (`DATABASE_URL`, `REDIS_URL`). Fallback if Tailscale from Cloud Run fails: Neon (Postgres) + Upstash (Redis), switched by env only.
- Local dev: docker compose with the same Postgres/Redis versions.

## Consequences

- The Cloud Run → Tailscale link is the riskiest piece; it is the first unit of P5.
- If the link is down, auth is down too (Better Auth lives in PG).
- Same image in every environment; only env differs.
