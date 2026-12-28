---

project: Excuse-Podium-V3
course: 240-229 SDA
team: กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส
presentation_date: 2026-01-05
status: locked-v3-spec
tags:

- 240-229-sda
- excuse-podium
- roleplay
- party-game
- hybrid-cloud
- finops

---

# Excuse Podium V3 — Master Spec (In-Scene Roleplay & Party Cloud Demo)

> [!info] สรุปการตัดสินใจ (รวม PDF ของเพื่อน + ผล Audit 4 Agents + มุมมอง In-Scene Roleplay)
> - **ชื่อโปรเจกต์:** **Excuse Podium** — _ศึกแก้ตัว & โรลเพลย์ป่วนห้อง_
> - **แนวคิด:** เกมปาร์ตี้สไตล์ _Jackbox / Quiplash_ ใช้ **จอโปรเจกเตอร์กลาง (Host) + มือถือเป็นจอย**
> - **อัปเกรดสำคัญจาก V1/V2:** AI ไม่จำเป็นต้องเป็นแค่ "กรรมการนั่งโต๊ะ" แต่คือ **3 ตัวละครในฉากจริง (`In-Scene Roleplay Cast`)** ที่ตอบสนอง แซว หึง แฉ และให้คะแนนข้ามผู้เข้าแข่งขันพร้อมกันผ่าน JSON **`ScenarioPack.cast[3]`** (โค้ดชุดเดียวเล่นได้ทั้งศาลแก้ตัว, สารภาพรัก Rom-Com, หอพักไก่ทอดหาย, และ Shark Tank!)
> - **เวลารวมเดโมจริง:** **`2:51 นาที`** (เหลือ Buffer `69 วินาที` ในสล็อตเดโม `4:00 นาที` ของคาบพรีเซนต์ 10 นาที @ `R301`)

---

## 1. หน้าจอ 3 บทบาท & Core Game Loop (`~2:51 นาที`)

| บทบาท                             | หน้าจอ / หน้าที่                                                                                                                                                                                                     |
| :-------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Host / Projector (`?host=1`)**  | QR Code (เปิดตั้งแต่ช่วงอธิบายสไลด์), โจทย์ & การ์ดป่วน, เล่น **Replay เสียงจริง** + ซับไตเติล + ไฮไลต์สี, **เสียงพากย์ AI ตัวเอก 1 ตัว (≤6 วิ)** + **Comic Bubble 2 ตัว** ออกลำโพงกลางจุดเดียว, Leaderboard และ **Host Kill-Switch Bar** |
| **ผู้เข้าแข่งขัน / จำเลย (`3 คน`)**    | นัดอาสาสมัคร `opt-in` 2 คน + เปิดช่อง 3 ให้อาจารย์/อาสาสด; อัดเสียง **`15 วิ`** _(มีโหมด **พิมพ์ `20–25 วิ`** ศักดิ์ศรีเท่าเสียง)_ + ป้ายจังหวะ `Hook · Keyword · Land it`                                                            |
| **ลูกขุน / คนดูทั้งห้อง (`20–30+ คน`)** | ไม่ต้องพูดออกไมค์: โยน **การ์ดป่วน**, กดทาย **`Place Your Bets`** ระหว่างรอ 15 วิ, กด **`CAP!` / `SAVED!`** ระหว่าง Replay (แก้ STT ฟังเพี้ยนได้สด!), และโหวต **`Top-2 Runoff`**                                               |

### ลำดับการเล่น 1 รอบ (Wall-Clock Budget)

1. **Phase 0 — Lobby & QR Pre-Scan (`~10 วิ` ในสล็อตเดโม / สแกนระหว่างสไลด์ Arch):**
   - Guest Login ผ่าน `Better Auth anonymous()` พิมพ์แค่ชื่อเล่น เลือก `[พร้อมขึ้นโพเดียม]` หรือ `[ขอนั่งเป็นลูกขุน]`
   - Host กด **`Unlock Audio & Test Beep` (`U`)** ปลดล็อก Chrome Autoplay ก่อนเริ่ม
2. **Phase 1 — สุ่มโจทย์ & การ์ดป่วนเท่าเทียม (`~25–30 วิ`):**
   - สุ่ม 1 `ScenarioPack` (เช่น _สารภาพรัก_, _ไก่ทอดหาย_, _Proxmox ล่ม_)
   - ลูกขุนแข่งกันโยนการ์ดป่วน (**Redis Lock**): **จำกัดคนละสูงสุด `2 ใบ` (`1 คำบังคับ + 1 คำต้องห้าม`)** — เกินโควตาจะเด้งไปใส่คนอื่นอัตโนมัติ (กัน dogpiling)
3. **Phase 2 — เตรียม & พูดแก้ตัว/โรลเพลย์ (`5 วิ Prep + 15 วิ Record`):**
   - **มือถือผู้เล่น 3 คน:** นับถอยหลัง `5s Prep` → อัดเสียง `15s` (ตัดฉับที่ 15 วิ + Auto-trim ความเงียบหัวท้าย) — ถ้าเงียบ `0 วิ`/ไมค์พัง ขึ้นสติง `3 วิ: "ขอใช้สิทธิ์ไม่ให้การ!"`
   - **มือถือลูกขุน:** เล่น **`Place Your Bets`** ทายว่าใครจะรอด/ใครจะพลาดคำต้องห้าม
