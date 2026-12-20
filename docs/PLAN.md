---

project: SDA-Multiverse-AI-Roleplay
doc_type: repo-bootstrap-plan
status: approved-decisions (§0 ตัดสินแล้ว 2026-12-20) · รอเริ่ม P0
date: 2026-12-20
tags:

- 240-229-sda
- monorepo
- zero-hardcode
- i18n
- asset-pipeline

---

# Repo Bootstrap Plan — Excuse Podium V3

> แหล่งความจริง: เกณฑ์ `00 §3` · Governance `01` · Architecture `02` · Tokens `03` · Product `04 §7–§8.8` · PDF จาก PO 2 ไฟล์ · Purist file `nSgh3a2g9BXGY7rS` · asset ทั้งหมดใน Purist
> Voice ล็อกแล้ว: **Core = MediaRecorder (คลิป replay) + Soniox `stt-rt-v6` สตรีมจากเบราว์เซอร์ (fallback `stt-async-v6`)** · **Live = LiveKit ตัวเดียว** (ไม่มี Pipecat)
> เหลือเวลา 16 วัน (21 ธ.ค. → 5 ม.ค.), ทีม 3 คน

---

## 0. ข้อขัดแย้ง → ตัดสินแล้ว (2026-12-20: รับข้อเสนอทั้ง 4 ข้อ ปรับข้อ 3–4)

|  #  | ขัดกันตรงไหน                                                                                                                                                                                                   | ข้อเสนอ                                                                                                                                                                                                                                                                              |
| :-: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  1  | **Scope โหมดเล่น:** `04 §8.8` = ปาร์ตี้ห้องเดียว (Host projector + จำเลย 3 + ลูกขุน) แต่ Purist V2 ล่าสุดเพิ่ม เล่นคนเดียว / คนละที่ / ห้องเดียวกัน + สร้างตอนด้วย AI + ตอนของฉัน และแถวมือถือ §8.8 ถูกติดป้าย "รุ่นเก่า รอตัดสิน"            | **Engine เดียว, mode เป็น config (อัปเดต 20 ธ.ค. → ดู `ROADMAP.md` §0).** ทำทั้งหมดตาม design โดยเรียง W1 (ปาร์ตี้ห้องเดียว R301) → W2 (LiveKit live, solo, online, AI Create Episode) → W3 (hub, settings, light theme) คุมความเสี่ยงด้วย feature flags (`PLAY_MODES`, `LIVE_MODE`, `CREATE_MODE`) |
|  2  | **Design tokens:** `03` = palette felta (mint, Nunito, light/dark) แต่ Purist ที่ออกแบบจริง = Sitcom Stage (ink `#14110F`, marquee `#FFD23F`, Kanit + IBM Plex Sans Thai, ไม่มี light)                             | **Purist เป็นแหล่งความจริง.** เขียน `03` ใหม่ ดึง token จาก Purist · โครงสร้าง theme ยังรองรับ light/dark/system แต่ v1 ส่งแค่ `stage` (dark) — light ทำเมื่อมีจอจริงที่ต้องใช้                                                                                                                         |
|  3  | **Assets ไม่ตรง 5 ฉาก PO:** manifest มี courtroom / dorm / romcom / startup-shark แต่ PO ใช้ classroom R301 / dorm night / rooftop mookata / office / fantasy throne → ขาด office + fantasy ทั้ง backdrop และ cast | **ตัดสิน: export รูปทั้งหมดที่สร้างใน Purist** (ไฟล์ nSgh3a2g9BXGY7rS + asset ที่ gen ไว้) เป็นแหล่งเดียว · ฉากที่ยังไม่มีรูป = สถานะ "ยังไม่มีรูป" (zero-mock)                                                                                                                                              |
|  4  | **ชื่อ asset `cast0-gojo-logic`** ใช้ชื่อตัวละครที่มีลิขสิทธิ์                                                                                                                                                            | **ตัดสิน: เปลี่ยนชื่อ id ตอน import อย่างเดียว** (`classroom.ajarn-pae`) ไม่ตรวจหน้าตา                                                                                                                                                                                                        |

### แก้เอกสารที่ค้าง (ทำแล้วใน P0, 2026-12-20)

