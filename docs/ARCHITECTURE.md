# System Architecture Spec — Excuse Podium V3 (`docs/ARCHITECTURE.md`)

> สถาปัตยกรรมสำหรับ **Excuse Podium V3** (240-229 SDA · เดโม 5 ม.ค. 2569 ห้อง R301)
> ยึดหลัก: **Stateless Edge (Cloud Run) · Single-Authority FSM & Locks (Proxmox) · Hybrid FinOps**

---

## 1. High-Level Topology (`React + Hono` on GCP ↔ `K3s + Redis + PG` on Proxmox)

```text
Host Projector (1440×900 Chrome) & Mobile Players (390×844 Safari/Chrome)
 ├── Audio Clip Upload (Core W1): MediaRecorder (webm/ogg/mp4) ──► GCS Signed PUT (CORS + 1-day TTL)
 ├── Live STT Stream (Core W1):   Browser Mic ──► Soniox stt-rt-v6 (60s temp key; fallback stt-async-v6)
 ├── Live Talk (W2 LIVE_MODE):    WebRTC ──► LiveKit SFU (TURN TLS 443 / LiveKit Cloud) ◄──► LiveKit Agent
 │
 └── UI + REST + SSE ──► Cloud Load Balancer ──► Cloud Run: Hono API (timeout=3600s, min-instances=1 demo)
                                                  ├── Container 1: Hono API (Zod boundary, pg.Pool max=5,
                                                  │                1 shared Redis Pub/Sub subscriber/instance)
                                                  ├── Container 2: Tailscale userspace sidecar + TCP forwarder
                                                  │                (127.0.0.1:5432 → PG, 127.0.0.1:6379 → Redis)
                                                  └── Publish Turn / Game Events ──► Cloud Pub/Sub
                                                                                         │
      ┌──────────────────────────────────────────────────────────────────────────────────┘
      ▼
Proxmox VE Private Cloud (VM + Docker Compose / K3s + Tailscale Mesh + Snapshot & vzdump Backup)
 ├── Redis 7 (Room state, SET NX PX locks, Pub/Sub fan-out, room:deadlines ZSET, kicked set)
 ├── PostgreSQL 16 (Better Auth host sessions, match history, endings, custom episodes)
 ├── Python 3.12 Worker (K3s Deployment + HPA 1..6 Pods; Docker Compose fallback if K3s delayed)
 │     ├── Distributed FSM Deadline Ticker (polls Redis ZSET + SET NX PX lock — never setTimeout in Cloud Run)
 │     ├── ThreadPoolExecutor (I/O): 3× Parallel Gemini Flash cast replies (clamped deltas) + Soniox TTS lead
 │     └── ProcessPoolExecutor (CPU): Deterministic M_det (Thai segmented word match + aliases) & Bayesian score
 │
 └── Cloud Function Gen 2 (services/ops-fn): Subscribes game.ended / budget.alert ──► Discord Summary & Kill-Switch
```

---

## 2. Core Control Logic (แยก Logic ตายตัวออกจาก LLM)

1. **Server-Authoritative FSM (`ADR-004`):**
   - State machine: `LOBBY → EYECATCH → SABOTAGE → PREP → TWIST? → CHALLENGE → SHOWTIME[i] → RUNOFF? → RESULTS → CLOSED`
   - **Timer Authority:** Cloud Run เป็น stateless scale `0..N` จึงห้ามใช้ `setTimeout()` ใน Hono — ตัวตรวจหมดเวลา phase อยู่ที่ Proxmox worker ผ่าน Redis ZSET (`room:deadlines`) + `SET NX PX` lock โดย worker หลับด้วย `BLPOP` จนถึงกำหนดถัดไป และคนที่ตั้งกำหนดใหม่เป็นคนปลุก (ไม่ถามซ้ำ เพราะ Redis คิดเงินต่อคำสั่ง) เพื่อให้ transition เกิดครั้งเดียวแน่นอน
