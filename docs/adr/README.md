# Architecture Decision Records

One file per decision: context, decision, consequences. Never edit an accepted ADR's decision; write a new one that supersedes it and mark the old one `Superseded by ADR-xxx`.

| ADR                                    | Decision                                                                                | Status                                  |
| :------------------------------------- | :-------------------------------------------------------------------------------------- | :-------------------------------------- |
| [001](001-react-vite-hono.md)          | React + Vite SPA and Hono API instead of Next.js                                        | Accepted                                |
| [002](002-hybrid-cloud-run-proxmox.md) | Cloud Run for API, Proxmox K3s for worker/Redis/PG, env-only fallback to Neon + Upstash | Accepted                                |
| [003](003-voice-soniox-livekit.md)     | Voice: MediaRecorder + Soniox; live mode LiveKit only                                   | Accepted                                |
| [004](004-server-authoritative-fsm.md) | Server-owned FSM, Redis locks, clamped LLM deltas                                       | Accepted                                |
| [005](005-auth-hosts-only.md)          | Better Auth (Google) for hosts only; players use room code + HMAC token                 | Accepted (revises ARCHITECTURE ADR-005) |
| [006](006-tokens-from-purist.md)       | Design tokens from Purist, compiled to a locked Tailwind v4 theme                       | Accepted                                |
| [007](007-content-as-data.md)          | Stages, cards, rules, prompts as validated JSON, not code                               | Accepted                                |
| [008](008-audio-host-only.md)          | Audio from the host screen only; Record phase silent                                    | Accepted                                |
| [009](009-tailwind-token-theme.md)     | Tailwind v4 with a theme generated from tokens                                          | Accepted                                |
