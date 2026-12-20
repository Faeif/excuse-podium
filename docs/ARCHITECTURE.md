---

project: SDA-Multiverse-AI-Roleplay
doc_type: system-architecture
tags:

- 240-229-sda
- architecture
- hono
- soniox
- livekit
- gemini
- proxmox
- gcp
- algorithms

---

# System Architecture Spec (`docs/ARCHITECTURE.md`)

> สถาปัตยกรรมมาตรฐานวิศวกรรมสำหรับ **Multiverse AI Roleplay Arena** ยึดหลัก:
> **Stateless Edge (Scale 0 -> N) · Stateful Lock Core (0 Race Condition) · Hybrid Waterfall Cost Routing (`FinOps`)**

---

## 1. High-Level Topology (`React + Hono` on GCP <-> `K3s + Redis + PG` on Proxmox)

```text
Browser / Mobile QR (React 19 + Vite SPA)
 ├── Voice Input (Optional LiveMic) ──► LiveKit SFU ◄──► LiveKit Agent (services/worker live entrypoint)
 │                                                                 ├── Soniox Semantic Endpointing
 │                                                                 ├── Soniox STT (stt-rt-v6: $0.12/hr, Thai hints)
 │                                                                 └── Soniox TTS (tts-rt-v2: $0.70/hr, 3 Voices)
 │
 └── UI + Quick Cards + Hono RPC (hc<AppType>) + SSE ──► Cloud Load Balancer ──► Hono API (Cloud Run 0..N)
                                                              ├── Zod Boundary Validation (@hono/zod-validator)
                                                              ├── Redis 7 Lock + Semantic Cache (via Tailscale)
                                                              └── Publish Turn Event ──► Cloud Pub/Sub
                                                                                            │
      ┌─────────────────────────────────────────────────────────────────────────────────────┘
      ▼
Proxmox VE Private Cloud (VM + Docker / K3s + Tailscale Mesh + Snapshot & vzdump Backup)
 ├── Parallel Agent Workers (K3s Deployment + HPA 1..6 Pods, Python 3.12)
 │     ├── ThreadPoolExecutor (I/O Parallel): 3x Gemini Flash Characters + 1x Director LLM
 │     ├── ProcessPoolExecutor (CPU Parallel): Emotion Delta, Salience Scoring, Stress Batch
 │     ├── FSM Evaluator: Act 1 -> Act 2 Twist -> Climax -> Ending (Clamped +/-30 per turn)
 │     └── Writes State & Pushes SSE Notify ──► Redis 7 + PostgreSQL 17
 │
 └── Cloud Function Gen 2 (services/ops-fn): Subscribes game.ended / budget.alert ──► Leaderboard + Discord Alert
```

---

## 2. Core Algorithms & Control Logic (แยก Logic ตายตัวออกจาก LLM)

1. **Scatter-Gather DAG + Turn Relevance Router:**
   - ยิงคำขอไปยัง 3 Character Agents + 1 Director Agent พร้อมกันแบบ bounded fan-out (ลดเวลาจาก `~6–8s` เหลือ `~1.5–2s`)
   - ใช้ Heuristic / Trigger Weight เลือกตัวละครที่ตอบ **Full Audio + Text** ส่วนอีก 2 ตัวที่ผลกระทบเบากว่าตอบเป็น **Short Reaction Bubble** (ประหยัด Token & เสียงไม่ตีกัน)
2. **Deterministic Finite State Machine (`FSM`) + Delta Clamping:**
   - State Transition: `INTRO -> ACT_1 -> ACT_2_TWIST -> CLIMAX -> ENDED (GOOD | BAD | SECRET_CHAOS)`
   - บังคับให้ Gemini ส่งแค่ `trust_delta / anger_delta` แล้วโค้ด Python **Clamp ค่าไว้ใน `[-30, +30]` ต่อเทิร์น** — ให้ FSM เท่านั้นเป็นคนตัดสินจังหวะเปลี่ยน Act, Plot Twist และ Ending เพื่อกัน AI หลอนจบเกมมั่ว