- `01` บรรทัด 100: `feat/worker-pipecat-soniox` → `feat/worker-soniox-voice`, `Pipecat + LiveKit + Soniox` → `Soniox (async) + LiveKit Agents (live)`
- `02` บรรทัด 8 (tag), 28 (`Pipecat Worker` → `LiveKit Agent (services/worker live entrypoint)`), 76 (ลบ `pipecat-ai`)
- `03` เขียนใหม่ตาม Purist (ข้อ 2) · `05 §2` ทำเครื่องหมาย superseded โดย `05 §7` + Purist

---

## 1. Tech Stack (ล็อก)

| ชั้น         | เลือก                                                                                                                                                                                                                                            | เหตุผล / แมปเกณฑ์                                                    |
| :--------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------- |
| Monorepo   | `pnpm` workspaces + `uv` (Python)                                                                                                                                                                                                               | ไม่ใช้ Turborepo/Nx — 7 packages ไม่คุ้ม                                |
| Web        | React 19 + Vite + TanStack Router + TanStack Query                                                                                                                                                                                              | SPA เดียว เสิร์ฟทั้งจอโฮสต์และมือถือ (ADR-001)                             |
| Styling    | Tailwind v4 + theme ที่ generate จาก `@ep/tokens` (ล้าง palette เดิมทิ้ง) — ADR-009                                                                                                                                                                   | token เป็นแหล่งเดียว, lint `no-hardcode` บล็อกสีและค่า `[3px]` แบบพิมพ์เอง |
| i18n       | `i18next` + `react-i18next` + ICU                                                                                                                                                                                                               | ดู §4                                                               |
| API        | Hono (Node 24 LTS) + `@hono/zod-validator` + SSE + `hc<AppType>`                                                                                                                                                                                | Cloud Run (Cat I, III)                                             |
| Auth       | Better Auth (Google + guest) **เฉพาะโฮสต์**, เก็บใน PG · ผู้เล่นไม่มี account: รหัสห้อง 4 หลัก → API ออก player token (HMAC, ผูก room+seat, เก็บ localStorage ใช้ reconnect 60 วิ)                                                                            | `04 §8.7` · กัน 30 มือถือสร้าง user row ทิ้ง                             |
| State      | Redis 7 (lock `SET NX PX`, room hash, pub/sub notify) + PostgreSQL 17                                                                                                                                                                           | Cat V concurrency, Other I                                         |
| Worker     | Python 3.12 + Pydantic v2 + `google-genai` (Gemini Flash) + ThreadPool/ProcessPool                                                                                                                                                              | Cat V multithreading/parallel                                      |
| Voice core | มือถือ: MediaRecorder เก็บคลิปไว้ replay (→ GCS Signed URL) **และ** สตรีมเข้า Soniox `stt-rt-v6` ตรงจากเบราว์เซอร์ด้วย temporary key (`@soniox` Web SDK) → ถอดเสียงเสร็จตอนหยุดอัด ไม่ต้องรอ · fallback = worker ส่ง `stt-async-v6` · TTS `tts-rt-v2` (มีภาษาไทย) | ทางหลักเดโม — ดู §9                                                  |
| Voice live | LiveKit server (self-host บน Proxmox) + LiveKit Agents (Python) + `livekit-plugins-soniox` — **ต้องตั้ง `model="stt-rt-v6"` เอง** (ค่า default ของ plugin คือ v5 ที่จะถูกถอด 1 ก.พ. 2027)                                                               | ใช้กับโหมดคนละที่ / Live Talk · Should                                 |
| Events     | Cloud Pub/Sub (turn fan-out, game.ended, budget)                                                                                                                                                                                                | Cat III                                                            |
| Ops fn     | Cloud Function Gen2 (Python) — สรุปเกม + Discord + kill-switch                                                                                                                                                                                   | Cat I, IV, V FinOps                                                |
| Infra      | Terraform (GCP) · K3s บน Proxmox VM · Tailscale · Docker multi-stage · `cloudbuild.yaml` · Makefile                                                                                                                                             | Cat I–IV, Other II                                                 |
| Test       | Vitest · Playwright (2 browser contexts = host + phone) · pytest · k6 (mock เท่านั้น)                                                                                                                                                              | Other III                                                          |
| Lint       | Biome · Ruff · `terraform fmt` · gitleaks · trivy                                                                                                                                                                                               |                                                                    |

---

## 2. โครง Repo