4. **Phase 3 — Podium Showtime (`~27 วิ × 3 คน = ~1:21 นาที`):**
   - **แก้ Dead Air คนที่ 1:** อัปโหลดเสียงดิบเสร็จ (`~2 วิ`) → **เล่นเสียงดิบคนที่ 1 ทันที 15 วิ** ระหว่างที่ `Soniox STT → 3× Parallel Judges → 1× Lead TTS` ประมวลผลเบื้องหลังภายในคลิปคนที่ 1 เอง!
   - **ระหว่าง Replay:** ซับไตเติล + ไฮไลต์ `✅ คำบังคับ (+3)` / `❌ คำต้องห้าม (-3)` + ลูกขุนกด **`CAP!` / `SAVED!`** สด
   - **จบคลิปปุ๊บ (`0 วิ` ดีเลย์):**
     - **1 Lead Character** พูดเสียง **`Soniox TTS` (≤ 6 วิ / ≤ 115 ตัวอักษรไทย)** หมุนเวียนตามจำเลย (`D1 -> Cast 0`, `D2 -> Cast 1`, `D3 -> Cast 2`)
     - **อีก 2 Characters** เด้ง **Comic Bubble + SFX** พร้อมกันทันที (ประหยัดเวลา `65%` และลดจำนวนเรียก TTS ลง `80%`!)
5. **Phase 4 — Top-2 Runoff & Leaderboard (`~25 วิ`):**
   - ดึง **2 อันดับแรก** เทียบ **Quote เด็ด 1 บรรทัด** (กันลืมคนที่ 1!) ให้ลูกขุนโหวต `8–10 วิ`
   - รวมคะแนน + แจกรางวัลลูกขุนที่ทาย **`Place Your Bets`** แม่นสุด

---

## 2. การออกแบบ Cast & โจทย์แบบ Zero-Hardcode (JSON Schema)

### ตัวอย่าง `ScenarioPack` + `In-Scene Roleplay Cast` (ใช้โค้ดเดียวได้ทุกแนว!)

| ด่าน / แนว                             | โจทย์ (`crisis_prompt_template`)                     | AI ตัวที่ 1             | AI ตัวที่ 2              | AI ตัวที่ 3                 | โทนห้องเรียน                            |
| :------------------------------------ | :-------------------------------------------------- | :------------------- | :-------------------- | :----------------------- | :------------------------------------ |
| **`academic_court`** _(Default R301)_ | ทำ `{{system}}` ล่มตอน `{{time}}` ก่อน `{{deadline}}` | อ.สายเป๊ะ (`Logic`)   | สายปั่นโชเน็น (`Chaos`)  | ศาลละครหลังข่าว (`Drama`)  | ปลอดภัย ฮาทั้ง นศ. & อาจารย์              |
| **`romcom_confession`**               | กำลังสารภาพรัก แต่แฟนเก่าเดินมายืนข้าง ๆ!                  | คนที่แอบชอบ (`target`) | แฟนเก่าขี้อิจฉา (`rival`) | เพื่อนแอบถ่ายคลิป (`bestie`) | **Rom-Com โบ๊ะบ๊ะ** (ไม่หวานเลี่ยน/ไม่ 18+) |
| **`dorm_mystery`**                    | จับได้ว่าเป็นคนกินไก่ทอดชิ้นสุดท้ายในตู้เย็น!                    | เจ้าของไก่ผู้โกรธเกรี้ยว   | รูมเมทที่สงสัย            | แมวขโมยที่พูดได้             | คอมเมดี้ในหอพัก                          |
| **`startup_shark`**                   | ขายไอเดียสุดกาวขอทุนใน 15 วิ!                           | VC สาย FinOps        | Founder สาย Vision    | Legal จอมจับผิด            | ฮา & โยงเรื่อง FinOps ได้                |

### กฎเหล็กด้าน Prompt, ความแฟร์ และ Anti-Cringe

- **ไม่มี Creator Studio ใหญ่ / ไม่ให้ User กรอก `system_prompt` อิสระ** (กัน Scope Creep + กัน Jailbreak)
- **Context-Aware Parallel Judging (`3× ThreadPool` แยกตาม _ตัวละคร_ ไม่ใช่แยกตาม _จำเลย_):**
  - แต่ละ `Cast AI` เห็นคำพูดของ **จำเลยทั้ง 3 คนพร้อมกัน** → แซวข้ามคน/จับลอกมุกได้ และคะแนนจัดอันดับเปรียบเทียบกันแฟร์กว่ายิงแยกเดี่ยว!
- **กฎ Anti-Slop สำหรับ TTS:** `max_output_tokens: 180`, บังคับ ≤ `115 ตัวอักษรไทย`, ห้ามใส่ `*action*` หรือ emoji, ตัดคำว่า `"ในฐานะ AI"`, `"โดยสรุป"` ทิ้งด้วย `banned_phrases`, สุ่ม `catchphrase_bank` แค่ `35%`
- **Anti-Prompt-Injection → กลายเป็นมุกตลก:** ห่อ Transcript ใน `<DEFENDANT_SPEECH_{nonce}>` + Regex ตรวจคำสั่ง (_"ignore instructions"_, _"ให้ 10 เต็ม"_) → Python หัก **`-3.0 Contempt of Court`** พร้อมขึ้นป้ายแดง `⚠️ โดนจับได้: พยายามติดสินบนกรรมการ!`

