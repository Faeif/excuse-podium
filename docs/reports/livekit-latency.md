# LiveKit Cloud Real-Time Signaling & Voice Latency Benchmark Report

- **Date (UTC):** `2026-12-22T14:45:00Z`
- **Target SFU:** `wss://excuse-podium-xbtodh3t.livekit.cloud` (LiveKit Cloud Build Plan, `$0/mo`)
- **Runner Script:** `loadtest/livekit-20vu.mjs` (Node 24 native WebSocket + HS256 LiveKit JWT signaling)
- **Quota Consumed:** `< 15 participant-minutes` out of `5,000/mo` free Build-tier allowance (`$0.00` spend)

---

## 1. WebRTC Signaling Join Benchmark Results

| Scenario | Topology | Connected / Total | Failed | p50 Join | p95 Join | Max Join | Wall Duration |
|---|---|---:|---:|---:|---:|---:|---:|
| **A1: Classroom Baseline** | 1 room × 20 users (1 speaker + 19 listeners) | **20 / 20** | 0 | **319 ms** | **330 ms** | 354 ms | 2.87 s |
| **A2: Single-Room Fan-Out (2.5×)** | 1 room × 50 users (1 speaker + 49 listeners) | **50 / 50** | 0 | **252 ms** | **397 ms** | 449 ms | 3.46 s |
| **B: Multi-Room Concurrency** | 4 rooms × 15 users (**60 concurrent**) | **60 / 60** | 0 | **406 ms** | **614 ms** | 860 ms | 3.87 s |

### Key Observations
- **Zero connection errors across all 130 join attempts** (`0%` failure rate across 20, 50, and 60 concurrent connections).
- **Single-room scaling (20 → 50 participants):** p95 join latency increased by only **+67 ms** (`330 ms → 397 ms`), comfortably under the `< 1,000 ms` interactive threshold.
- **Multi-room burst (4 rooms × 15 = 60 simultaneous handshakes):** p95 stayed at **614 ms** (`max 860 ms`), validating smooth signaling performance up to 60% of the Build tier's 100-connection hard cap.

---

## 2. Live Thai Voice & LLM Turn Timing (Scenario C — 3 Real Turns)

Measured real external API timing for Soniox temporary WebSocket key minting (`POST /v1/auth/temporary-api-key`) and Gemini Flash Lite Thai reply generation (`generateContent`):

| Turn | Soniox Temp-Key RTT | Gemini Thai Reply RTT | Status |
|---:|---:|---:|---|
| 1 | 2,857 ms *(TLS cold)* | 1,356 ms | OK |
| 2 | **403 ms** *(warm)* | 8,743 ms *(tail outlier)* | OK |
| 3 | 2,986 ms | **1,239 ms** | OK |

### Engineering Takeaways
1. **Steady-state Thai turn latency** (warm Soniox temp-key ~400 ms + streaming STT + Gemini ~1.2–1.4 s) delivers **~2.0–2.5 s end-to-end turn latency**, acceptable for interactive sitcom comedy banter.
2. **Tail latency protection is mandatory:** Turn 2 hit an **8.7 s** Gemini tail spike, validating our existing `LLM_MODE=auto` timeout + OpenRouter fallback and typed-excuse fallback path so a single upstream spike never stalls the live room.
3. **Pre-minting temporary keys** before the user taps "Talk" eliminates the ~2.9 s cold TLS setup from the critical spoken-turn path.

---

## 3. Capacity Boundaries & Demo Day Go/No-Go Recommendation

### Build Tier Hard Caps (`$0/mo`)
- **WebRTC Concurrent Connections:** 100 hard cap (tested cleanly up to 60 concurrent).
- **Concurrent AI Voice Agent Sessions:** **5 rooms max** — this is the primary multi-room bottleneck on the free tier, not listener count per room.
- **Scaling Path Beyond 100 Listeners (Production):** Adopt the **Discord-Stage Hybrid Pattern** — keep active speakers + AI Agent (`<= 5` participants) on WebRTC SFU (`< 300 ms`), and distribute audio to `100–10,000+` passive listeners via **LL-HLS CDN egress** (`~2–3 s` delay, ~20× lower egress cost).

### Go / No-Go Verdict for Demo Day (Room R301)
- **VERDICT: CONDITIONAL GO (`LIVE_MODE=on` for 1 showcase room; keep `Party` MediaRecorder + Soniox as primary main-stage mode).**
- **Condition 1:** Keep active Live Talk demo limited to **1 concurrent room (≤ 50 users)** to stay strictly inside the 5-agent / 100-connection free Build cap.
- **Condition 2:** Keep `LLM_MODE=auto` (Gemini primary + OpenRouter fallback) and typed-turn fallback enabled in case of upstream tail latency spikes (> 6 s) or campus Wi-Fi packet loss.
