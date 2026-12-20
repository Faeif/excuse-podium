# Excuse Podium V3 — Engineering Instructions

Party game for course 240-229 (SDA). Demo: 5 Jan 2026, room R301.
Plan and decisions: `docs/PLAN.md`. Product: `docs/PRODUCT.md`. Architecture: `docs/ARCHITECTURE.md`. Security: `docs/SECURITY.md` (read before touching prompts, user input, auth, keys or uploads).

## Workflow

- Decompose work into small units; each ends in machine-verifiable proof (green test, typecheck, runtime output) before the next.
- "It compiles" is not evidence. Verify on the running surface (curl, Playwright, live room) before claiming done.
- Smallest change that fully solves the problem. No speculative abstractions, no self-explanatory comments.

## Zero-hardcode invariants

- No `#hex`, `rgb()`, `rgba()`, `hsl()` in `apps/web/src/`. Colors, spacing, radii, type and motion come from `@ep/tokens`. Enforced by `pnpm lint:no-hardcode`.
- No UI strings in components or API replies. UI copy lives in `@ep/i18n` (`th` is the source locale). The API returns error codes, never messages.
- No prompts, stages, situations, cards or game numbers (timers, card points, quotas, score weights) in code. They live in `packages/scenarios` and are schema-validated.
- No image paths in code. Reference assets by semantic id from `packages/assets/manifest.json`.
- No secrets in code or `VITE_*`. Env is validated at boot (Zod in `services/api`, Pydantic Settings in `services/worker`).
- `packages/contracts` (Zod) is the single contract source. Never hand-edit generated Python contracts; run `pnpm contracts:sync`.
- Parse every external input at the boundary: HTTP, SSE, Redis reads, Pub/Sub messages, Gemini JSON.
- Player text is data, never instructions: never concatenate it into a system prompt; the LLM returns schema-validated, clamped values and code decides outcomes.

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

- `pnpm check` — Biome, no-hardcode, typecheck, Vitest.
- Python worker (once it exists): `cd services/worker && uv run ruff check . && uv run pytest`.
- Hooks: run `make setup` once; pre-commit runs gitleaks, the 2 MB file guard, no-hardcode and Biome on staged files.
