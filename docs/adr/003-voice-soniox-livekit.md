# ADR-003: Voice via MediaRecorder + Soniox; live mode via LiveKit Cloud SFU + Proxmox Python Agent

Status: Accepted · 2026-12-20 (Revised: LiveKit Cloud SFU replaces self-hosted TURN/SFU on Proxmox)

## Context

Defendants speak a 15 s excuse in Thai. The clip must replay to the room, and text must reach the scorer quickly. Spoken text and typed text (and load tests) must take the same path. Self-hosting a LiveKit SFU + TURN TLS 443 server behind campus/home NAT adds domain/TLS/UDP risk with zero extra course-rubric credit, whereas Proxmox already runs Postgres, Redis, and the K3s Python worker/agent.

## Decision

- Core: MediaRecorder records the replay clip (`audio/webm`, `audio/ogg`, or `audio/mp4` on iOS); Soniox `stt-rt-v6` streams from the browser with a short-lived temporary key; `stt-async-v6` as fallback; TTS `tts-rt-v2`.
- Live mode: **LiveKit Cloud** (Build plan `$0/mo`, configured via `LIVEKIT_URL` — swappable to self-hosted via env without code changes) + **LiveKit Agents (`services/worker`)** running on Proxmox (outbound WebSocket, zero inbound ports) with `livekit-plugins-soniox` (`model="stt-rt-v6"` set explicitly; plugin default v5 is removed 2027-02-01). No Pipecat.
- Voice and text both end in one turn orchestrator.

## Consequences

- Mic needs HTTPS (or localhost): phone testing needs a tunnel or Cloud Run HTTPS.
- Temporary keys must be scoped and short (see SECURITY.md §4).
- Zero campus NAT/UDP firewall failures for Live Talk while preserving full Hybrid Cloud architecture.