2. **Reliable SSE Fan-Out & Reconnect:**
   - Cloud Run ตั้ง HTTP request timeout `3600s` และส่ง `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, `:ping` ทุก 15 วิ
   - ใช้ **1 shared Redis Pub/Sub subscriber ต่อ 1 Cloud Run instance** กระจายลง `Map<roomCode, Set<stream>>` ในหน่วยความจำ (กัน connection ระเบิดตอน 200 VU)
   - ทุกครั้งที่ client เปิดหรือ reconnect SSE เซิร์ฟเวอร์ส่ง `room.snapshot` เต็ม + monotonic `seq` + `serverNow` ทันที เพื่อกู้ event ที่หลุดระหว่าง Wi-Fi ห้อง R301 กระตุก
3. **Zero-Wait Parallel Scoring Pipeline:**
   - ขณะจอโฮสต์เล่น Replay คลิปเสียงจำเลยคนที่ 1 (15 วิ), worker ดึงงานจาก Pub/Sub → ถอดเสียง fallback (ถ้าจำเป็น) → ยิง Gemini Flash 3 ตัวละครพร้อมกัน (`ThreadPoolExecutor`) → คำนวณ `M_det` แบบ deterministic (`ProcessPoolExecutor`, ใช้ Thai segmentation `pythainlp` / `Intl.Segmenter` + `aliases[]`) → สังเคราะห์ Soniox TTS ตัวหลัก (`tts-rt-v2`, ≤ 115 ตัวอักษร) → เก็บผลพร้อมเสิร์ฟใน Redis
   - Gemini คืนเฉพาะคะแนน/delta ใน schema ที่ clamp แล้ว (`0–10` / `[-30, +30]`) ไม่สามารถเปลี่ยน phase หรือชนะเกมเองได้
4. **Distributed Locks & Idempotency:**
   - ทุก POST mutation (`join`, `sabotage`, `vote`, `turn`) ทำ idempotent ด้วย Redis Lua script / `SET NX PX` (ลด Tailscale RTT เหลือ 1 round-trip แทน 3–4 รอบ)
5. **Pre-Demo Health Strip (Host Panel only):**
   - `GET /api/healthz` / `/readyz` รายงาน `redisRttMs`, `workerHeartbeatAgeSec`, `sseClients`, `llmMode`, `voiceMode`, `flags` ให้ Host Panel (`P`) แสดงก่อนกดเริ่มเกมหน้าห้อง

---

## 3. Waterfall FinOps Cost Design

| Layer | ตัวจัดการ | Latency | ต้นทุน | บทบาท |
| :--- | :--- | :---: | :---: | :--- |
| **L0** | Deterministic FSM, `M_det`, `catchphrase_bank`, stock fallbacks | `< 10 ms` | **`$0`** | เช็คการ์ด, โหวต, นับเวลา, แซว CAP! ท่วม |
| **L1** | Proxmox Redis + PostgreSQL + K3s Worker | `< 50 ms` | **`$0`** (VM เดิม) | เก็บ state, lock, worker HPA แทน Cloud SQL / GKE |
| **L2** | Cloud Run API/Web (`0..N`, `min-instances=1` เฉพาะตอนเดโม/k6) | `< 100 ms` | Free tier / ต่ำมาก | Scale to zero นอกเวลาซ้อม |
| **L3** | Gemini 2.5 Flash (3× parallel) + Soniox (`stt-rt-v6` + 1× lead `tts-rt-v2`) | `~1.5–2.5 s` | ต่ำ (`LLM_MODE=mock` ตอน k6) | ลดค่า TTS 67% ด้วย 1× lead voice + 2× text bubbles |

---

## 4. Architecture Decision Records (`docs/adr/`)

รายการ ADR ทั้งหมดดูที่ [docs/adr/README.md](adr/README.md):
- **ADR-001:** React 19 + Vite + Hono
- **ADR-002:** Hybrid Cloud Run (multi-container Tailscale sidecar) + Proxmox (K3s worker HPA + Redis/PG)
- **ADR-003:** Voice Core = MediaRecorder + GCS Signed URL + Soniox (`stt-rt-v6` / `tts-rt-v2`); Live Mode = LiveKit only (no Pipecat)
- **ADR-004:** Server-Authoritative FSM + Clamped LLM Deltas
- **ADR-005:** Host-Only Better Auth (Google OAuth) + Room-Scoped HMAC Player Tokens
- **ADR-006 / ADR-009:** `@ep/tokens` จาก Purist V2 (`Sitcom Stage` dark only) → Tailwind v4 theme
- **ADR-007:** Content as Validated JSON Data (`packages/scenarios`)
- **ADR-008:** Host-Only Audio Mixer (3 bus + ducking + silent Record phase)
