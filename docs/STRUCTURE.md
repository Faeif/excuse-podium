# โครงสร้างโปรเจกต์และการเทส

## โฟลเดอร์

```text
apps/web/                 หน้าเว็บ React ตัวเดียว ใช้ทั้งจอโฮสต์และมือถือ
  src/
    app/                  ของรวมทั้งแอป: i18n, providers, router, feature flags
    ui/                   shared dumb primitives ตาม Purist (ห้าม import api/sse/store)
    lib/                  client infra: api client, sse + reconnect, clock offset, recorder, fake-room
    stage/                จอโฮสต์ 1440×900 (ที่เดียวที่ใช้ Stage transform scale)
    play/                 จอมือถือจำเลย/ลูกขุน (responsive mobile-first ห้ามใช้ Stage scale)
    hub/                  Entry, Episodes catalog, Room Setup, Settings, Privacy/Terms
    create/               (W2) AI Episode Draft, Characters, Story Board (หลัง CREATE_MODE)
    sfx/                  Web Audio 3-bus mixer (music / sfx / voice)
    content.ts            โหลดฉากจาก packages/scenarios + parse ด้วย Zod
  e2e/                    Playwright: *.spec.ts
services/
  api/                    (W1) Hono: routes/ → domain/ (pure, ห้าม import hono/redis/pg) → adapters/
    tests/integration/    เทสที่ต่อ Redis/PG จริง (compose.yaml)
  worker/                 (W1) Python 3.12: scheduler (Redis ZSET FSM), llm, scoring, voice, livekit
  ops-fn/                 (W1) Cloud Function Gen 2: game.ended → Discord + budget kill-switch
packages/                 ของที่ใช้ร่วมกัน — import ได้จาก apps/ และ services/ แต่ห้าม import กลับ
  tokens/  contracts/  scenarios/  i18n/  assets/
infra/                    terraform/, k3s/, proxmox/, cloudbuild.yaml
migrations/               SQL migrations (เรียงเลข 001_init.sql)
loadtest/                 k6 scripts (LLM_MODE=mock เสมอ)
scripts/                  เครื่องมือ repo (CI, merge, assets, tier, no-hardcode)
docs/                     PLAN, PRODUCT, ARCHITECTURE, SECURITY, ROADMAP, CREATE-PLAN, DEMO-RUNBOOK, adr/
```

หลักแบ่ง: **ตาม feature ไม่ใช่ตามชนิดไฟล์** — แยก `ui/` ไว้เฉพาะ dumb primitives ที่ใช้ร่วมกันระหว่างจอโฮสต์และมือถือ ห้ามทำ barrel file (`index.ts` re-export ทั้งโฟลเดอร์) ข้างใน `apps/web/src/`

## ชั้นของเทส

| ชั้น          | อยู่ที่ไหน                          | ตั้งชื่อ                      | ทดสอบอะไร                                                                 | รันเมื่อ                  |
| :---------- | :------------------------------ | :------------------------ | :------------------------------------------------------------------------ | :--------------------- |
| Unit        | ข้างไฟล์ที่ทดสอบ ใน `src/`          | `x.test.ts`               | ฟังก์ชัน/โมดูลเดี่ยว ไม่มี network/DB เช่น schema, การ clamp คะแนน, ตรวจคำต้องห้าม   | ทุก push (`pnpm check`) |
| Integration | `services/*/tests/integration/` | `x.test.ts` / `test_x.py` | หลายชิ้นต่อกันกับ Redis/PG จริง เช่น quota การ์ดพร้อมกัน 20 request, join ห้อง → SSE | `make ci` เมื่อมี services |
| E2E         | `apps/web/e2e/`                 | `x.spec.ts`               | user flow บนเบราว์เซอร์จริง                                                  | ตอน merge เมื่อแก้ web/packages/services |

### E2E ควรเทสอะไร / ไม่ควรเทสอะไร

ควร (flow ที่ถ้าพังแล้วเดโมล่ม):

- มือถือ join ด้วยรหัสห้อง → จอโฮสต์เห็นชื่อ
- เริ่มรอบ → ทุกจอเปลี่ยน phase ตาม server
- อัดเสียง/พิมพ์คำแก้ตัว → ได้คะแนน → ผลจบรอบ
- reconnect ภายใน 60 วิ แล้วกลับที่เดิม
- หน้าจอพอดีทุกขนาดและปุ่มกดขนาด ≥ 44×44px (`responsive.spec.ts`)

ไม่ควร (ช้า เปราะ และ unit ทำได้ดีกว่า):

- ทุกกรณีของ validation / คะแนน / คำต้องห้าม → unit
- เรียก Gemini/Soniox จริง → ใช้ `LLM_MODE=mock` `VOICE_MODE=mock`
- รอด้วย `waitForTimeout` → รอ condition (`expect(...).toHaveText` / image loaded) แทน

## ขนาดจอที่เทส (Playwright projects)

| project     | ขนาด     | ใช้กับ                                          |
| :---------- | :------- | :--------------------------------------------- |
| `host`      | 1440×900 | จอโฮสต์ทุก flow (fixed stage scale)              |
| `projector` | 1280×720 | โปรเจกเตอร์ห้อง R301 — เช็กพอดีจอ + ปุ่ม ≥ 44px     |
| `ipad`      | 768×1024 | แท็บเล็ต — responsive layout + ปุ่ม ≥ 44px        |
| `phone`     | 390×844  | จอมือถือผู้เล่นตาม `DESIGN.md` + ปุ่ม ≥ 44px      |

จอโฮสต์ (`>= 1024px` / `/room/:code`) เป็นเวทีขนาดคงที่ย่อ/ขยายทั้งก้อน ส่วนจอมือถือและแท็บเล็ต (`play/`, `hub/`) เป็น mobile-first scrollable จริง

## ภาพใน PR

- **แนะนำ** เมื่อเพิ่มหน้าจอใหม่หรือแก้ layout ใหญ่: รัน `make shots` แล้วแนบภาพจาก `apps/web/screenshots/` ลง PR (ไม่ต้องทำกับ bugfix/logic/refactor เล็กๆ)
- มี animation/เสียง: แนบคลิปสั้นหรือ GIF

## หลัก clean code ที่ใช้ในโปรเจกต์นี้

ฉบับเต็มใน `AGENTS.md` สรุป:

1. ชื่อบอกความหมาย คอมเมนต์เฉพาะ "ทำไม" ไม่ใช่ "ทำอะไร"
2. ฟังก์ชันสั้นทำอย่างเดียว ไฟล์ < 400 บรรทัด ซ้อน if ไม่เกิน 3 ชั้น (ใช้ early return)
3. ข้อมูลจากภายนอก parse ที่ขอบระบบครั้งเดียว (Zod/Pydantic) ข้างในเชื่อ type ได้
4. สี, font, text scale, radius, shadow, motion มาจาก `@ep/tokens` · layout geometry (`grid-cols-[...]`, `aspect-[9/16]`, `min-h-[100dvh]`) ใช้ได้ตามปกติ
5. ทำให้ state ผิดเกิดไม่ได้ด้วย type (union phase, `FeatureFlags`, `AssetId`, type-safe i18n)
6. ทุก POST mutation ต้อง idempotent, ทุก network call มี `AbortSignal.timeout()`, log เป็น JSON structured, error map รวมศูนย์ที่ `app.onError()` ห้าม `catch {}` เงียบๆ คืน mock data
7. เขียนเท่าที่ต้องใช้ตอนนี้ ไม่เผื่ออนาคต