### สูตรคะแนนที่โปร่งใส (แยก Deterministic ออกจาก LLM)

1. **Deterministic Compliance (`M_det` ∈ `[0, 10]`, คำนวณ 100% ใน Python):**
   - Base `5.0` | พูดคำบังคับ `+3` / ลืม `-2` (**ต้องมี `aliases[]`** เช่น `"Proxmox" → ["proxmox", "พรอกซ์มอกซ์", "พรอกมอกซ์", "prox mox"]`) | พลาดคำต้องห้าม `-3` / รอด `+1` | พูดจบในเวลา `3–16s` `+1` / เงียบ `-2` | Injection `-3`
2. **Weighted Character Score (`0–10` ต่อตัว):** `w_L·L + w_C·C + w_D·D + w_M·M_det` (`sum(w) == 1.0`, ไม่เกิน `0.75` ต่อแกน)
3. **Final Podium Score (`0–100`):** `10 × (0.85 × mean(3 Cast Scores) + 0.15 × BayesianSmooth(AudienceVotes))`

---

## 3. สิ่งที่ต้องระวังหน้างานจริง & Host Kill-Switch (`R301`)

### ปัญหาเทคนิคที่ดักไว้ก่อนเขียนโค้ด

- **Codec Cross-Platform (`iOS Safari` vs `Android Chrome`):** ใช้ `MediaRecorder.isTypeSupported()` เรียง `audio/webm;codecs=opus` → `audio/mp4;codecs=mp4a.40.2` → `audio/mp4` → `audio/webm`, จำกัด bitrate `32–48 kbps` (`~60–120 KB`/15 วิ), **ห้ามอิง `<audio>.duration`** บน webm!
- **Audio Upload Path:** อัปโหลดตรงขึ้น **GCS Signed URL** (ไม่ผ่าน RAM ของ Hono) + ตั้ง **GCS Lifecycle Policy ลบไฟล์อัตโนมัติใน `1–7 วัน`** (`FinOps + PDPA`) + แจ้ง Privacy Notice สั้น ๆ หน้า QR
- **LINE / IG In-App QR Browser:** ตรวจ UA (`Line/`, `FBAN`, `Instagram`) → แสดงปุ่มเตือน _"เปิดใน Safari / Chrome เพื่ออัดเสียง"_
- **เสียงรบกวนในห้อง R301:** เปิด `echoCancellation`, `noiseSuppression`, `autoGainControl` + นั่งแยกตำแหน่งผู้เล่น หรือเตรียมโหมดพิมพ์ข้อความสำรอง + ลำโพงพกพา + **Hotspot 5G สำรอง** สำหรับเครื่อง Host
- **Circuit Breakers:** Timeout Upload `5s`, Soniox STT `6s`, Gemini `5s`, Soniox TTS `4s` → Fallback ไม่ให้เกมค้าง

### Host Kill-Switch Bar (`?host=1` มุมล่างจอกลาง)

| ปุ่ม / Hotkey                      | หน้าที่ฉุกเฉิน                                                    |
| :------------------------------- | :----------------------------------------------------------- |
| **`U` Unlock Audio**             | ปลดล็อก Chrome Autoplay + Test Beep ก่อนเริ่มโชว์                 |
| **`L` Lock Lobby**               | ล็อกห้องและเริ่มเกมทันที                                           |
| **`Space` Advance Phase**        | บังคับไป Phase ถัดไปเมื่อค้าง                                      |
| **`S` Load Sample Clip**         | โหลดคลิปซ้อมจริง _(ติดป้าย `[Sample Fallback]`)_ กรณี Wi-Fi/ไมค์ตาย |
| **`K` Skip Clip**                | ข้ามคลิปเงียบ/พังเข้าสู่คำตัดสินทันที                                   |
| **`M` Mute TTS / `T` Text-Only** | ปิดเสียง TTS หรือข้าม TTS ไปโชว์ Text Card ทั้ง 3 ตัว                |
| **`P / F` Override Rule**        | กดแก้ผลคำบังคับด้วยมือกรณี STT ฟังคำไทย-อังกฤษเพี้ยน                   |
| **`R` Replay**                   | เปิดคลิปซ้ำกรณีคนหัวเราะกลบเสียง                                   |

---

## 4. ปรับแบ่งงาน 3 คน (แก้คอขวดตำแหน่ง B!) & Timeline 17 วัน

### แบ่งงานใหม่ให้สมดุล

