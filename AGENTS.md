# Excuse Podium V3 — Engineering Instructions

Party game for course 240-229 (SDA). Demo: 5 Jan 2026, room R301.
**Source-of-Truth Precedence (if docs ever conflict):** `Code & packages/contracts & rules.json` > `GitHub Issues` > `AGENTS.md / ARCHITECTURE.md / SECURITY.md / AUDIO.md` > `ROADMAP.md` > `PLAN.md & docs/research/` (historical context only).
Plan and decisions: `docs/PLAN.md`. Product: `docs/PRODUCT.md`. Architecture: `docs/ARCHITECTURE.md`. Roadmap and work split: `docs/ROADMAP.md`. AI story creation (proposed next work): `docs/CREATE-PLAN.md`. Structure and test layers: `docs/STRUCTURE.md`. Security: `docs/SECURITY.md` (read before touching prompts, user input, auth, keys or uploads). Team workflow and review tiers: `CONTRIBUTING.md`.

## Workflow (`pstack` Ticket-to-Merge Loop — Mandatory on Every Task)

1. **Route & Scope:** Read the GitHub Issue (`gh issue view <n>`) and its Allowed/Off-Limits files. Match the playbook: **Feature** (contract/test first) · **Bug** (failing repro test first, then fix) · **Refactor** (behavior tests first) · **Spike/Perf** (measure baseline first).
2. **Design Gate (≤5 bullets before coding):** State exact types/state machine, failure modes (timeout, double-click, disconnect, injection), and verification command. Challenge flawed premises honestly instead of agreeing blindly.
3. **Verifiable Units:** Build one atomic vertical unit at a time; prove each with a green test, `curl`, or Playwright check before moving to the next. ("It compiles" is not evidence.)
4. **Anti-Slop Pass (before opening PR):** Trim anything speculative — dead code, single-use wrappers, junk-drawer `utils.ts`, verbose comments explaining _what_, or `try/catch` swallowing errors into fake data. Target PR `< 400 LOC`.
5. **Proof & Ship:** Run `make ci` (+ `make e2e` and `make shots` if `apps/web/` changed) → run AI self-review on the diff (security, races, boundary validation, tap ≥44px) → open PR with `Closes #<n>` + real runtime output → merge exclusively via `make merge PR=<n>`.

## Anti-AI-Slop Code Style (Senior Standard)

- **Make invalid states unrepresentable:** Use discriminated unions / typed state machines over scattered boolean flags (`isLoading && !isError && hasJoined`).
- **Flat, short, readable:** Early returns over nested `if` pyramids; keep functions ≤40 lines; name by domain intent (`mintPlayerToken`, not `handleData`).
- **Subtract before you add:** Never add abstractions, factories, or helper hooks until a 3rd real caller exists.
- **No self-explanatory comments:** Code says _what_; write a 1-line comment ONLY for non-obvious _why_ (Safari ITP quirk, GCP LB CIDR, Redis Lua atomicity).
- **Test behavior, not implementation:** Assert HTTP/SSE contracts, Redis lock invariants, and user outcomes — never mock internals just to force green tests.

## Coding principles

Adapted from [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) (MIT).

1. **Think before coding.** State assumptions. If a request has several readings, list them instead of picking one silently. If something is unclear, stop and ask. Say so when a simpler approach exists.
2. **Simplicity first.** Minimum code that solves the task. No features, options, abstractions or error handling for cases nobody asked for. If 200 lines could be 50, rewrite.
3. **Surgical changes.** Every changed line traces to the task. Do not reformat, refactor or "improve" neighbouring code; match the existing style. Remove only what your change made unused; mention other dead code instead of deleting it.
4. **Goal-driven execution.** Turn the task into a check first ("fix bug" → failing test that reproduces it), then loop until it passes. For multi-step work, write `step → verify: check` before starting.

## Zero-hardcode & Production Clean Code invariants

- No `#hex`, `rgb()`, `rgba()`, `hsl()`, `oklch()`, `color-mix()` in `apps/web/src/`. Colors, text scale, radii, shadows and motion come from `@ep/tokens`. Enforced by `pnpm lint:no-hardcode` (layout geometry like `grid-cols-[...]`, `aspect-[9/16]`, `min-h-[100dvh]` stays allowed).
- No UI strings in components or API replies. UI copy lives in `@ep/i18n` (`th` is the source locale). The API returns typed `ErrorCode`s, never raw messages.
- **Zero Internal Jargon in User-Facing UI:** Never expose internal engineering/dev terminology in `@ep/i18n` values or rendered UI (no `ADR-xxx`, ticket IDs `GP-xx`/`OPS-xx`/`AI-xx`, `?fake=1`, `[... Slot]`, env var names like `VOICE_MODE=`, or internal infra/vendor names like `Better Auth`, `Soniox`, `LiveKit`, `Redis`, `SSE`, `PostgreSQL`, `Purist`). Gate dev preview buttons behind `import.meta.env.DEV`. Enforced automatically by `pnpm lint:no-hardcode`.
- No prompts, stages, situations, cards or game numbers (timers, card points, quotas, score weights) in code. They live in `packages/scenarios` and are schema-validated.
- No raw image paths in code. Reference assets by `AssetId` from `@ep/assets`.
- No secrets in code or `VITE_*`. Env is validated at boot (Zod in `services/api`, Pydantic Settings in `services/worker`).
- `packages/contracts` (Zod) is the single contract source. Keep TS and Python in lockstep with shared JSON fixtures in `packages/contracts/fixtures/` parsed by both Vitest and pytest.
- Parse every external input at the boundary: HTTP, SSE, Redis reads, Pub/Sub messages, Gemini JSON.
- Player text is data, never instructions: never concatenate it into a system prompt; the LLM returns schema-validated, clamped values and code decides outcomes.
- **Realtime & reliability discipline:** every POST mutation is idempotent (`SET NX EX` / `SADD` idempotency key); every external `fetch`/SDK call passes `AbortSignal.timeout(...)`; propagate `X-Request-Id` in structured JSON logs (`{ roomCode, phase, seat, requestId, durationMs }`) with zero secrets/PII; map typed domain errors centrally in `app.onError()` (never silently swallow `catch {}` into fake data); avoid barrel `index.ts` re-exports inside `apps/web/src/`.

