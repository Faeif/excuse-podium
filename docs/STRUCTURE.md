# โครงสร้างโปรเจกต์และการเทส

## โฟลเดอร์

```
apps/web/                 หน้าเว็บ React ตัวเดียว ใช้ทั้งจอโฮสต์และมือถือ
  src/
    app/                  ของรวมทั้งแอป: i18n, providers, router (เมื่อมี)
    stage/                จอโฮสต์ (เวทีขนาดคงที่): Stage, StagePreview, layers/ (เมื่อมี)
    play/                 จอมือถือของผู้เล่น (P2)
    sfx/                  เสียงประกอบ (synth ด้วย Web Audio)
    content.ts            โหลดฉากจาก packages/scenarios + parse ด้วย Zod
  e2e/                    Playwright: *.spec.ts
services/api/             (P2) Hono: routes/ → domain/ → adapters/ (redis, pg)
  tests/integration/      เทสที่ต่อ Redis/PG จริง (docker compose)
services/worker/          (P2) Python: scoring, LLM, TTS
packages/                 ของที่ใช้ร่วมกัน — import ได้จาก apps/ และ services/ แต่ห้าม import กลับ
  tokens/  contracts/  scenarios/  i18n/  assets/
scripts/                  เครื่องมือ repo (CI, assets, tier)
docs/                     PLAN, ARCHITECTURE, SECURITY, adr/, research/
```

หลักแบ่ง: **ตาม feature ไม่ใช่ตามชนิดไฟล์** — ทุกอย่างของจอโฮสต์อยู่ใน `stage/` (component, hook, test) ไม่แยก `components/` `hooks/` `utils/` ทั้งแอป

## ชั้นของเทส

| ชั้น          | อยู่ที่ไหน                          | ตั้งชื่อ                      | ทดสอบอะไร                                                                 | รันเมื่อ                  |
| :---------- | :------------------------------ | :------------------------ | :------------------------------------------------------------------------ | :--------------------- |
| Unit        | ข้างไฟล์ที่ทดสอบ ใน `src/`          | `x.test.ts`               | ฟังก์ชัน/โมดูลเดี่ยว ไม่มี network/DB เช่น schema, การ clamp คะแนน, ตรวจคำต้องห้าม   | ทุก push (Vitest)       |
| Integration | `services/*/tests/integration/` | `x.test.ts` / `test_x.py` | หลายชิ้นต่อกันกับ Redis/PG จริง เช่น quota การ์ดพร้อมกัน 20 request, join ห้อง → SSE | ทุก push เมื่อมี services  |
| E2E         | `apps/web/e2e/`                 | `x.spec.ts`               | user flow บนเบราว์เซอร์จริง                                                  | ตอน merge (`make e2e`) |

### E2E ควรเทสอะไร / ไม่ควรเทสอะไร

ควร (flow ที่ถ้าพังแล้วเดโมล่ม):

- มือถือ join ด้วยรหัสห้อง → จอโฮสต์เห็นชื่อ
- เริ่มรอบ → ทุกจอเปลี่ยน phase ตาม server
- อัดเสียง/พิมพ์คำแก้ตัว → ได้คะแนน → ผลจบรอบ
- reconnect ภายใน 60 วิ แล้วกลับที่เดิม
- หน้าจอพอดีทุกขนาดที่ใช้จริง (responsive.spec.ts)

ไม่ควร (ช้า เปราะ และ unit ทำได้ดีกว่า):

- ทุกกรณีของ validation / คะแนน / คำต้องห้าม → unit
- สี ขนาด ระยะ pixel → ดูด้วยภาพใน PR แทน
- เรียก Gemini/Soniox จริง → ใช้ `LLM_MODE=mock` `VOICE_MODE=mock`
- รอด้วย `waitForTimeout` → รอ condition (`expect(...).toHaveText`) แทน

## ขนาดจอที่เทส (Playwright projects)

| project     | ขนาด     | ใช้กับ                            |
| :---------- | :------- | :------------------------------ |
| `host`      | 1440×900 | จอโฮสต์ทุก flow                   |
| `projector` | 1280×720 | โปรเจกเตอร์ห้อง R301 — เช็คว่าพอดีจอ |
| `phone`     | Pixel 7  | จอมือถือผู้เล่น + เช็คว่าพอดีจอ         |

จอโฮสต์เป็นเวทีขนาดคงที่ย่อ/ขยายทั้งก้อน (ไม่ reflow) ส่วนจอมือถือ (`play/`) ออกแบบ mobile-first จริง

## ภาพใน PR

- **บังคับ** ถ้า PR แก้สิ่งที่เห็นบนจอ (`apps/web/src/**`): `make shots` แล้วลากไฟล์จาก `apps/web/screenshots/` ใส่ PR (host + phone อย่างน้อยจอที่แก้)
- มี animation/เสียง: แนบคลิปสั้นหรือ GIF (QuickTime อัดจอได้)
- PR ที่ไม่มีอะไรบนจอเปลี่ยน: ไม่ต้อง

## หลัก clean code ที่ใช้ในโปรเจกต์นี้

ฉบับเต็มใน `AGENTS.md` (Coding principles + Zero-hardcode) สรุป:

1. ชื่อบอกความหมาย ไม่ต้องมีคอมเมนต์อธิบายว่าทำอะไร — คอมเมนต์เฉพาะ "ทำไม"
2. ฟังก์ชันสั้นทำอย่างเดียว ไฟล์ < 400 บรรทัด ซ้อน if ไม่เกิน 3 ชั้น (ใช้ early return)
3. ข้อมูลจากภายนอก parse ที่ขอบระบบครั้งเดียว ข้างในเชื่อ type ได้
4. ไม่มี magic number/สี/ข้อความในโค้ด — อยู่ใน tokens / scenarios / i18n · Tailwind ห้าม `[3px]` แบบพิมพ์เลขเอง ใช้ utility หรือเพิ่ม token (ADR-009) · ใช้ซ้ำด้วย component ไม่ใช่ copy class
5. ทำให้ state ผิดเกิดไม่ได้ด้วย type (เช่น phase เป็น union ไม่ใช่ boolean หลายตัว)
6. เขียนเท่าที่ต้องใช้ตอนนี้ ไม่เผื่ออนาคต