| บทบาท                                                      | ขอบเขตงานที่รับผิดชอบ                                                                                                                                                                                                                                                                                                                                                                                                                       |
| :--------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ตำแหน่ง A — Frontend, UX & Auth Client**                  | Host View + Mobile View (`จำเลย` & `ลูกขุน`), Theme tokens (`light/dark/system` แบบ `felta`, Zero-Hardcode), `MediaRecorder` codec check + LINE warning + Text Mode, `Unlock Audio` + Kill-Switch Bar, `Better Auth` Guest UI, Top-2 Runoff & Leaderboard                                                                                                                                                                                 |
| **ตำแหน่ง B — Core API, Concurrency & AI Worker**           | `packages/contracts` (`Zod → Pydantic`), `Hono` FSM + SSE (`:ping 15s` + `X-Accel-Buffering: no`), `Redis Lock/Cache` (Sabotage Cap `2 ใบ` & Vote), `Python 3.12 Worker` (`Pub/Sub` → `Soniox STT` → `ThreadPool 3× Gemini` + `ProcessPool` Compliance/Scoring → `Soniox TTS`), XML Nonce Prompt Injection Guard, **Mock AI Mode**                                                                                                      |
| **ตำแหน่ง C — Cloud Infra, Audio Storage, Ops & Load Test** | **Terraform (GCP):** `Cloud Run`, `HTTP LB / K3s Ingress`, `Pub/Sub`, `GCS Bucket + Signed URL + Lifecycle`, **`Cloud Function (ops-fn)`**, `IAM Least Privilege`, `Secret Manager`, `Monitoring + Discord Alert` · **Proxmox Hybrid:** VM + Docker/`K3s HPA` + PG/Redis + `Snapshot/vzdump` + `Tailscale` · **CI/CD & Testing:** `.githooks`/`gitleaks`, `Cloud Build`, `Better Auth` DB migrations, **Load Test 200 Users (`k6`/Go)** |

### Scope Cutoff (กันตายช่วงปีใหม่ 31 ธ.ค. – 1 ม.ค.)

- **Core V1 (ต้องเสร็จก่อน 1 ม.ค.):** Guest QR Login, 3 ScenarioPacks JSON (`academic_court`, `romcom_confession`, `dorm_mystery`), Recorder + GCS + Soniox STT/TTS (1 lead), 3× Parallel Gemini, Redis Lock, Proxmox Hybrid + GCP Terraform + Monitoring/Alert + `Cloud Function`, Load Test 200 บอท, Host Kill-Switch
- **Cut → V2 (ไม่ทำก่อน 5 ม.ค.):** Full Character Creator Studio, Custom Image Upload, Google/Email OAuth _(ถ้าเวลาเหลือค่อยเปิด)_, Custom Room Sliders, Light/Dark theme picker ถ้าฉุกเฉินให้ล็อก Projector-safe theme เดียวก่อน

### Timeline ปรับใหม่ (19 ธ.ค. – 5 ม.ค.)

1. **19–22 ธ.ค. (Foundation + CI + Audio Spike):** ล็อก JSON Contract (`Zod → Pydantic`), ตั้ง Repo + `.githooks`/`gitleaks`, ตั้ง Proxmox PG/Redis + Tailscale, ทดสอบ **`MediaRecorder → GCS Signed URL → Soniox STT`** ข้าม iOS/Android จริง, ทำ Mock AI Mode
2. **23–27 ธ.ค. (Core Loop + Terraform + CI/CD เสร็จก่อนปีใหม่!):** เสียบ `Soniox → 3× Parallel Gemini → 1× Lead TTS` + เล่น D1 raw audio ทันที + Host Kill-Switch + **Cloud Run/PubSub/Cloud Function/Terraform**
3. **28 ธ.ค. – 1 ม.ค. (Sabotage, Bets, CAP/SAVED, Leaderboard):** เติมลูกขุน (`Place Your Bets`, `CAP/SAVED`, Top-2 Runoff), Redis Lock, Alert Discord, `vzdump Backup/Snapshot`
4. **2–4 ม.ค. (Load Test & R301 Rehearsal):** ยิง Load Test 200 บอทโชว์ HPA + Monitoring, ซ้อมจับเวลาจริงบนโปรเจกเตอร์ `R301` (`≤ 9:00 นาที`!) + เตรียม 5G Hotspot & Sample Clip สำรอง

---

## 5. แผนเดโม 10 นาที (`600s` @ ห้อง `R301`, 5 ม.ค.)

- **`0:00–2:00` (Intro & Arch + Pre-scan QR):** เปิด QR มุมสไลด์ให้เพื่อนสแกนรอไว้ อธิบาย Hybrid Proxmox + GCP + ทำไมต้อง Parallel 3 Cast
- **`2:00–5:00` (`2:51` Live Game จริง!):** สุ่ม 3 จำเลย → โยนการ์ดป่วน → อัด/พิมพ์ 15 วิ (ลูกขุนทายผล) → Replay เสียงจริง + AI ในฉาก 3 ตัวแซว → Top-2 Runoff & Leaderboard
- **`5:00–7:30` (Stress Test & Autoscaling):** สลับ `Mock AI Mode` ยิง **200 บอท** โชว์ `Redis Lock`, `K3s HPA / Cloud Run Scaling`, `Load Balancer`, `Monitoring`, และ `Discord Alert`
- **`7:30–10:00` (FinOps & Q&A):** โชว์ตัวเลขลดต้นทุน (`Proxmox DB/Redis + Scale-to-Zero + 1× Lead TTS ลดค่าเสียง 67–80%`) และตอบคำถามอาจารย์

---

## 6. Reference Games ที่ใช้อ้างอิงการออกแบบ (ยึดจากงานวิจัยจริง)