```text
excuse-podium/
├── AGENTS.md  CLAUDE.md(@AGENTS.md)  DESIGN.md  README.md  Makefile
├── .githooks/ pre-commit, pre-push          .github/workflows/ ci.yml
├── apps/web/                    # React SPA
│   └── src/
│       ├── app/                 # router, providers (query, i18n, theme)
│       ├── features/            # แยกตามโดเมน ไม่แยกตามชนิดไฟล์
│       │   ├── entry/  episodes/  create/  room-setup/  lobby/
│       │   ├── showtime/        # H4–H7: eyecatch, sabotage, prep, twist, challenge, stage
│       │   ├── results/  phone-jury/  phone-defendant/  solo/  settings/
│       │   └── host-panel/      # kill-switch S/M/F/R/K, ซ่อนจากจอคนดู
│       ├── ui/                  # Button, Card, Pill, Sticker, CastRig, TabBar, Meter…
│       └── lib/                 # sse client, recorder, asset(), api client
├── services/
│   ├── api/                     # Hono: rooms, cards, votes, auth, signed-url, SSE fan-out
│   ├── worker/                  # Python: arena_worker/{orchestrator,fsm,scoring,llm,voice,live}
│   └── ops-fn/                  # Cloud Function: game_ended, budget_guard
├── packages/
│   ├── contracts/               # Zod = แหล่งเดียว → JSON Schema → Pydantic (generated)
│   ├── tokens/                  # tokens.json (DTCG) → tokens.css + index.ts
│   ├── i18n/                    # messages/{th,en}/<namespace>.json + typed keys
│   ├── scenarios/               # stages/<stage-id>/{stage.yaml, situations.<locale>.yaml, cards.<locale>.yaml, prompts.<locale>.yaml}
│   └── assets/                  # manifest.json + public/files/ (webp ที่ optimize แล้ว, Vite เสิร์ฟตรง)
├── migrations/                  # 001_init.sql …
├── infra/ terraform/  k3s/  proxmox/  cloudbuild.yaml
├── loadtest/ k6/
├── scripts/ check-no-hardcode.mjs  i18n-check.mjs  contracts-sync.mjs  assets-sync.mjs
└── docs/
    ├── PRODUCT.md  ARCHITECTURE.md  adr/
    └── research/                # ดู §6
```

กฎพึ่งพา (lint บังคับ): `apps/web` → `packages/*` เท่านั้น · `services/api` → `contracts, scenarios, i18n(error codes)` · ไม่มี package ไหน import `apps/` หรือ `services/`

---

## 3. สถาปัตยกรรมไม่ Hardcode (อะไรอยู่ที่ไหน)

| ของ                                                                     | อยู่ที่                                                      | ห้าม                                                              | ตัวบังคับ                                                 |
| :---------------------------------------------------------------------- | :------------------------------------------------------- | :--------------------------------------------------------------- | :----------------------------------------------------- |
| สี ระยะ มุมโค้ง ฟอนต์ เงา motion                                            | `packages/tokens` → Tailwind theme                       | `#hex`, `rgb(`, ค่าตัวเลขในวงเล็บ เช่น `w-[460px]` ใน `apps/web/src` | `check-no-hardcode.mjs`                                |
| ข้อความ UI ทุกชิ้น                                                          | `packages/i18n`                                          | string ไทย/อังกฤษใน JSX                                           | Biome rule ห้าม JSX text literal + `i18n:check`         |
| Error จาก API                                                           | ส่ง `code` (เช่น `ROOM_FULL`)                              | ส่งข้อความ                                                         | contract `ErrorCode` enum                              |
| ฉาก สถานการณ์ การ์ด cast prompt                                           | `packages/scenarios` (YAML ผ่าน schema)                   | prompt ใน `.py/.ts`                                              | `scenarios:check`                                      |
| กติกาเกม (เวลา 15 วิ, +3/−3/+5, quota 2 ใบ, runoff < 3, AI 85% / คนดู 15%) | `packages/scenarios/rules.yaml` → `GameRules` contract   | magic number ในโค้ด                                               | worker/api อ่านจาก rules + override ต่อห้องจาก Room Setup |
| รูป สติกเกอร์ ไอคอน                                                        | `packages/assets/manifest.json` → `asset('sticker.mic')` | path รูปตรงๆ                                                      | type ของ id สร้างจาก manifest — id ผิด = compile error   |
| Env / URL / key                                                         | Zod (api) + Pydantic Settings (worker) ตอน boot          | `VITE_*` ที่เป็นความลับ                                              | fail-fast + gitleaks                                   |
| Feature flags                                                           | `LLM_MODE`, `VOICE_MODE`, `LIVE_MODE`, `PLAY_MODES`      | if แบบกระจาย                                                     | env contract                                           |