3. **Sliding Window + Salience Episodic Memory:**
   - ส่งประวัติล่าสุดแค่ `6–8` ข้อความ + **Pinned Salience Events** (เก็บเฉพาะเทิร์นที่ `|delta| >= 20` ลง Redis/Postgres) ทำให้ตัวละครจำเหตุการณ์สำคัญข้ามรอบได้โดย Token ไม่บาน
4. **Audio Priority Queue (TTS Sequencer):**
   - ข้อความ Text เด้งขึ้น SSE ได้พร้อมกันทั้ง 3 ตัวละคร แต่ไฟล์เสียงจาก `Soniox TTS` เข้า Priority Queue เรียงตาม `|delta|` สูงสุดก่อน เพื่อให้ฟังชัดไม่พูดซ้อนทับกัน
5. **Distributed Idempotency Lock (`Redis SET NX PX`):**
   - ผูก `turn_id` + `lock:room:{id}` ป้องกันผู้เล่นกดซ้ำหรือ 3 Workers เขียนทับ Relationship Score พร้อมกัน

---

## 3. Soniox Docs Leverage (ฟีเจอร์ที่มีให้แล้ว ลดแรงเขียนเอง >50%)

อ้างอิงตรงจาก `soniox.com/docs`:

1. **Semantic Endpoint Detection (`max_endpoint_delay_ms`, `endpoint_sensitivity`):** จับจังหวะจบประโยคจากความหมายแทนการนับเวลาเงียบ ช่วยให้ภาษาไทยไม่ขาดตอนกลางคำ
2. **Thai Regional Dialects + Auto Word Segmentation:** รองรับภาษาไทย (กลาง/เหนือ/อีสาน/ใต้) ตัดคำให้อัตโนมัติและสลับไทย-อังกฤษกลางประโยคได้
3. **Custom Context Terms (`context: { terms: [...] }`):** โยนชื่อตัวละครและคำคีย์เวิร์ดของด่าน (เช่น `อากิระ`, `FinOps`, `ซึนเดเระ`) เข้าไปใน config เพื่อให้ถอดเสียงศัพท์เฉพาะแม่นทันที
4. **Interleaved Real-Time Translation:** แปลภาษาใน stream เดียวกัน (ถ้าเปิดโหมด 2 ภาษา) โดยไม่ต้องเรียกโมเดลแปลแยก
5. **Native Plugins (`livekit-plugins-soniox`, ตั้ง `model="stt-rt-v6"` เอง):** ใช้ Adapter สำเร็จรูปจัดการ WebRTC audio framing และ WebSocket lifecycle
6. **Soniox TTS v2 (`tts-rt-v2`, `$0.70/hr`):** Streaming ตั้งแต่คำแรก + **Voice Cloning** + **Emotion Control** แยก 3 เสียงตัวละครอนิเมะ (ถูกกว่าโมเดล Audio-to-Audio อย่าง Omnio `$2.40/hr` เกือบ `3x` และพูดได้หลายเสียง!)

---

## 4. Waterfall Cost-Routing Funnel (`FinOps` Unit Cost Design)

| Tier       | ตัวจัดการ                                                                   |  Latency   |      ต้นทุนโดยประมาณ       | ใช้เมื่อไหร่?                                                 |
| :--------- | :------------------------------------------------------------------------ | :--------: | :----------------------: | :-------------------------------------------------------- |
| **Tier 0** | **Deterministic Rules & Quick Card Presets** (`FSM`, dice `d20`)          | `< 10 ms`  |         **`$0`**         | ทอยเต๋า, เช็ค Twist/Ending, คำตอบมาตรฐาน                    |
| **Tier 1** | **Redis Semantic / Prompt Cache** (บน Proxmox VM)                         | `< 30 ms`  |         **`$0`**         | คำทักทาย/ประโยคซ้ำ ๆ ของห้อง (Target Cache Hit `>= 25%`)     |
| **Tier 2** | **Parallel Gemini Flash Text Engine** (`ThreadPool` 3 Cast + Mock Switch) | `~1.5–2 s` |    `~$0.0002 / turn`     | ผู้เล่นพิมพ์โต้ตอบ; เปิด `LLM_MODE=mock` ตอน Load Test 300 Users |
| **Tier 3** | **Modular Soniox Voice Pipeline** (`stt-rt-v6` + `tts-rt-v2`)             | `< 1.8 s`  | **`~$0.82 / active hr`** | โหมดไมโครโฟนสดบนเวที (แยก 3 เสียงตัวละคร)                    |