- **_Quiplash 3_ (Jackbox):** จำกัดคู่เทียบไม่ยัด 5 คนตอบโจทย์เดิมซ้ำ + `Safety Quip` Safety Net
- **_Talking Points_ & _Fibbage 3/4_ (Jackbox):** ลูกขุนได้เล่นตลอด (`Thumbs Up/Down`, `Betting`, Independent Score)
- **_Champ'd Up_:** ชดเชยแต้ม/โควต้าเมื่อโดนเงื่อนไขยากกว่า
- **_Death by AI_ & _Suck Up!_:** คุม TTS สั้น ๆ แก้ Monologue Bloat & แยกเกณฑ์ Objective ออกจาก Black-box LLM
- **_AI2U_:** Hybrid Deterministic State + LLM Personality ให้ผลตัดสินโปร่งใส
- **_SillyTavern Character Card V2_ & _Khui AI_:** ใช้โครง Data Card (`mes_example`, `alternate_greetings`, Thai register) แต่ **ตัด `system_prompt` อิสระออกจากฝั่งผู้ใช้** เพื่อความปลอดภัย

---

## 7. Show Layer — "Sitcom Stage" (เพิ่ม 2026-12-19)

> [!abstract] ทิศแบรนด์
> Excuse Podium = **รายการวาไรตี้โชว์** แต่ละด่าน = **"ตอน"** ใช้ **กรอบรายการคงที่** (โลโก้, ไฟเวที, ป้าย `ON AIR`, การ์ดชื่อสไตล์ไตเติลอนิเมะ, Podium HUD) ส่วน **ฉาก + Cast เปลี่ยนตาม `ScenarioPack`** — แทนที่ UI แบบ "กรรมการนั่งในการ์ด 3 ใบ" ของรอบ agy (ขัดกับ In-Scene Roleplay)
> ทุกอย่างในหัวข้อนี้ **ต้องอยู่ในงบเวลา `2:51` เดิม** และใช้ข้อมูลจริงเท่านั้น (Zero-Mock)

### 7.1 H5 แบบ In-Scene (จอพีคของเกม)

- Backdrop ของ pack **เต็มจอ** + Cast 3 ตัว **ยืนอยู่ในฉาก** (visual novel / sitcom staging) ไม่อยู่ในกรอบการ์ด
- ตัวที่พูด (Lead TTS) ขยับเข้าหน้า + สเกลขึ้น, อีก 2 ตัวหรี่ลง แล้วเด้ง **Comic Bubble + SFX Stamp** (`แกร๊ก!`, `ชัตเตอร์!`)
- คะแนนเป็น **หลอดอารมณ์ตาม pack** ผูกกับตัวละคร (เช่น `ใจเต้น` / `หึง` / `ความฮา`) แทนแถวตัวเลข `L/C/D`
- ช่วงรอ AI ประมวลผล: Cast เล่น idle loop + bubble `"เอ่อ..."` (ไม่มี dead air ทางสายตา)
- **Host Kill-Switch Bar ไม่โชว์บนจอคนดู** — แยก Host Control View (หรือ toggle ซ่อนเป็นค่าเริ่มต้น)

### 7.2 ปฏิกิริยาลูกขุน (ขยายจาก `CAP!/SAVED!`)

| ส่วน            | กติกา                                                                                     | ระดับ   |
| :------------- | :--------------------------------------------------------------------------------------- | :----- |
| ปุ่ม Reaction    | **สูงสุด 4–5 ปุ่ม:** `CAP! (โม้)` · `ฟิน!` · `SAVED!` · `🤣 ฮา` (+ `😬 อึดอัด` ถ้าจำเป็น)          | Must   |
| Rate limit     | มือถือกดได้ 1 ครั้ง / `1.5 วิ`                                                                 | Must   |
| แสดงบนจอ       | ลอยพร้อมกันไม่เกิน `~8` อัน ที่เหลือรวมเป็นตัวนับ (กันจอรก)                                          | Must   |
| **Hype Combo** | ปุ่มเดียวกัน ≥ `8 คน` ใน `3 วิ` → ตราใหญ่ `ฟิน! x12` + จอสั่นเบา → นับเข้า `AudienceVotes` (15%)    | Must   |
| Cast ตอบห้อง    | CAP ท่วม → Cast พูดแซว เช่น `"ทั้งห้องไม่มีใครเชื่อเลยนะ"` จาก `catchphrase_bank` (**ไม่เรียก LLM**) | Should |

### 7.3 การ์ด

| การ์ด                                | ดีไซน์                                                                                                                                         | ระดับ   |
| :---------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| **การ์ดป่วน (Sabotage)**              | สไตล์ TCG, สีกรอบตามประเภท: 🟢 คำบังคับ (+3) / 🔴 คำต้องห้าม (−3) — โควตาเดิม `2 ใบ/ลูกขุน` + Redis Lock; บนจอใหญ่เล่น **flip แล้วปักลง Podium** ของจำเลย | Must   |
| 🟣 Style Twist (`"พูดเหมือนพิธีกรข่าว"`) | ให้ Cast AI เป็นผู้ตัดสิน (ไม่อยู่ใน `M_det`)                                                                                                         | Should |
| **การ์ดผลลัพธ์ / Ending Card**         | `9:16` แชร์ได้: Quote เด็ด 1 บรรทัด + Cast กำลัง react + คะแนน + ฉายา; ดาวน์โหลดจากมือถือ สร้างจากข้อมูลรอบจริง                                          | Must   |
| การ์ดสะสม Cast 50 ใบ                 | สมุดสะสม lore                                                                                                                                 | ❌ V2  |