**Contract หลัก (`packages/contracts`)**: `ScenarioStage`, `Situation`, `Card`, `CastMember`, `GameRules`, `Room`, `RoomPhase` (state machine: `LOBBY → EYECATCH → SABOTAGE → PREP → TWIST? → CHALLENGE → SHOWTIME[i] → RUNOFF? → RESULTS → CLOSED`), `Player` (role: `host | defendant | jury | bot`), `TurnRequest`, `TurnResponse`, `SSEEvent` (discriminated union), `ErrorCode`, `AssetId`.

---

## 4. i18n ที่ขยายง่าย

- **Locale ต้นทาง = `th`**, `en` ตามมา · type ของ key สร้างจาก `th` → key หาย/พิมพ์ผิด = compile error
- **Namespace ตาม feature** (`common`, `lobby`, `showtime`, `phone`, `create`, `settings`, `errors`) → โหลดเฉพาะ namespace ของหน้า, ทีมแก้คนละไฟล์ไม่ชนกัน
- **ICU MessageFormat** สำหรับตัวแปร/พหูพจน์ (`{count, plural, …}`) — ไทยไม่มีพหูพจน์แต่ en มี
- **แยก UI copy ออกจาก content:** ข้อความปุ่มอยู่ `packages/i18n`, เนื้อเรื่อง/การ์ด/prompt อยู่ `packages/scenarios/*.{locale}.yaml` — เพิ่มภาษาใหม่ = เพิ่มไฟล์ ไม่แตะโค้ด
- **AI ตอบตามภาษาห้อง:** `Room.locale` ส่งเข้า worker → เลือก `prompts.<locale>.yaml` + Soniox language hint
- **ตัวเลข/เวลา:** `Intl.NumberFormat` / `Intl.DateTimeFormat` ผ่าน helper เดียว + `tabular-nums`
- **`i18n:check`** (pre-commit + CI): key parity th↔en, ไม่มี key ค้างที่ไม่ใช้, ไม่มี JSX text literal
- ภาษาเพิ่ม (ja, zh) = เพิ่มโฟลเดอร์ + `SUPPORTED_LOCALES` หนึ่งบรรทัด

---

## 5. Asset Pipeline ("ดึงมาใช้ได้เลย")

**แหล่งเดียว = Purist:** export ทุกรูปที่สร้างในไฟล์ (สติกเกอร์ 45, ฉาก, ตัวละคร, 53 รูปใน `assets_manifest.json` ที่เป็น hash ของ Purist อยู่แล้ว) · **ไม่ใช้ `talku_layers/`** — เลเยอร์ rig (ปากปิด/ครึ่ง/เปิด, ตากะพริบ) ที่ Purist ยังไม่มี ให้ **generate ใหม่ใน Purist** จากตัวละครแต่ละตัว (P1, quote เครดิตก่อนกด) · ตาราง rename `old-name → semantic id` อยู่ใน `scripts/asset-renames.json`

**`scripts/assets-sync.mjs`** (รันซ้ำได้):

1. list asset ทั้งไฟล์ Purist → ดาวน์โหลดตาม hash → `docs/research/assets-raw/` (ไม่ commit ไฟล์ดิบ: `.gitignore`)
2. `sharp` → webp (สติกเกอร์ 128/256, cast 512/1024, backdrop 1280/1920), ตัด alpha ขอบ, ≤ 2 MB/ไฟล์ (hook บังคับ)
3. เขียน `packages/assets/public/files/<kind>/<id>@<w>.webp` + `manifest.json`

**รูปแบบ manifest (semantic id, ไม่ผูกชื่อไฟล์):**

```json
{
  "sticker.mic": {
    "kind": "sticker",
    "src": { "128": "...", "256": "..." },
    "altKey": "assets:sticker.mic"
  },
  "backdrop.classroom-r301": {
    "kind": "backdrop",
    "src": { "1280": "...", "1920": "..." },
    "altKey": "assets:backdrop.classroom"
  },
  "cast.classroom.ajarn-pae": {
    "kind": "rig",
    "layers": {
      "base": "...",
      "expressions": { "neutral": "...", "blink": "..." },
      "mouths": { "closed": "...", "half": "...", "open": "..." }
    },
    "poses": { "roast_laugh": "...", "shocked_rage": "...", "facepalm_done": "..." }
  }
}
```

