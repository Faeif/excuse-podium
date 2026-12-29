# Excuse Podium V3

> **Real-time multiplayer AI roleplay party game & interactive story platform on Hybrid Cloud**
> 240-229 Software Defined Architecture · Group 4 (`แฮกกาตุ๋ยเทมเพลส`) · Department of Computer Engineering, Prince of Songkla University

[![Production](https://img.shields.io/badge/Production-Cloud%20Run%20Live-16a34a?logo=googlecloud)](https://ep-web-766whykjgq-as.a.run.app)
[![Staging](https://img.shields.io/badge/Staging-Cloud%20Run%20Live-2563eb?logo=googlecloud)](https://ep-web-stg-766whykjgq-as.a.run.app)
[![Trivy](https://img.shields.io/badge/Trivy%20HIGH%2FCRIT-0%20%2F%200-16a34a)](docs/reports/security-and-dr.md)
[![Load Test](https://img.shields.io/badge/k6%20534%20VU-0.00%25%205xx-16a34a)](docs/reports/k6-200vu.md)

Six play modes running on **one unified Cloud-Native architecture**: **Party Classroom (3–64+)**, **Online / Duo-Duel**, **Solo Interactive (100+ episodes with `$0` GCS audio cache)**, **Creator Studio (AI story/art/voice clone + Stripe Live)**, **Live Talk (LiveKit WebRTC / Discord-Stage LL-HLS)**, and **Mega-Room (5,000+ HyperLogLog audience plane)** — built as a zero-install multi-language PWA (`19 KB` gz lazy i18n).

---

## Live Deployments (`asia-southeast1`)

| Environment                        | URL                                        | Billing Mode    | Scale / Flags                                                                                            |
| ---------------------------------- | ------------------------------------------ | --------------- | -------------------------------------------------------------------------------------------------------- |
| **Production (`main` · `v1.3.1`)** | https://ep-web-766whykjgq-as.a.run.app     | **Stripe Live** | Cloud Run `0..20` Edge + `ep-worker-http` `0..20` (Pub/Sub OIDC Push), 3-Layer DR Snapshots, Web Push ON |
| **Staging (`dev`)**                | https://ep-web-stg-766whykjgq-as.a.run.app | Stripe Test     | Cloud Run `0..6` Edge + `ep-worker-http-stg` `0..6` (isolated `excuse-turns-stg`)                        |

---

## System Architecture

### All-in-One Cloud Overview (`v1.3.0` · Recommended Starting Point)

![Excuse Podium V3 All-in-One Cloud Architecture Overview](docs/diagrams/arch-cloud-overview.svg)

### Staff-SWE Scaling Techniques: Before vs After (4 Pillars)

![Excuse Podium V3 Staff-SWE Scaling Techniques](docs/diagrams/arch-scale-techniques.svg)

### Discord-Stage Hybrid Audio & 4-Tier Algorithmic Cost Funnel

![Excuse Podium V3 Discord-Stage Audio and Cost Funnel](docs/diagrams/arch-discord-stage-cost.svg)

### Next-Stage Scale Roadmap (`v1.3.0` → `10K` → `100K+` Users)

![Excuse Podium V3 Next-Stage Scaling Roadmap](docs/diagrams/arch-future-scale-roadmap.svg)

### Complete 6-Layer System Architecture (Master Blueprint · `v1.3.0`)

![Excuse Podium V3 Complete Production System Architecture](docs/diagrams/arch-master-architecture.svg)

### System Context Overview (C4 Level 1)

![Excuse Podium V3 System Context Overview](docs/diagrams/arch-system-context.svg)

### Software & Engine Architecture (C4 Level 2 Container View)

![Excuse Podium V3 Software & Engine Architecture](docs/diagrams/arch-software-engines.svg)

### Hybrid Cloud Deployment & Network Boundaries (C4 Deployment View)

![Excuse Podium V3 Hybrid Cloud Deployment](docs/diagrams/arch-cloud-deployment.svg)

### Zero-Downtime CI/CD & 3-Channel Discord Ops Pipeline

![Excuse Podium V3 CI/CD and Ops Pipeline](docs/diagrams/arch-cicd-ops-pipeline.svg)

### Core Engineering Highlights

- **Overlapped Replay-Scoring Pipeline & All-3-Cast Parallel TTS:** Runs 3× parallel LLM judge calls (`ThreadPoolExecutor`), CPU-isolated Thai word-segmented scoring (`ProcessPoolExecutor`), and 3× parallel Soniox expressive TTS (`tts-rt-v2`) with GCS offload (`Workload Identity`) inside the 15-second replay window — every judge speaks on stage in sync with their spotlight & score paddle.
- **Distributed Concurrency & Quota Hardening:** Server-authoritative FSM via Redis ZSET deadline ticker, 1-RTT `EVALSHA` atomic Lua locks (cut Redis heartbeat commands by **85–95%**), 1 shared Redis Pub/Sub subscriber per Cloud Run instance (`O(1)` connections), and 250 ms vote/reaction coalescing.
- **Resilience & Observability:** 4-level LLM failover (`OpenRouter → Cross-Vendor → Google Direct → Local Fallback`), `ProviderCircuitBreaker` (`CLOSED/OPEN/HALF_OPEN`) + `L0→L1→L2` degradation ladder, `API_ROLE` service bulkhead, W3C `traceparent` propagation, Transactional Outbox (`026_outbox_events.sql` + `FOR UPDATE SKIP LOCKED`), and 3-channel actionable Discord Ops (`ops-fn` v3 with GCS monthly billing milestone deduplication).
- **Security & FinOps Defense-in-Depth:** Nonce-wrapped LLM prompts with clamped deltas, automated 26-migration PostgreSQL `ENABLE + FORCE ROW LEVEL SECURITY` CI gate (`rlsCoverage.test.ts`), Alpine non-root containers (**Trivy 198 → 0 HIGH/CRITICAL**), strict CSP + canonical Cloud Run OAuth host redirect, 24 h PDPA GCS auto-delete, Artifact Registry `DELETE` policy, and ฿1,000 automated VM kill-switch.

---

## Verified 240-229 SDA Evidence (Cat I–VI)

| SDA Category                   | Delivered Components                                                                                                                                 | Live Verification                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Cat I · Cloud & Serverless** | Cloud Run (`api`, `web`, `worker`, `ep-api-migrate` Job), Cloud Build 2nd-Gen CD, GCS 24h TTL + TTS offload, Cloud Functions Gen 2 (`ops-fn` v3)     | Live on GCP Stg + Prod (`ops-fn` HTTP 200, 0 OOM)                                                   |
| **Cat II · IaC & Hybrid**      | Terraform (95+ resources + gated CDN/LB flags), Multi-stage Alpine Docker, K3s KEDA `1..12` YAML, Tailscale gVisor MTU 1360 empirical spike          | Terraform applied + [Tailscale 20/20 empirical report](docs/report/Excuse-Podium-V3-SDA-Report.pdf) |
| **Cat III · Event-Driven**     | 1-Sub Redis SSE, Cloud Pub/Sub + Eventarc, Transactional Outbox (`026`), Live RFC 8292 Web Push (`VAPID ON`)                                         | Live + **534 VU / 35,345 reqs · 0.00% 5xx**                                                         |
| **Cat IV · Security & Ops**    | FORCE RLS CI Gate (26 migrations), 4 Least-Privilege SAs, Trivy `0/0`, strict CSP, W3C `traceparent`, 3-channel Discord Ops + monthly billing dedupe | Verified ([Security & DR Report](docs/reports/security-and-dr.md))                                  |
| **Cat V · Parallel & Cost**    | `EVALSHA` Lua (-85–95% Redis), ZSET FSM, ThreadPool/ProcessPool, AI Circuit Breaker, 4-Tier FinOps (฿1,000 cap + AR cleanup)                         | **11/11 Local CI** + 4-viewport Playwright E2E                                                      |
| **Cat VI · Others & Scale**    | Upstash Redis (`2–3 ms`), Lazy i18n (`index.js` **19 KB gzip**), Mega-Room HLL, Discord-Stage LL-HLS, Global PPP & 4-stage feed                      | k6 **30 VU p95 186.9 ms** · LiveKit **60 VU p95 614 ms**                                            |

---

## Tech Stack & Repository Layout

```text
apps/web/           React 19, Vite 8, Tailwind v4, Web Audio Mixer, PWA Service Worker
services/api/       Hono (Node 24), Better Auth, Neon PostgreSQL 16 (FORCE RLS), Upstash Redis, Stripe
services/worker/    Python 3.12, Pydantic v2, ThreadPool/ProcessPool, Soniox STT/TTS, LiveKit Agents, 24/7 HTTP mode
services/ops-fn/    Cloud Functions Gen 2 (Python 3.12) — 3-channel Discord Ops & ฿1,000 FinOps Kill-Switch
packages/           contracts (Zod + golden fixtures), scenarios (100+ stories), i18n, tokens, assets
migrations/         26 idempotent SQL migrations (run automatically via Cloud Run Job in CD)
infra/              Terraform IaC, Cloud Build 2nd-Gen pipeline (canary smoke gates), K3s KEDA YAML
loadtest/           k6 load tests (mock-AI hard-locked for $0 test spend)
docs/               Architecture specs, ADRs, verification reports, Typst SDA Report & Presentation Slides
```

---

## Quick Start (Local Development)

Requires **Node 24**, **pnpm 10**, **uv**, **gitleaks**, and **Docker** (for local Postgres + Redis).

```sh
make setup   # verify toolchain, install deps, git hooks & Playwright Chromium
cp .env.example .env
make dev     # start local Postgres/Redis + API + Web (defaults to LLM_MODE=mock, VOICE_MODE=mock)
make check   # biome lint, no-hardcode check, TypeScript typecheck & Vitest suite
make ci      # full parallel local CI (11 gates)
```

---

## Documentation & Course Deliverables

- **Formal SDA Report (Thai · Typst PDF):** [Excuse-Podium-V3-SDA-Report.pdf](docs/report/Excuse-Podium-V3-SDA-Report.pdf) ([source](docs/report/main.typ))
- **10-Min Presentation Slides (16:9 · Typst PDF):** [Excuse-Podium-V3-SDA-Slides.pdf](docs/demo/Excuse-Podium-V3-SDA-Slides.pdf) ([source](docs/demo/slides.typ))
- **Architecture Spec & ADRs:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/adr/](docs/adr/README.md)
- **Security Plan & Verification Reports:** [docs/SECURITY.md](docs/SECURITY.md) · [k6 Load Test](docs/reports/k6-200vu.md) · [Security & DR](docs/reports/security-and-dr.md) · [LiveKit Latency](docs/reports/livekit-latency.md)
- **Demo Runbook & Show Script:** [docs/DEMO-RUNBOOK.md](docs/DEMO-RUNBOOK.md) · [docs/demo/show-script.md](docs/demo/show-script.md)
