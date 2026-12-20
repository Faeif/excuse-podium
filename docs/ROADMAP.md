# แผนงานจนเดโม — Excuse Podium V3

> วันนี้ 20 ธ.ค. · **freeze 3 ม.ค.** · **เดโม 5 ม.ค. ห้อง R301** · ทีม 3 คน
> เอกสารนี้คือ "ทำอะไร เรียงยังไง เสร็จแล้วพิสูจน์ยังไง" ส่วน "ทำไม / ออกแบบยังไง" อยู่ใน `PLAN.md`, `PRODUCT.md`, `ARCHITECTURE.md`, `AUDIO.md`, `adr/`
> ช่อง **เจ้าของ** เว้นว่างไว้ให้หัวหน้าทีมแบ่ง

## 0. ความจริงก่อนแบ่งงาน

design ใน Purist มี **~90 จอ** (โฮสต์, มือถือ, Create Episode 17 จอ, Solo, Online, Settings 8 จอ) ส่วนเวลามี **~13 วันทำงาน × 3 คน** และช่วงปีใหม่คนหายได้ **ทำทั้งหมดไม่ทัน** ถ้าพยายามทำทุกอย่างพร้อมกัน จะได้หลายอย่างที่ครึ่งๆ กลางๆ และเดโมล่ม

จึงแบ่งเป็น 3 ระดับ ทุกอย่างที่ออกแบบไว้อยู่ในตารางครบ ไม่มีอะไรหาย แค่เรียงลำดับ:

| ระดับ       | ความหมาย                                          | กติกา                        |
| :--------- | :------------------------------------------------ | :-------------------------- |
| **Must**   | ไม่มีอันนี้ = เล่นไม่ได้ หรือเสียคะแนนเกณฑ์อาจารย์ (Cat I–VI) | เสร็จก่อน 31 ธ.ค.             |
| **Should** | เกมดีขึ้นชัด ทำต่อเมื่อ Must ของตัวเองเสร็จ                | เสร็จก่อน freeze 3 ม.ค. หรือตัด |
| **Could**  | ออกแบบไว้แล้วแต่ไม่จำเป็นต่อเดโม                        | ห้ามเริ่มก่อน Must ทั้งทีมเสร็จ     |

**นิยาม "เล่นได้" (Definition of Done ของโปรเจกต์):** ในห้อง R301 โฮสต์เปิดห้อง → คนดูสแกน QR เข้ามา 20+ คน → จำเลย 3 คนอัดเสียงแก้ตัว → ตัวละคร AI 3 ตัวตอบและให้คะแนน → โหวต → ประกาศผล ครบ 1 รอบใน ~3 นาที บน cloud จริง โดยไม่ต้องแก้อะไรกลางทาง

## 1. ทำแล้ว (P0–P1)