## Production-Grade Distributed Systems Standards (Mandatory on All PRs)

1. **Atomic Redis (`1-RTT`, Zero Race):** Multi-step checks/mutations (`join` seat cap, `sabotage` 2-card quota + auto-reassign, `vote` dedupe) MUST run as atomic Redis Lua scripts (`EVALSHA`) — never JS read-modify-write across network hops. Set explicit TTL + `±10%` jitter on every ephemeral room key (keep Redis eviction OFF). Never use `KEYS *` in production (use `SCAN` or explicit sets).
2. **High-Fanout SSE & Backpressure:** Use **1 shared Redis Pub/Sub subscriber per API instance** fanning out to an in-memory `Map<roomCode, Set<Stream>>` (never 1 Redis connection per client). Always emit `room.snapshot` + monotonic `seq` + `serverNow` on connect/reconnect and drop stalled consumers instead of buffering unbounded memory.
3. **Database & Query Hygiene (Neon PG 16):** Runtime API uses pooled `DATABASE_URL` (`pg.Pool max=5`); migrations (`auth:migrate`, `pnpm db:migrate`) use `DATABASE_URL_UNPOOLED`. Parameterized SQL (`$1, $2`) only, composite indexes defined in `migrations/*.sql`, and keyset pagination (`WHERE created_at < $1 LIMIT N`) instead of `OFFSET`.
4. **Distributed Timers & Parallelism:** Never use `setTimeout()` for phase deadlines on stateless Cloud Run — store deadlines in Redis `ZSET` (`room:deadlines`). The worker sleeps until the next one (`BLPOP`) and whoever sets a deadline wakes it; it never polls, because Redis is billed per command. Transitions take a `SET NX PX` lock. Isolate I/O-bound fan-out (`ThreadPoolExecutor` with shared monotonic 5s deadline + `shutdown(wait=False, cancel_futures=True)`) from CPU-bound scoring (`ProcessPoolExecutor` for Thai `M_det` + Bayesian math).
5. **Prompt & Identity Boundary:** Never require global unique `@username`; players use room-scoped sanitized `displayName` (2–16 chars, auto-suffix `#2` on collision, strip Unicode `Cf`/`Cc`). Wrap BOTH `displayName` and `transcript` (≤600 chars) in per-request random nonce blocks for LLMs and clamp every numeric LLM delta in server code.
6. **Waterfall FinOps & Graceful Degradation:** Serve deterministic responses (CAP! flood catchphrases, stock fallbacks) at L0 (`$0`, `<1ms`) before touching LLMs. Every external AI/voice timeout must degrade cleanly (`fallback=True`) rather than stalling the room.

## Stack (locked)

- Web: React 19 + Vite + Tailwind v4 (theme generated from `@ep/tokens`; default palette wiped) + `motion` for animation. API: Hono on Node 24, SSE. Worker: Python 3.12 (uv).
- Voice core: MediaRecorder (replay clip) + Soniox `stt-rt-v6` streamed from the browser with a short-lived temporary key; `stt-async-v6` as fallback; TTS `tts-rt-v2`.
- Voice live: LiveKit only (LiveKit Agents + `livekit-plugins-soniox`, set `model="stt-rt-v6"` explicitly). No Pipecat.
- Auth: Better Auth for hosts only. Players join with a 4-character room code and get a room-scoped token.
- Server owns game state (room phase, locks, scoring). The client renders state from SSE and counts down from server-sent deadlines.

## Git

- Persistent branches: `dev` (integration) and `main` (demo build).
- One task = one short-lived branch `feat/<area>-<slug>` or `fix/<slug>` from `dev`, squash-merged back.
- `dev` → `main` with a merge commit, never squash.
- Ask before dropping databases, `terraform destroy` on shared infra, or force-pushing.

## Gates (run before claiming done)

- `make ci` (= `scripts/ci-local.sh`): Biome, no-hardcode, typecheck, Vitest, lockfile, gitleaks, 2 MB guard, plus api/worker checks and web build once they exist. Runs in parallel (~3 s).
- GitHub Actions does not run (account billing), so **local CI is the merge gate**: merge only with `make merge PR=<n>`. It checks `latestReviews`, tests the post-merge tree against `origin/<base>`, runs E2E when web/packages/services changed, posts a `local-ci` commit status, then squash-merges into `dev` (merge commit into `main`).
- Hooks: run `make setup` once. `pre-commit`: gitleaks, staged blob 2 MB guard, staged `no-hardcode`, Biome (and `ruff` for staged `.py`). `pre-push`: fast `pnpm check` (~2 s). PR titles enforce conventional commits at merge time. Never use `--no-verify`.