### 7.4 จำนวนผู้เล่น

- **เดโม: ล็อก `3` จำเลย** — แต่ละคนที่เพิ่มกิน `~27–40 วิ` (4 คน ≈ `3:30` เกินงบ) และ layout ในฉากแน่นเกิน
- **Engine: `defendants: 2–4` (default 3)** เป็นค่าใน config ไม่ hardcode — โหมด `2 รอบสลับจำเลย` ไว้หลังเดโม

### 7.5 รางวัล & Gamification (ไม่ทำ XP)

- **ไม่ทำ XP / Level ถาวร:** ผู้เล่นส่วนใหญ่เป็น Guest + ข้อมูลลบอัตโนมัติ `1–7 วัน` (PDPA) → ไม่มีที่เก็บจริง = XP ปลอม (ผิด Zero-Mock) และเดโมเล่นรอบเดียว
- **รางวัลในรอบ (คำนวณจากข้อมูลจริง):** 🏆 Champion · 🎯 Best Bet · 😈 Top Saboteur · 👑 ราชาแถ · 💀 ปลดล็อก Chaos Ending
- **Leaderboard ลูกขุน Top 3** (จาก `Place Your Bets` + Runoff) ให้คน 20–30 คนมีเหตุผลตั้งใจ — Should
- **Ending ปลดล็อก** (Good / Bad / Secret Chaos) แสดง `1/3` ต่อ pack — Should
- **Signed-in เท่านั้น:** Match History + Ending Cards อ่านจาก Postgres

### 7.6 การเปลี่ยนฉาก & Twist

- **Eyecatch แบบอนิเมะ** ตอนเปิดด่าน: ไตเติลกระแทก `"ตอนที่ 1: สารภาพรักใน 15 วิ"` → wipe เข้าฉาก (อยู่ใน Phase 1 ไม่เพิ่มเวลา)
- **ระบบ transition เดียว + token ต่อ pack:** `romcom` = กลีบซากุระ wipe, `mystery` = spotlight iris, `shark` = ไฟเวทีกวาด, `court` = ค้อนทุบ + speed-lines — **ไม่ทำแอนิเมชันเฉพาะรายด่าน**
- Cast เข้าฉาก: slide-in + spring bounce
- **Mid-Game Twist 1 ครั้ง/เกม** (ระหว่าง D2 → D3): จอแฟลช/ไฟดับวูบ + Event Card (`"แฟนเก่าเดินเข้ามา!"`) กำหนดใน `ScenarioPack.twists[]` + Cast พูด 1 บรรทัด, `≤ 5 วิ` ใช้ buffer — Should
- กติกา: transition `≤ 1.2 วิ`, รองรับ `prefers-reduced-motion`, **preload backdrop ทั้งหมดตอน Lobby** (Wi-Fi ห้องช้า)

### 7.7 ความปลอดภัยหน้างาน (เพิ่ม)

- กรองคำพูดผู้เล่น (คำหยาบ/18+) **ก่อน** ให้ Cast ทวนผ่าน TTS ออกลำโพงห้อง — ถ้าโดนให้ Cast เลี่ยงด้วยมุกสำเร็จรูป
- Cast 0 (`อ.โกะโจะ`) หน้าคล้าย Gojo (JJK) มาก — ใช้ในงานวิชาการพอได้ แต่ควร edit ให้ห่างต้นฉบับก่อนขึ้นจอใหญ่/เผยแพร่

### 7.8 Reference เพิ่มเติม (Steal / Reject)

- **hiyam.ai (4 ภาพ):** ✅ ตัวละครเต็มจอทับฉาก + ปุ่มลอยล่าง (→ H5/M4), ✅ ตัวอักษรชื่อเรื่องตัวโตบนโปสเตอร์ (→ ใส่เป็น **layer ตัวอักษร** ไม่ bake ลงภาพ), ✅ Quick-choice pills เหนือ `"say it your own way"` (→ Hint chips ใน M4/M5), ✅ Room preview + avatar ซ้อน + CTA ล่าง (→ A6) · ❌ member/level/plays ปลอม, ❌ fanservice, ❌ TikTok right-rail
- **Khui AI** (roleplay chat ภาษาไทย): อ้างอิง Thai register ของตัวละคร (มีในหัวข้อ 6 แล้ว)
- **Swerve (YC W25):** แชตกลุ่มกับหลายตัวละคร AI — อ้างอิงจังหวะ banter ข้ามตัวละคร

### 7.9 ลำดับความสำคัญ (MoSCoW)

- **Must:** H5 In-Scene, Reaction + Hype Combo, Sabotage flip, Eyecatch, รางวัลในรอบ, Ending Card, ซ่อน Kill-Switch จากจอคนดู
- **Should:** Mid-Game Twist, Leaderboard ลูกขุน, Ending ปลดล็อก, Style Twist card, Cast ตอบห้อง
- **Won't (V1):** XP/Level, ร้านค้า/cosmetics, การ์ดสะสม 50 ใบ

## 8. ฟีเจอร์คนดู, การ์ด, บอท และระบบไอคอน (เพิ่ม 2026-12-19)

### 8.1 โหมดสถานการณ์ (ไม่ต้องใช้ศัพท์เทคนิค)