- `<CastRig id="cast.classroom.ajarn-pae" pose="speaking" />` — mouth flap ตาม amplitude ของ TTS (Web Audio analyser), blink สุ่ม 3–5 วิ
- Scenario YAML อ้าง cast/backdrop ด้วย id เดียวกัน → `scenarios:check` เช็กว่า id มีใน manifest
- Lucide ใช้เฉพาะ control (chevron, back) ตาม `04 §8.5` · สติกเกอร์สำหรับอารมณ์/รางวัล/การ์ด
- Ending Card 540×960 = render จาก component (ไม่ใช่รูปตายตัว)

---

## 6. `docs/research/` (เก็บ design ไว้ใน repo)

```text
docs/research/
├── design/screens/<flow>/<NN>-<frame>.png   # export จาก Purist ทุกเฟรม V2 เรียงตาม flow §1–§9 (1x)
├── design/flows.md                          # ลำดับจอ + ลิงก์ Purist + route ที่ตรงกัน (ตารางเดียว)
├── design/components.md                     # Tab Bar, Phone Header, Card, CTA, Pill → ชื่อ component ใน ui/
├── po/                                      # PDF 2 ไฟล์จาก PO + สรุป md
├── references.md                            # Mobbin: ลิงก์ + เหตุผล (ไม่ commit ภาพ Mobbin — ลิขสิทธิ์)
└── assets-raw/                              # gitignored
```
Route map ทำตาม Purist ทีละจอ: `/` Home · `/episodes` · `/episodes/:id` · `/create` · `/room/:code/setup` · `/room/:code` (host projector, phase-driven) · `/j/:code` (มือถือ, phase-driven: บทบาท jury/defendant เลือกจอเอง) · `/settings/*` — มือถือไม่มี route ต่อ phase, หน้าเปลี่ยนตาม SSE (`PDF: ซิงก์ 100% ผ่าน SSE`)

---

## 7. ลำดับงาน (หน่วยที่พิสูจน์ได้ทีละขั้น)

|    เฟส    | วันที่                                      | งาน                                                                                                                                                                     | หลักฐานว่าเสร็จ                                                              |
| :-------: | :--------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
|  **P0**   | 21 ธ.ค.                                  | repo + workspaces + Biome/Ruff + hooks + CI + AGENTS.md + แก้เอกสาร §0                                                                                                   | `pnpm check` เขียวบน CI กับ repo ว่าง                                        |
|  **P1**   | 22–23 ธ.ค.                               | `contracts` (+ codegen Pydantic) · `tokens` (จาก Purist) · `i18n` · `scenarios` (PDF → YAML 5 ฉาก 33 สถานการณ์ + การ์ด) · `assets-sync`                                   | unit test schema ผ่าน, `scenarios:check` ผ่าน, manifest type ใช้ได้           |
|  **P2**   | 24–26 ธ.ค.                               | **Tracer bullet:** Lobby (host) + Join (phone) → Hono → Redis lock → worker mock 3 cast → SSE กลับทั้ง 2 จอ                                                                | Playwright 2 context: phone join → host เห็นชื่อ → เริ่มรอบ → phone เปลี่ยนจอเอง |
|  **P3**   | 26–29 ธ.ค.                               | Gemini fan-out + FSM + scoring จาก rules.yaml · Recorder → GCS → Soniox STT · TTS ตัวหลัก                                                                                 | `LLM_MODE=gemini` 1 รอบจริงผ่าน, `mock` ใน CI                               |
|  **P4**   | 27–31 ธ.ค.                               | จอทั้งหมดตาม flow §8.8 (H1–H10, J1–J5, D1–D5) + Host Panel + fallback                                                                                                     | Playwright เดินครบรอบ 3 จำเลย + 2 ลูกขุน + บอท                               |
|  **P5**   | 26 ธ.ค.–1 ม.ค. (คนที่ 3 ขนาน)              | Terraform: Cloud Run, Pub/Sub, GCS lifecycle, Function, budget + kill-switch, LB, Monitoring · Proxmox VM + K3s (worker + HPA, Redis, PG) · Tailscale · vzdump/snapshot | `terraform plan` สะอาด, `/readyz` ผ่านจาก Cloud Run ข้าม Tailscale ถึง Redis |
|  **P6**   | 2–3 ม.ค.                                 | k6 200 VU (mock) · ซ้อมเดโม 10 นาที · **freeze 3 ม.ค.**                                                                                                                   | รายงาน k6 + วิดีโอซ้อม                                                       |
| **W2–W3** | 27 ธ.ค.–3 ม.ค. (ดู `ROADMAP.md` §4.5–4.7) | LiveKit live mode · โหมดคนเดียว/คนละที่ · AI สร้างตอน + Story Board · มือถือ hub · light theme (หลัง feature flags)                                                            | e2e แต่ละโหมดเขียวก่อนเปิด flag เดโม                                          |

