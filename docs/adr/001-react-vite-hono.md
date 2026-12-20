# ADR-001: React + Vite SPA and Hono API instead of Next.js

Status: Accepted · 2026-12-20

## Context

Host screen and phones need a fast, client-rendered game UI with WebRTC (LiveKit) and SSE. No SEO, no server-rendered pages.

## Decision

One React 19 + Vite SPA (`apps/web`) serves both the host stage and the phone controller via routes. API is Hono on Node 24 (`services/api`), sharing types through `hc<AppType>` and Zod contracts.

## Consequences

- No duplicated BFF; one typed client. Small Docker image, fast builds.
- No SSR: first paint depends on JS bundle size; keep the phone route light.