---

## 5. Two-Pipeline Analytics ("ตัวคำนวณ Progress & FinOps อยู่ตรงไหน?")

| Pipeline                          | ตำแหน่งในระบบ                                                 | วิธีคำนวณ & สิ่งที่ส่งออก                                                                                                                                                                                                                                                          |
| :-------------------------------- | :----------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hot Path** (Real-time ในตาที่เล่น) | `services/worker` -> `Redis Hash` -> `Hono SSE`              | คำนวณทันทีใน `<10 ms`:<br>• `progress_pct`: อิงจาก FSM Act (`1/2/3`) + `max(Trust) / win_threshold`<br>• `tension_index`: ผลรวม `                                                                                                                                              | delta | `เพื่อสั่ง UI เปลี่ยน Theme Border / สีหลอดอารมณ์<br>•`turn_unit_cost`: `(stt_sec*$0.12/3600) + (tts_sec*$0.70/3600) + tokens_usd` |
| **Cold Path** (Async Background)  | `Cloud Pub/Sub` -> `Cloud Function (ops-fn)` -> `PostgreSQL` | แยกออกจาก Request Path (ไม่ถ่วงเกม):<br>• `ProcessPoolExecutor` สรุป Ending Stats, Trigger Heatmap, Leaderboard Ranking<br>• รวมบิล **FinOps** (`Cost/1,000 Turns`, Cache Savings %, เทียบ Hybrid vs Full Cloud)<br>• เช็ก Latency/Budget ทะลุเกณฑ์ -> **ยิง Discord Alert Webhook** |

---

## 6. Architecture Decision Records (ADRs)

- **ADR-001 (`React Vite + Hono` แทน `Next.js`):** ลด BFF ซ้ำซ้อน, Build Docker เหลือ ~3 วิ, แชร์ Zod RPC type (`hc<AppType>`), เสถียรกับ LiveKit WebRTC Client
- **ADR-002 (`Hybrid Proxmox K3s + GCP Cloud Run`):** เซฟเครดิต GCP (`$0` ฝั่ง K3s/DB/Redis), โชว์ Hybrid + Tailscale Zero-Trust ชัดเจน
- **ADR-003 (Dual Text + Voice Convergence):** Voice จาก Soniox และ Text/Load Test วิ่งเข้า `TurnOrchestrator` ตัวเดียวกัน
- **ADR-004 (`FSM + Clamped Deltas`):** จำกัดการเปลี่ยนอารมณ์และให้ Deterministic FSM คุมตอนจบเกม (กัน AI หลอน)
- **ADR-005 (Zero-Domain Same-Origin Auth & HTTPS Ingress):** ใช้ `Better Auth` (`Google OAuth` + `Email/Password` + `Anonymous QR Guest`) เก็บใน Proxmox PG/Redis; เสิร์ฟ `apps/web/dist` + `/api/*` ใต้ Same-Origin `Cloud Run` (`https://<service>.a.run.app` หรือ Firebase Hosting `*.web.app`) โดยไม่แตะ `curaloop.app` และตัด Apple Web Sign-In ออกเพื่อลดความซับซ้อน (ยังคงทดสอบ `Load Balancer` ผ่าน GCP HTTP LB IP / K3s Ingress ได้เต็มรูปแบบ)