- **แก้ตัว**: มีเรื่องพังแล้วต้องเอาตัวรอด เช่น ไฟล์งานกลุ่มหาย, ทีวีห้องรวมหอพัง, ลืมวันเกิดแฟน
- **สารภาพ**: ไม่มีกรรมการ ตัวละครในฉากเป็นคนตอบสนอง เช่น บอกรักบนดาดฟ้า, ขอคืนดีในงานแต่งเพื่อน
- **ถ้าเป็นเธอจะทำไง**: สถานการณ์ลำบากใจ เช่น เพื่อนสนิทชอบคนเดียวกับเรา, หมาแฟนหายตอนฝากเลี้ยง
- **ขายฝัน**: โน้มน้าวให้อีกฝ่ายเห็นด้วย เช่น ขอเงินแม่ซื้อมือถือ
- ตอนที่ไม่มีกรรมการ จะใช้มาตรวัด ใจเต้น / เขิน / อิจฉา ที่ AI อ่านจากคำพูด
- ฉากจบของตอน Romcom: ได้แฟน / เฟรนด์โซน / โดนแย่ง

### 8.2 ลำดับเกม

Sabotage → Prep (หลังเวที + ลูกขุนทายผล) → Twist (≤5 วิ) → Challenge → Showtime → Runoff (เมื่อคะแนน AI ห่างกันไม่ถึง 3 แต้ม) → Results / My Result

- **Twist**: สุ่มได้ 1 ครั้งต่อรอบ โฮสต์ปิดได้ใน Room Setup
- **Challenge**: ทำสำเร็จ +100 (จากคะแนนเต็ม 1000) พลาดไม่หักคะแนน AI เป็นคนตรวจจากคำพูด
- **วิธีเลือกการ์ดชาเลนจ์** (โฮสต์ตั้งค่า): สุ่มจากกอง / จำเลยปัดเลือก 1 ใน 3 (ค่าเริ่มต้น; ไม่เลือกใน 5 วิ ระบบสุ่มให้) / คนดูโหวต
- การ์ดทุกใบแสดงที่มา: "การ์ดระบบ" หรือ "จาก @ชื่อเล่น"

### 8.3 คนดู (ลูกขุน) บนมือถือ

- **แซวสด**: พิมพ์ได้ไม่เกิน 30 ตัวอักษร ส่งได้ทุก 5 วิ ต้องผ่านตัวกรอง PG ก่อนขึ้นจอ และโฮสต์กด M ปิดได้ทันที มีปุ่มกดเร็วกับสติกเกอร์ให้ด้วย
- **การ์ดป่วน**: คนละ 2 ใบ จำเลย 1 คนรับได้สูงสุด 2 ใบ (กันรุมคนเดียว)
- **สร้างการ์ด**: มี 3 ประเภท (ชาเลนจ์ / การ์ดป่วน / พลิกสถานการณ์) ยาวไม่เกิน 40 ตัวอักษร ต้องผ่าน AI ตรวจ PG แล้วโฮสต์อนุมัติก่อนเข้ากอง
- ห้ามแสดงตัวเลขสถิติจนกว่าจะมีข้อมูลจริง เช่น จำนวนครั้งที่การ์ดถูกใช้ หรืออันดับ "กำลังฮิต" (zero-mock)

### 8.4 เล่นคนเดียว & บอท

- **ซ้อมคนเดียว**: ผู้เล่น 1 คน + บอทจำเลย 2 ตัว ไม่มีลูกขุน ใช้คะแนน AI 100%
- สวิตช์ "เติมบอทเมื่อคนไม่ครบ": บอทติดป้าย BOT เสมอ ไม่มีสิทธิ์โหวต และไม่ติดอันดับลูกขุน

### 8.5 ระบบไอคอน / อีโมจิ

- ปุ่มและตัวควบคุมใช้ไอคอนเส้น 2px (ชุดเดียวกันทั้งแอป)
- อารมณ์ รีแอคชัน ฉากจบ รางวัล และประเภทการ์ด ใช้สติกเกอร์ที่ generate เอง (ชุด 16 แบบ) ไม่ใช้อีโมจิของระบบ
- อีโมจิของระบบแสดงได้เฉพาะในข้อความที่ผู้ใช้พิมพ์เอง

### 8.6 รายการจอ (Purist file nSgh3a2g9BXGY7rS · หน้า "V2 · Sitcom Stage")

- **จอโฮสต์ 1440×900**: Home (Sign In), Episodes, Episode Detail, Create Episode, Room Setup, Lobby, Eyecatch, Sabotage, Prep, Twist, Challenge, Showtime, Showtime Romcom, Runoff, Results, Settings, Privacy, Terms
- **มือถือ 390×844**: Join, Waiting, Crowd Phone (แซวสด), Card Throw, Create Card, Card Pick, Recorder, Vote Phone, My Result, Reconnect, Ending Card (540×960)

### 8.7 ตัวละคร, บทบาท และ flow ที่ล็อกแล้ว (เพิ่ม 2026-12-19 รอบ 2)