- repo, pnpm workspaces, Biome, TypeScript, local CI ~3 วิ + pre-push hook, `make merge`, review tiers
- `packages/`: tokens (จาก Purist), contracts (Zod), scenarios 5 ฉาก + rules, i18n th/en, assets (webp + manifest)
- รูป: ฉาก 5, ตัวละคร 15, สติกเกอร์
- `apps/web`: เวทีโฮสต์ 1440×900, ดูฉากได้ครบ 5, SFX synth, Playwright 3 ขนาดจอ (PR #3)
- เอกสาร: PLAN, PRODUCT, ARCHITECTURE, SECURITY, STRUCTURE, AUDIO, ADR 001–008

## 2. แบ่งงานยังไงไม่ให้รอกัน

ทุกคนเป็น full stack และ AI เขียนโค้ดเร็ว คอขวดจึงไม่ใช่ "เขียนไม่ทัน" แต่คือ **รอกัน** 3 แบบ: รอ API ของอีกคน · รอ review · แก้ไฟล์เดียวกันจน conflict กติกาข้างล่างตัดทั้ง 3 แบบ

### 2.1 สัญญาก่อน แล้วแยกย้าย (วันที่ 21 ทำด้วยกัน 2–3 ชม.)

นั่งเขียน **B1 ด้วยกันทั้งทีม**: Zod ของ `RoomPhase`, `SSEEvent` ทุกตัว, route ทุกเส้น (request/response), `ErrorCode` merge ภายในวันนั้น หลังจากนี้ทุกคนเขียนโค้ดเทียบกับ contract ไม่ต้องรอโค้ดของใคร

### 2.2 ทุกรอยต่อมีของปลอมตั้งแต่วันแรก

| ถ้ารอสิ่งนี้            | ใช้ของปลอมนี้แทน                                                                                        |
| :----------------- | :--------------------------------------------------------------------------------------------------- |
| API / SSE ยังไม่เสร็จ | dev-only fake room ในเว็บ: เล่น `SSEEvent` จาก fixture ตาม contract (`?fake=1`) ทำจอได้ครบโดยไม่มี server |
| worker / Gemini    | `LLM_MODE=mock` คืนคำตอบ 3 ตัวละครตาม schema                                                           |
| Soniox             | `VOICE_MODE=mock` คืน transcript ตายตัว + คลิปตัวอย่าง                                                    |
| Cloud ยังไม่ขึ้น       | docker compose บนเครื่อง (env สลับได้)                                                                   |

ของปลอมต้องผ่าน schema เดียวกับของจริง (parse ด้วย Zod/Pydantic) ไม่งั้นจะเจอ bug ตอนต่อจริง

### 2.3 แบ่งตามฟีเจอร์ (vertical slice) ไม่ใช่ตามชั้น

แบ่ง "คนทำเว็บ / คนทำ API" ทำให้คนหนึ่งรออีกคนเสมอ แบ่งให้ 1 คนถือ 1 ฟีเจอร์ตั้งแต่ Redis ถึงปุ่มบนมือถือ:

| slice                              | งานใน §4                             | ใคร                                               |
| :--------------------------------- | :----------------------------------- | :------------------------------------------------ |
| **S0 ห้อง & lobby** (tracer bullet) | B1–B6, A1–A3, A12, A13               | **ทั้งทีม 21–24 ธ.ค.** แบ่งกันคนละส่วน แล้วต่อกันให้ M1 ผ่าน |
| **S1 การ์ด & โหวต**                 | B7 B8 B9 B19 B17 B18 · A5 A9 A16 A17 | คนที่ 1                                             |
| **S2 AI & เสียง**                   | B10–B14 B20 · A6 A10 A14 A15 A18     | คนที่ 2                                             |
| **S3 Cloud & โฮสต์**                | C1–C10 · B15 · A7 A8                 | คนที่ 3 (เริ่ม C1 ตั้งแต่ 21 ธ.ค. ขนานกับ S0)             |
| **D Demo**                         | D1–D4                                | ทั้งทีม 1–4 ม.ค.                                     |

ตาราง §4 ยังแบ่งตามชั้น (A/B/C) เพื่อให้หางานง่าย แต่**คนถือ = ตาม slice**

### 2.4 review ต้องไม่กลายเป็นคอขวดใหม่

- PR เล็ก (< 400 บรรทัด) ให้ AI review ก่อน (`/code-review`) แก้ให้เรียบร้อย แล้วค่อยขอคน
- **SLA:** tier B/C ต้องมีคน review ภายใน **2 ชม.** ในช่วงทำงาน ใครเปิด PR ทิ้งไว้ให้แท็กในแชท ทุกคนเช็ค PR ก่อนเริ่มงานใหม่ทุกครั้ง
- tier A (docs, content, รูป) merge เองได้เลย
- ระหว่างรอ review ให้แตก branch งานถัดไปจาก `dev` (ไม่ต่อจาก branch ที่ยังไม่ merge)

### 2.5 กันแก้ไฟล์เดียวกัน

- ไฟล์ที่ทุกคนแตะ (`packages/contracts`, `rules.json`, i18n) → แก้เป็น PR เล็กแยก merge เร็ว แล้วค่อยใช้
- i18n แยกไฟล์ตาม namespace (`lobby`, `showtime`, `phone` …) คนละ slice คนละไฟล์
- merge เข้า `dev` อย่างน้อยวันละครั้ง จอที่ยังไม่เสร็จซ่อนหลัง flag แทนการเก็บ branch ยาว

### 2.6 สาย (track) สำหรับอ้างอิงในตาราง §4

| สาย           | ขอบเขต                                                               | ภาษา/เครื่องมือ                        |
| :------------ | :------------------------------------------------------------------- | :---------------------------------- |
| **A — Web**   | จอโฮสต์ + มือถือ, motion, เสียง, recorder ฝั่งเบราว์เซอร์                    | React, motion, Playwright           |
| **B — Core**  | contracts, API, FSM, Redis, AI worker, การให้คะแนน, เสียงพูด            | Hono, Redis, Python, Gemini, Soniox |
| **C — Cloud** | Terraform GCP, Proxmox/K3s, Tailscale, deploy, monitoring, load test | Terraform, Docker, K3s, k6          |
| **D — Demo**  | สไลด์, สคริปต์โชว์, ซ้อม, วิดีโอสำรอง                                       | —                                   |

ขนาดงาน: **S** ≈ ครึ่งวัน · **M** ≈ 1 วัน · **L** ≈ 2 วัน (ถ้าเกิน L ให้แตกงาน)

## 3. Milestones

|  #  | วันที่        | ชื่อ                       | พิสูจน์ว่าเสร็จ                                                                                                                                |
| :-: | :--------- | :----------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | 21–24 ธ.ค. | **Tracer bullet**        | Playwright: มือถือ join → โฮสต์เห็นชื่อ → กดเริ่ม → มือถือเปลี่ยนจอเอง (ผ่าน API + Redis + SSE จริง) · Cloud Run คุยกับ Redis บน Proxmox ผ่าน Tailscale ได้ |
| M2  | 24–28 ธ.ค. | **1 รอบเล่นได้ (mock AI)** | Playwright: 3 จำเลย + 2 ลูกขุน เดินครบ Lobby → Results ด้วย `LLM_MODE=mock`                                                                   |
| M3  | 27–30 ธ.ค. | **AI + เสียงจริง**         | 1 รอบด้วย Gemini + Soniox จริง บนมือถือ iOS และ Android จริงอย่างละ 1 เครื่อง                                                                     |
| M4  | 30–31 ธ.ค. | **ขึ้น cloud ครบ**         | URL จริงบน Cloud Run, worker บน K3s, k6 200 VU ผ่าน, alert เข้า Discord                                                                      |
| M5  | 1–3 ม.ค.   | **Polish + freeze**      | ซ้อมเต็ม 10 นาที 2 รอบ, วิดีโอสำรอง, **freeze 3 ม.ค. 23:59** (หลังจากนี้แก้แค่บั๊กที่ทำให้เดโมล่ม)                                                        |
|  —  | 4 ม.ค.     | ซ้อมในห้อง R301 จริง        | Wi-Fi, ลำโพง, โปรเจกเตอร์, ไมค์มือถือในห้องจริง                                                                                                 |

## 4. งานทั้งหมด

คอลัมน์ "ต้องรอ" = งานที่ต้องเสร็จก่อนถึงเริ่มได้ · ID ตัวหนา = อยู่บน critical path (ช้าแล้วทั้งทีมช้า)

### 4.1 สาย B — Core (contracts, API, worker)

| ID     | งาน                                                                                                                                                                                             |  ระดับ  | ขนาด | ต้องรอ | เสร็จเมื่อ                                             | เจ้าของ |
| :----- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----: | :--: | :---- | :-------------------------------------------------- | :----- |
| **B1** | contracts (**ทั้งทีมเขียนด้วยกัน 21 ธ.ค.** ดู §2.1): `Room`, `RoomPhase` (state machine), `Player` (host/defendant/jury/bot), `SSEEvent` union, `ErrorCode`, `TurnRequest/Response` + codegen Pydantic |  Must  |  M   | —     | unit test schema ผ่าน, Python import model ได้        |        |
| **B2** | `services/api` โครง Hono: env ผ่าน Zod, `/healthz` `/readyz`, docker compose (Redis + PG)                                                                                                        |  Must  |  S   | —     | `curl /readyz` = 200 ตอน Redis/PG ขึ้น                |        |
| **B3** | ห้อง: โฮสต์สร้างห้อง (รหัส 4 หลัก), join → player token (HMAC ผูก room+seat), reconnect 60 วิ, จำกัด rate                                                                                                |  Must  |  M   | B1 B2 | integration test: join, join ซ้ำ, ห้องเต็ม, token ปลอม |        |
| **B4** | SSE: fan-out ผ่าน Redis pub/sub, `:ping` 15 วิ, ส่ง `phaseEndsAt` + เวลา server                                                                                                                    |  Must  |  M   | B2    | 2 instance ของ API ส่ง event ถึง client ครบ           |        |
| **B5** | FSM ฝั่ง server: เปลี่ยน phase ตามเวลา + โฮสต์กดข้าม, ค่าเวลาจาก `rules.json`                                                                                                                          |  Must  |  M   | B1 B4 | unit test ทุกเส้นทางของ state machine                 |        |
| B6     | Auth โฮสต์: Better Auth (Google + guest) เก็บใน PG, migration (Tier C)                                                                                                                            |  Must  |  M   | B2    | login แล้วสร้างห้องได้, ไม่ login = 401                  |        |
| B7     | การ์ดป่วน: Redis lock, ลูกขุน 2 ใบ/คน, จำเลยรับได้สูงสุด 2 ใบ, เกินแล้วย้ายให้คนอื่นอัตโนมัติ                                                                                                                    |  Must  |  M   | B3    | integration test: 20 request พร้อมกัน ไม่มีใครเกินโควตา  |        |
| B8     | Challenge: จำเลยเลือก 1 ใน 3 ภายใน 5 วิ ไม่เลือกระบบสุ่มให้                                                                                                                                            |  Must  |  S   | B5    | unit test timeout → สุ่ม                              |        |
| B9     | โหวต: ทายผล (Predict), CAP!/SAVED!, Runoff (เมื่อ Top 2 ห่าง < 3), กันกดซ้ำ                                                                                                                          |  Must  |  M   | B3    | integration test กดซ้ำนับครั้งเดียว                      |        |
| B10    | worker Python: โครง, Pydantic Settings, ดึงงานจาก Pub/Sub (ตอน dev ใช้ Redis queue), **`LLM_MODE=mock`**                                                                                          |  Must  |  M   | B1    | pytest + ส่ง turn แล้วได้คำตอบ mock 3 ตัว               |        |
| B11    | Gemini fan-out: 3 ตัวละครพร้อมกัน (ThreadPool), prompt จาก scenarios, ห่อคำพูดด้วย nonce, กัน injection (−3), timeout 5 วิ → คำตอบสำรอง                                                                 |  Must  |  L   | B10   | pytest ด้วย fake client + รันจริง 1 ครั้งผ่าน             |        |
| B12    | การให้คะแนน: `M_det` (คำบังคับ + aliases, คำต้องห้าม, เวลา, injection), น้ำหนักตัวละคร, สูตร 85/15, Bayesian smoothing (ProcessPool)                                                                     |  Must  |  M   | B10   | pytest ครอบทุกกฎใน PRODUCT §2                        |        |
| B13    | STT: ออก Soniox temporary key (60 วิ, `client_reference_id`), fallback `stt-async-v6` ใน worker                                                                                                  |  Must  |  M   | B3    | ถอดเสียงคลิปไทยจริงได้ทั้ง 2 ทาง                          |        |
| B14    | TTS ตัวหลัก: Soniox `tts-rt-v2` ≤ 115 ตัวอักษร, timeout 4 วิ → แสดงเป็นข้อความ                                                                                                                         |  Must  |  M   | B11   | ได้ไฟล์เสียงไทย, timeout แล้วเกมไม่ค้าง                   |        |
| B15    | ผลเกมบันทึกลง PG + ส่ง `game.ended` เข้า Pub/Sub                                                                                                                                                    |  Must  |  S   | B12   | แถวใน PG + message ใน topic                         |        |
| B16    | บอทเติมที่ว่าง (ป้าย BOT, ไม่มีสิทธิ์โหวต)                                                                                                                                                                | Should |  S   | B11   | รอบที่มีจำเลย 1 คน + บอท 2 เล่นจบได้                     |        |
| B17    | แซวสด: ≤ 30 ตัวอักษร ทุก 5 วิ, ตัวกรอง PG, โฮสต์ปิดได้                                                                                                                                                  | Should |  M   | B4    | test: ส่งถี่ถูกปฏิเสธ, คำหยาบไม่ขึ้นจอ                      |        |
| B18    | สร้างการ์ด: AI ตรวจ PG + คิวโฮสต์อนุมัติ                                                                                                                                                               | Should |  M   | B11   | การ์ดที่ไม่ผ่านไม่เข้ากอง                                  |        |
| B19    | Twist: สุ่ม 1 ครั้ง/รอบ, โฮสต์ปิดได้                                                                                                                                                                   | Should |  S   | B5    | unit test                                           |        |
| B20    | มาตรวัด ใจเต้น/เขิน/อิจฉา สำหรับฉาก Romcom + ฉากจบ 3 แบบ                                                                                                                                             | Should |  M   | B11   | ฉากดาดฟ้าเล่นจบได้พร้อมฉากจบ                            |        |

### 4.2 สาย A — Web

| ID      | งาน                                                                                                                                                           |  ระดับ  | ขนาด | ต้องรอ                                    | เสร็จเมื่อ                                       | เจ้าของ |
| :------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----: | :--: | :--------------------------------------- | :-------------------------------------------- | :----- |
| **A1**  | router + SSE client + clock offset + renderer ตาม phase (`/room/:code` โฮสต์, `/j/:code` มือถือ) + **fake room `?fake=1`** (§2.2)                                |  Must  |  M   | B1                                       | เปลี่ยน phase ที่ server แล้วทุกจอเปลี่ยนตาม          |        |
| **A2**  | Lobby โฮสต์ (QR, รายชื่อ, ปุ่มเริ่ม) + Join / Waiting มือถือ                                                                                                           |  Must  |  M   | A1 B3                                    | **Playwright 2 context = M1**                 |        |
| A3      | layout มือถือ 390×844 mobile-first + ตัวจัดการ reconnect                                                                                                          |  Must  |  S   | A1                                       | e2e project `phone` ผ่าน, ปิดเน็ต 10 วิแล้วกลับที่เดิม |        |
| A4      | director + คิว cue (serial / parallel จำกัดจำนวน) + การเปลี่ยน phase                                                                                              |  Must  |  M   | A1                                       | unit test คิว: เกิน N ทิ้ง, serial ไม่ซ้อน          |        |
| A5      | จอโฮสต์: Eyecatch, Sabotage, Prep, Challenge                                                                                                                   |  Must  |  L   | A4 B7 B8                                 | ภาพตรง Purist (แนบ `make shots`)              |        |
| A6      | จอโฮสต์: Showtime (replay + ซับ + ไฮไลต์คำ + bubble 2 ตัว + มิเตอร์)                                                                                                |  Must  |  L   | A4 B11                                   | เล่นคลิป + ไฮไลต์ตรงคำที่ถอดได้                     |        |
| A7      | จอโฮสต์: Runoff, Results (+ ปุ่มเล่นใหม่ / เปลี่ยนฉาก / ปิดห้อง)                                                                                                       |  Must  |  M   | B9                                       | e2e ถึงจบ                                      |        |
| A8      | Host Panel + ปุ่มลัด U L Space S K M T P/F R (ซ่อนจากจอคนดู)                                                                                                       |  Must  |  M   | B5                                       | e2e กดแต่ละปุ่มแล้ว server ทำตาม                  |        |
| A9      | มือถือลูกขุน: Card Throw, Predict, Vote, My Result Jury, Room Closed                                                                                              |  Must  |  L   | B7 B9                                    | e2e ลูกขุน 2 คน                                 |        |
| **A10** | มือถือจำเลย: Waiting Player, Card Pick, **Recorder** (ลำดับ codec, อัปโหลด signed URL, สตรีม Soniox), Mic Blocked → โหมดพิมพ์, Submitted, On Stage, My Result Player |  Must  |  L   | B13 C2                                   | อัดได้บน iOS Safari + Android Chrome จริง        |        |
| A11     | เตือนเปิดจาก LINE/IG → ให้เปิดใน Safari/Chrome                                                                                                                    |  Must  |  S   | A3                                       | test ตรวจ UA                                  |        |
| A12     | Entry: Home (login โฮสต์), Episodes, Episode Detail, Room Setup                                                                                                |  Must  |  M   | B6                                       | โฮสต์ login → เลือกฉาก → ตั้งค่า → เปิดห้อง          |        |
| A13     | Privacy notice หน้า QR + หน้า Privacy/Terms (เก็บเสียง, ลบอัตโนมัติ)                                                                                                 |  Must  |  S   | —                                        | มีลิงก์จาก Join                                  |        |
| A14     | Audio mixer: 3 bus + ตาราง phase→เสียง + เงียบตอน Record (`AUDIO.md`)                                                                                           |  Must  |  M   | A4                                       | unit test: phase `record` เงียบเสมอ            |        |
| A15     | CastRig: ปากขยับตามเสียง TTS, กะพริบตา, pose                                                                                                                     | Should |  L   | B14 + รูปชั้นปาก/ตา (gen ใน Purist ใช้เครดิต) | ตัวหลักพูดแล้วปากขยับ                              |        |
| A16     | Twist + Ending Card 540×960 (render จาก component)                                                                                                            | Should |  M   | B19                                      | แชร์รูปได้                                       |        |
| A17     | Crowd Phone (แซวสด) + Create Card                                                                                                                             | Should |  M   | B17 B18                                  | ข้อความขึ้นจอโฮสต์                                |        |
| A18     | Showtime Romcom (มาตรวัด + ฉากจบ)                                                                                                                              | Should |  M   | B20                                      | ฉากดาดฟ้าครบ                                   |        |
| A19     | เพลงจริง + สติงประจำฉาก (CC0) + loudnorm                                                                                                                        | Should |  M   | A14                                      | ไฟล์ใน manifest พร้อม license                   |        |
| A20     | Settings: เสียง, การแสดงผล (เฉพาะที่ใช้จริง)                                                                                                                       | Should |  S   | —                                        | —                                             |        |
| A21     | อังกฤษครบทุกข้อความ (`en`)                                                                                                                                       | Should |  S   | —                                        | `i18n:check` parity ผ่าน                       |        |

### 4.3 สาย C — Cloud & Ops

| ID     | งาน                                                                                                                                           |  ระดับ  | ขนาด | ต้องรอ  | เสร็จเมื่อ                                         | เจ้าของ |
| :----- | :-------------------------------------------------------------------------------------------------------------------------------------------- | :----: | :--: | :----- | :---------------------------------------------- | :----- |
| **C1** | **spike Tailscale:** container บน Cloud Run ต่อ Redis/PG บน Proxmox (userspace) — เสี่ยงที่สุด ทำวันแรก                                              |  Must  |  M   | —      | `/readyz` บน Cloud Run เขียว                     |        |
| C2     | Terraform: project, Artifact Registry, Cloud Run (api + web), Secret Manager, IAM least privilege, GCS bucket + lifecycle 1–7 วัน + signed URL |  Must  |  L   | —      | `terraform plan` สะอาด, อัปโหลดผ่าน signed URL ได้ |        |
| C3     | Pub/Sub: topic turn / game.ended / budget, worker ดึงแบบ pull                                                                                  |  Must  |  S   | C2     | ส่ง message แล้ว worker รับ                        |        |
| C4     | Proxmox VM + K3s: Redis, PG, worker + HPA · **27 ธ.ค. ถ้า K3s ยังไม่ขึ้น → Docker Compose**                                                        |  Must  |  L   | C1     | `kubectl get pods` + HPA scale ตอนโหลด          |        |
| C5     | Dockerfile multi-stage (api, web, worker) + deploy ด้วย Cloud Build (GitHub Actions ใช้ไม่ได้ติด billing)                                          |  Must  |  M   | C2     | `make deploy` ขึ้น URL จริง                        |        |
| C6     | Cloud Function ops-fn: สรุปเกม → Discord, budget kill-switch                                                                                   |  Must  |  M   | C3 B15 | จบเกมแล้วมีข้อความใน Discord                       |        |
| C7     | Monitoring + alert (error rate, latency, budget) + Load Balancer                                                                              |  Must  |  M   | C5     | ปลอม error แล้ว alert เด้ง                        |        |
| C8     | k6 200 VU (mock AI เท่านั้น)                                                                                                                     |  Must  |  M   | M2     | รายงาน k6 p95 < 500 ms                          |        |
| C9     | backup: vzdump/snapshot + ลองกู้คืน 1 ครั้ง                                                                                                        | Should |  S   | C4     | กู้ PG จาก snapshot ได้                            |        |
| C10    | trivy scan image + CSP headers (`SECURITY.md`)                                                                                                | Should |  S   | C5     | scan ไม่มี HIGH                                   |        |

### 4.4 สาย D — Demo

| ID  | งาน                                                             | ระดับ | ขนาด | ต้องรอ | เสร็จเมื่อ          | เจ้าของ |
| :-- | :-------------------------------------------------------------- | :--: | :--: | :---- | :--------------- | :----- |
| D1  | สไลด์ 10 นาที: ปัญหา, architecture (map กับ Cat I–VI), เดโม, FinOps | Must |  M   | M4    | ซ้อมแล้วไม่เกินเวลา  |        |
| D2  | สคริปต์โชว์ + นัดจำเลยอาสา 2 คน + คลิปสำรอง (ปุ่ม S)                   | Must |  S   | M3    | —                |        |
| D3  | วิดีโอเดโมสำรองเผื่อเน็ตล่ม                                           | Must |  S   | M4    | ไฟล์อยู่ในเครื่องโฮสต์ |        |
| D4  | ซ้อมในห้องจริง: Wi-Fi, hotspot 5G สำรอง, ลำโพง, ไมค์                | Must |  S   | M5    | checklist ผ่าน    |        |

### 4.5 ออกแบบไว้แล้ว แต่เป็น Could (ห้ามเริ่มก่อน Must ทั้งทีมเสร็จ)

| งาน                                   | จอใน Purist                                | ทำไมเลื่อน                                              |
| :------------------------------------ | :----------------------------------------- | :---------------------------------------------------- |
| เล่นคนเดียว (Solo + บอท 2 ตัว)           | §3 Solo 6 จอ, Phone Solo                   | ใช้ engine เดิม ถ้า B16 เสร็จจะเหลืองานน้อย เป็นตัวแรกที่ควรหยิบ |
| Create Episode ด้วย AI                 | §2 Create 17 จอ, Published & Share         | งานใหญ่สุด + ความเสี่ยง prompt injection สูง               |
| My Episodes                           | §1-04, Phone My Episodes                   | ต้องมี Create ก่อน                                       |
| เล่นคนละที่ / Live Talk (LiveKit)        | §4 Group Web, Live Talk Phone, Branch Vote | ต้องตั้ง LiveKit server เพิ่ม                              |
| Story Board / ทางแยกเนื้อเรื่อง           | §2-11 ถึง 2-15, Story Map                   | ต้องมี Create ก่อน                                       |
| Settings ที่เหลือ (Content, Data, About) | §8                                         | ไม่กระทบเดโม                                           |
| Light theme                           | —                                          | เดโมใช้โปรเจกเตอร์ ธีมมืดพอ                               |

## 5. ลำดับเวลา

```
          21  22  23  24 | 25  26  27  28 | 29  30  31 | 1   2   3 | 4   5
สาย B   B1 B2 ─ B3 B4 B5 ─┼ B7 B8 B9 B10 ─ B11 B12 ─┼ B13 B14 B15 ┼ Should │ ซ้อม เดโม
สาย A   (A13) ─ A1 ── A2 ─┼ A3 A4 A5 ── A9 ─ A6 A7 ─┼ A8 A10 A12 A14 ┼ Should │
สาย C   C1 ── C2 ───── C3 ┼ C4 ─── (27: K3s หรือ compose) C5 ┼ C6 C7 C8 ┼ C9 C10 │
สาย D                     │                         │ D2           ┼ D1 D3 │ D4
                        M1                        M2  M3          M4        M5
```

- **21 ธ.ค.:** B1 (contracts) ต้องเสร็จก่อน เพราะทุกคนรอ · C1 (Tailscale) วันแรกเพราะถ้าไม่ได้ต้องเปลี่ยนแผน infra · สาย A ทำ A13 / หน้า static ไปพลางระหว่างรอ B1
- **22–23 ธ.ค.:** spike อัดเสียงบนมือถือจริง (MediaRecorder → GCS → Soniox) บน iOS + Android ให้เร็วที่สุด เป็นความเสี่ยงอันดับ 2
- **27 ธ.ค.:** จุดตัดสินใจ K3s vs Docker Compose
- **30 ธ.ค. เป็นต้นไป:** ไม่เริ่มงาน Must ชิ้นใหม่ เหลือแค่ต่อของให้ครบ

## 6. วิธีทำงานร่วมกัน

- **1 งาน = 1 GitHub Issue** ชื่อขึ้นต้นด้วย ID (`B7: sabotage quota`) ติด label สาย + ระดับ · board ใช้ GitHub Projects (ฟรี)
- **1 issue = 1 branch = 1 PR** ไม่เกิน ~400 บรรทัด ตาม `CONTRIBUTING.md`
- **ประชุมสั้นทุกวัน 10 นาที:** เมื่อวานเสร็จอะไร · วันนี้ทำอะไร · ติดอะไร (ติดเกินครึ่งวัน = บอกทันที)
- **ทุกคน review ข้ามสาย** อย่างน้อยวันละ 1 PR ทุกคนจะเข้าใจทั้งระบบตอนอาจารย์ถาม
- **ห้ามกด Merge บนเว็บ** ใช้ `make merge PR=<เลข>` เท่านั้น (สคริปต์เช็ค review + CI + e2e)
- **ทุกงาน Must ต้องมีหลักฐาน** ตามคอลัมน์ "เสร็จเมื่อ" ใน PR ("compile ผ่าน" ไม่นับ)

## 7. ความเสี่ยง (เรียงจากหนักสุด) และทางหนี

|  #  | ความเสี่ยง                                | สัญญาณเตือน             | ทางหนี                                                                                                     |
| :-: | :-------------------------------------- | :-------------------- | :-------------------------------------------------------------------------------------------------------- |
|  1  | Tailscale จาก Cloud Run ไป Proxmox ไม่ได้ | C1 ไม่ผ่านภายใน 22 ธ.ค. | ย้าย Redis/PG ไป managed (Memorystore/Cloud SQL หรือ Upstash/Neon ที่สลับด้วย env ได้แล้ว) เสียคะแนน hybrid บางส่วน |
|  2  | อัดเสียงบน iOS ไม่ได้                       | spike 22–23 ธ.ค.      | โหมดพิมพ์ (ออกแบบไว้แล้ว) + คลิปสำรองปุ่ม S                                                                      |
|  3  | K3s ไม่ขึ้น                                | 27 ธ.ค.               | Docker Compose บน VM เดิม                                                                                  |
|  4  | ทีมหายช่วงปีใหม่                            | —                     | Must ทั้งหมดเสร็จก่อน 31 ธ.ค.                                                                                 |
|  5  | Wi-Fi ห้อง R301                          | ซ้อม 4 ม.ค.            | hotspot 5G + วิดีโอสำรอง                                                                                    |
|  6  | Gemini/Soniox ช้าหรือล่ม                   | timeout บ่อย           | circuit breaker + คำตอบสำรอง + ปุ่ม F/T                                                                     |
|  7  | AI ตอบไม่เหมาะสมต่อหน้าอาจารย์              | —                     | prompt จาก scenarios เท่านั้น + ตัวกรอง PG + โฮสต์กด M/K                                                       |

## 8. ยังต้องตัดสินใจ (หัวหน้าทีม)

1. **เวลา Prep:** spec ขัดกัน 5 วิ (PRODUCT §1) / 30 วิ (PRODUCT §8.7) — เสนอ 30 วิ เพราะคนดูต้องมีเวลาโยนการ์ดและทาย และใช้ซ่อนเวลารอ AI
2. ~~สไตล์ CSS~~ → **ตัดสินแล้ว 20 ธ.ค.: Tailwind v4 + theme จาก tokens** (ADR-009)
3. **ใครถือ slice ไหน** (§2.3) และใครถือ critical path C1
