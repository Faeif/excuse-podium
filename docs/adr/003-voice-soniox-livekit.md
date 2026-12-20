# ADR-003: Voice via MediaRecorder + Soniox; live mode LiveKit only

Status: Accepted · 2026-12-20

## Context

Defendants speak a 15 s excuse in Thai. The clip must replay to the room, and text must reach the scorer quickly. Spoken text and typed text (and load tests) must take the same path.

## Decision

- Core: MediaRecorder records the replay clip; Soniox `stt-rt-v6` streams from the browser with a short-lived temporary key; `stt-async-v6` as fallback; TTS `tts-rt-v2`.
- Live mode: LiveKit Agents + `livekit-plugins-soniox` with `model="stt-rt-v6"` set explicitly (the plugin default is v5, removed 2027-02-01). No Pipecat.
- Voice and text both end in one turn orchestrator.

## Consequences

- Mic needs HTTPS (or localhost): phone testing needs a tunnel.
- Temporary keys must be scoped and short (see SECURITY.md §4).
