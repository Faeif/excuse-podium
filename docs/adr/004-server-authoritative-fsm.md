# ADR-004: Server-authoritative FSM with clamped LLM deltas

Status: Accepted · 2026-12-20

## Context

Many phones act at once (votes, sabotage cards, heckles). LLM output is untrusted and can be steered by player text.

## Decision

- The server owns room phase, timers, quotas and scores. Clients render SSE state and count down from server deadlines.
- Concurrency via Redis (`SET NX PX` locks, atomic quotas); SSE fan-out via Redis pub/sub across instances.
- The LLM returns schema-validated, bounded deltas; code clamps them, a deterministic FSM decides phases and the winner, and card checks run in code.

## Consequences

- Clients stay thin and cannot cheat by editing state.
- Prompt injection can at most move one clamped delta.