- **เลิกใช้คำว่า "กรรมการ / ไม่มีกรรมการ"** — ทุกตอนมี _ตัวละคร AI 3 ตัวในฉาก_ ที่ตอบโต้ผู้เล่น · ตอนแนวศาลตัวละครทำหน้าที่คณะตัดสิน · ตอนสารภาพเป็นคนในเรื่อง · คะแนน = AI 85% + เสียงคนดู 15% เสมอ
- **บทบาท UI กลาง (แก้ 2026-12-19 รอบ 3 ตาม PO):** **จำเลย** (3 คน) / **ลูกขุน** (คนดูทั้งห้อง) ใช้ทุกฉาก · ~~ผู้เล่นบนเวที / คนดู~~ เลิกใช้เป็นคำหลัก
- **Engine เดียว:** ตอนสำเร็จรูป = ตอนที่ทีมสร้างด้วย schema เดียวกับ Create Episode · login เฉพาะโฮสต์ (Google/guest) · ผู้เล่นเข้าด้วยรหัสห้อง ไม่ต้อง login
- **หลังเวที (Prep ~30 วิ):** ผู้เล่นอ่านภารกิจลับ · คนดูโยน/สร้างการ์ด · ระบบ pre-generate คำตอบตัวละครเพื่อซ่อน latency ของ AI
- **ตอนเดโมหลัก:** "ไฟล์งานกลุ่มหาย" (ศาลแก้ตัว) ต่อเนื่องทุกจอ · ตอนสารภาพรักเป็นตัวอย่างฉาก ใช้ Showtime template เดียวกัน
- **Showtime template เดียว:** HUD บน (โลโก้·ตอน·คนที่·ON AIR·แผงโฮสต์) · ตัวละคร 3 ตัว (กลางพูด) · bubble 2 ข้าง · คนดูพิมพ์สดซ้าย · caption กลาง · HUD ล่าง (ผู้เล่น+การ์ดคำ · มิเตอร์ 3 ค่า · ปุ่มคนต่อไป/โหวต)
- **จอใหม่:** Waiting Player, Submitted (มือถือ) · Host Panel (พัก S/M/F/R/K, คิวอนุมัติการ์ด, คนหลุด; เปิดด้วย P)
- **Flow มือถือ** — คนดู: Join → Waiting → Card Throw → Crowd Phone ⇄ Create Card → Vote → My Result · ผู้เล่น: Waiting Player → Card Pick → Recorder → Submitted → Vote

### 8.8 Content Pack & Per-Screen Blueprint จาก PO (เพิ่ม 2026-12-19 รอบ 3)

ที่มา: `Excuse-Podium-5Stages-And-Challenges.pdf`, `Excuse-Podium-User-Flow-Per-Screen.pdf` (@reigus.x)

- **5 ฉากหลัก · 33 สถานการณ์:** ห้องเรียน R301 (7) · หอพักยามดึก (7) · ดาดฟ้า & หมูกระทะ (7) · ออฟฟิศ & ลิฟต์ (6) · ท้องพระโรงแฟนตาซี (6) · แต่ละฉากมีตัวละคร AI 3 ตัว (ตัวหลัก TTS + 2 bubble) และการ์ดคำประจำฉาก
- **ฉากเดโมหลักเปลี่ยนจากศาล → ห้องเรียน R301** ("ไฟล์งานกลุ่มหาย" = สถานการณ์ 1 ของฉากห้องเรียน) · cast อ.เป๊ะ / กัปตันระเบิดมุก / เจ้าแม่หลังข่าว
- **Cast ฉาก 2–5:** ต้น / เจ / ส้มจี๊ด(แมว) · มายด์ / กาย / ปาล์ม · หัวหน้า HR / รุ่นพี่ตัวชง / ลูกค้า VIP · พระราชาเครายาว / นักเวทย์ร่วมตี้ / ลุงร้านจำนำ
- **คะแนนการ์ด:** ต้องพูด +3 · ห้ามพูด −3 · Challenge +100 จากคะแนนเต็ม 1000 (เลือก 1 ใน 3 ภายใน 5 วิ ไม่เลือกสุ่มให้) · ลูกขุนโยนได้ 2 ใบ/คน · จำเลยรับสูงสุด 2 ใบ · ทายผู้รอดถูก +300 · รางวัลลูกขุน Top 3 +300/+200/+100
- **Runoff** แสดงเมื่อ Top 2 คะแนน AI ห่าง < 3
- **จอมือถือที่เพิ่ม:** Predict Phone (J2), On Stage Player (D4), My Result Player (D5), My Result Jury (J5), Room Closed · Recorder Mic Blocked (fallback พิมพ์แทน)
- **ตอนจบ (H10):** เล่นรอบใหม่ (ห้องเดิม สุ่มจำเลยใหม่ ไม่ซ้ำ) · เปลี่ยนฉาก (ห้องเดิม) · จบโชว์ & ปิดห้อง (ล้าง session + จอขอบคุณบนมือถือ)
- **Flow มือถือ (แทน 8.7):** ลูกขุน: Join → Waiting → Card Throw → Predict → Crowd Phone ⇄ Create Card → Vote → My Result Jury → Room Closed · จำเลย: Waiting Player → Card Pick → Recorder (⇄ Mic Blocked) → Submitted → On Stage → My Result Player
- **Fallback:** เงียบครบ 15 วิ → ส่ง "(เงียบกริบ… ยืนยิ้มแห้งๆ หน้าเวที)" ให้ AI แซวต่อ · reconnect ภายใน 60 วิคืนที่นั่ง+คลิป · Host Panel S ข้าม / F คำตอบสำรอง / K จอดำ