เจ้าของงานตาม `01 §4` เดิม (คนที่ 1 web+tokens+i18n+assets · คนที่ 2 contracts+api+worker+scenarios · คนที่ 3 infra+ops-fn+loadtest) — P1 `contracts` ต้องเสร็จก่อนคนอื่นเริ่ม P2

---

## 8. ความเสี่ยง (เรียงจากหนักสุด)

1. **Infra กินเวลา:** Proxmox บน GCE ต้องเปิด nested virtualization + K3s + Tailscale + Terraform ใน 6 วัน ของคนเดียว → ตัดสินวันที่ 27 ธ.ค.: ถ้า K3s ยังไม่ขึ้น ใช้ Docker Compose บน VM เดิม (เสีย `k8s`/`autoscaling` บางส่วน แต่เดโมรอด)
2. **ช่วงปีใหม่ 31 ธ.ค.–1 ม.ค.** ทีมหายได้ → P4 ต้องเหลือแค่ polish หลัง 30 ธ.ค.
3. **Scope ข้อ 0.1** ถ้าไม่ตัด จะทำ 3 โหมด + AI Create ไม่ทันแน่
4. **Wi-Fi R301 / Autoplay / ไมค์ถูกบล็อก** → มี fallback พิมพ์ + ปุ่ม Unlock Audio แล้วใน spec; ต้องซ้อมบนเครือข่ายจริง
5. **ลิขสิทธิ์ภาพ cast** (ข้อ 0.4)

---

## 9. รูปแบบ Client / Server (ตาม design)

**Thick UI + Authoritative Server** — ไม่ใช่ thick client เต็มตัว

| ฝั่ง                             | ทำอะไร                                                                                                                                                                                              |
| :----------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client (หนักด้านแสดงผล)          | render จอตาม `RoomPhase` ที่ได้จาก SSE, animation, CastRig ขยับปาก, เสียง/SFX, อัดเสียง + สตรีม Soniox, นับถอยหลังจาก `phaseEndsAt` ที่ server ส่งมา (ไม่ใช่ timer ของตัวเอง), optimistic UI ตอนโยนการ์ด/กด reaction |
| Server (บางแต่เป็นเจ้าของความจริง) | state machine ของห้อง, Redis lock (quota การ์ด, กดซ้ำ), คะแนน, เรียก Gemini (key อยู่ server เท่านั้น), ออก temporary key ของ Soniox/LiveKit, PG filter, เก็บผล, Pub/Sub, FinOps                              |

เหตุผล: หลายเครื่องต้องเห็นสถานะเดียวกัน (มือถือ 30 เครื่อง + projector) ถ้า logic อยู่ client จะ desync และโกงคะแนนได้ · และเกณฑ์อาจารย์ (Cat I–VI) ให้คะแนนฝั่ง cloud/server ทั้งหมด

**ข้อควรระวังฝั่ง cloud ที่เจอตอนวางแผน**

- SSE บน Cloud Run หลาย instance → ทุก instance subscribe Redis pub/sub แล้ว push ต่อ (ไม่ต้อง session affinity) · ตั้ง concurrency ≥ 250 ต่อ instance
- Worker บน Proxmox ใช้ **Pub/Sub pull** (ออกเน็ตขาเดียว) → ไม่ต้องเปิด port เข้า Proxmox
- Cloud Run → Redis/PG บน Proxmox ต้องผ่าน Tailscale แบบ userspace ใน container → ทำเป็นหน่วยแรกของ P5 เพราะเสี่ยงสุด; ถ้าล้ม = auth ล้มด้วย (Better Auth อยู่ PG)
- Soniox temporary key ตั้ง `expires_in_seconds` สั้น (60) + `client_reference_id = room:seat` เพื่อดู cost ต่อห้อง (FinOps)

## 10. ภาษาเขียนโค้ด

- **TypeScript:** web, api, contracts, tokens, i18n, scripts, k6
- **Python 3.12:** worker (fan-out Gemini, FSM, scoring, LiveKit agent) + ops-fn — เหตุผล: `livekit-plugins-soniox` ที่ docs Soniox อ้างเป็น Python, และ ThreadPool/ProcessPool โชว์ multithreading/parallel ตามเกณฑ์ Cat V ได้ตรงๆ
- **HCL / YAML / SQL / Makefile:** infra (Cat II)
- ไม่เพิ่ม Go/Rust — ภาษาที่ 3 ไม่คุ้มใน 16 วัน

## 11. Motion / Animation Architecture (ให้รู้สึกเหมือนเกม)

**หลัก: ฉากเป็น "เวที" ขนาดคงที่ + layer ซ้อนกัน + ผู้กำกับ (director) แปลง event เป็นคิวแอนิเมชัน**

1. **Stage viewport คงที่** — จอโฮสต์วาดบนเวที 1440×900 (มือถือ 390×844) แล้ว `transform: scale()` ให้พอดีจอจริง → ทุกตำแหน่ง/ระยะเคลื่อนที่เป็นพิกัดเดียวกันทุกเครื่อง เหมือน game canvas
2. **Layer stack (z-order ตายตัว, แต่ละ layer = component ของตัวเอง)**
   `backdrop` (parallax เบาๆ) → `cast` (CastRig 3 ตัว) → `fx-back` (spotlight, sunburst) → `bubbles/captions` → `hud` (บน/ล่าง, มิเตอร์) → `fx-front` (การ์ดบิน, reaction ลอย, confetti, stamp "ตกลง!") → `overlay` (eyecatch, twist, ending card) → `host-panel` (ไม่ขึ้นจอคนดู)
3. **Director (state → cue)** — SSE event (`phase.changed`, `card.thrown`, `score.revealed`, `reaction.burst`) เข้า `director` ที่แปลงเป็น cue ลงคิว:
   - คิวแบบ serial สำหรับช็อตใหญ่ (eyecatch → twist → showtime) ไม่ให้ซ้อนกัน
   - คิวแบบ parallel ที่จำกัดจำนวน (reaction ลอยพร้อมกันได้ ≤ N ตัว เกินทิ้ง) กันเฟรมตกตอนคน 30 คนกดพร้อมกัน
   - SFX ผูกกับ cue เดียวกัน (เสียงกับภาพตรงกันเสมอ)
4. **Phase transition** — แต่ละ `RoomPhase` มี `enter/exit` choreography (`AnimatePresence`), เปลี่ยน phase = exit ของเก่าจบก่อน enter ของใหม่
5. **เวลาอิง server** — server ส่ง `phaseEndsAt`; client คำนวณ clock offset ตอนต่อ SSE → countdown/drumroll บน projector กับมือถือตรงกัน
6. **CastRig** — ภาพซ้อน base + ตา + ปาก: ปากขยับตามความดังเสียง TTS (Web Audio analyser ใน rAF), กะพริบตาสุ่ม 3–5 วิ, เปลี่ยน pose แบบ squash/stretch สั้นๆ
7. **ค่าความเร็ว/สปริงมาจาก tokens** — `duration-fast/normal`, `ease-pop`, spring presets (`bouncy`, `crisp`) อยู่ใน `@ep/tokens` ห้ามใส่ตัวเลขในคอมโพเนนต์
8. **Performance + a11y** — ขยับเฉพาะ `transform/opacity`, particle ใช้ DOM pool หรือ canvas layer เดียว, `prefers-reduced-motion` → ตัด shake/particle เหลือ fade

**Library:** `motion` (motion.dev, React) ตัวเดียว — ใช้ทั้ง presence, layout, spring และ sequence (`animate([...])`) · ไม่ใช้ GSAP ซ้อน (2 lib ทำงานเดียวกัน) · confetti ใช้ canvas เล็กๆ เขียนเองหรือ `canvas-confetti` (~6 KB)

โครงไฟล์: `apps/web/src/stage/{Stage.tsx, layers/*, director/{cues.ts, queue.ts}, rig/CastRig.tsx, sfx/}`
