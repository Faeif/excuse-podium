# Show Script & Q&A Guide — Excuse Podium V3 (10 + 5 Min @ Room R301, 5 Jan 2027)

> **Target Pacing:** จบการพูดที่ `9:20–9:30` (เหลือเวลาสำรอง 30–40 วินาทีก่อนครบ 10:00) · **Q&A:** `5:00` (ใช้ Appendix A1–A5)
> **Pre-Show (T-5 min):** เปิด Chrome เต็มจอ (`?host=1`), กด `P` ตรวจ `/readyz`, กด `U` ปลดล็อกเสียง, เปิดแท็บ Cloud Monitoring และ Discord เตรียมไว้ด้านหลังสำหรับ Q&A

## 1. Minute-by-Minute 10:00 Speaker Runbook (10 Main Slides)

| Time | Slide | Topic | Talking Points (เล่าเรื่องจากภาพ — ไม่อ่านตามสไลด์) |
| :--- | :---: | :--- | :--- |
| **0:00–0:50** | S1–S2 | **Problem & Concept** | แนะนำกลุ่มและเชิญเพื่อนทั้งห้องสแกน QR มุมขวาบนรอไว้ตั้งแต่ต้น สรุป 3 ข้อจำกัดของ AI Roleplay ในห้อง 30 คน (ความหน่วง 8–15 วิ, Race Condition + Prompt Injection, งบคลาวด์ไม่เกิน 1,000 บาท) และแนวคิด Dual-Screen |
| **0:50–1:40** | S3 | **Software & Engines (View 1)** | ไล่ทั้ง Repo ซ้าย→ขวา: Clients (`ShowtimeStage / WebAudio BGM` + `Mobile Recorder/STT`) → API Edge (`Hono Room Lua + SSE + Better Auth/HMAC` + Extension `LiveKit / Voice Clone / Stripe`) → Python AI & Voice Engine (`FSM Ticker → Director/Memory → 3x LLM → Guard/Scoring → 1x Lead TTS` + `LiveKit Agent`) → Data & Ops + แถบฐาน `packages/*` (`Zod ↔ Pydantic`, Scenarios, 11-Gate CI) |
| **1:40–2:20** | S4 | **Hybrid Cloud (View 2)** | ชี้ตำแหน่งวางเครื่องและขอบเขตเครือข่าย: Room R301 → GCP `asia-southeast1` (`Cloud Run GFE` + `GCS Direct Signed PUT 24h` + `Pub/Sub Ops Fn`) → Managed State SG (`Upstash Redis TLS <10ms` + `Neon PG 16`) ← Proxmox VE Private (`K3s Worker HPA` เชื่อมต่อขาออกทางเดียว 0 Inbound Port + `Local PG vzdump DR`) |
| **2:20–3:00** | S5 | **Pipeline & Concurrency** | อธิบาย 2 กลไก: (บน) ซ่อนเวลาประมวลผล AI ~3.7 วิ ไว้ใต้คลิปเสียงย้อนหลัง 15 วิ จนไม่เกิดช่วงรอ + พากย์ตัวเอก 1 ตัวลดค่า TTS 67%; (ล่าง) แยก `ThreadPool` (I/O 3 LLM ขนาน) ออกจาก `ProcessPool` (CPU ตัดคำไทย/คะแนน หนี Python GIL) พร้อม Redis Lua Lock & ZSET Timer |
| **3:00–6:00** | S6 → **LIVE** | **Live Demo (R301)** | สลับจอ Chrome ที่เพื่อนสแกนครบแล้ว → ล็อกห้อง (อาสาสมัคร 2 + อาสาสด 1) → ลูกขุนโยนการ์ดป่วน 15 วิ → จำเลยอัดเสียง/พิมพ์ 15 วิ → Replay เสียงจริง + AI 3 ตัวตัดสินทันที → โหวต & Leaderboard *(แผนลดระดับ: พิมพ์แทน / ปุ่ม `S, F, M, K` / วิดีโอสำรอง)* |
| **6:00–6:50** | S7 | **Cloud Benchmark** | เล่าผลทดลองจริงบน GCP Cloud Run `asia-southeast1`: ทำไม PG `<200 B` ผ่าน `20/20` (`p95=83–103ms`) แต่ Redis `INFO 5,726 B` ล้มเหลว `0/20` จาก gVisor `magicsock` rebind ทุก 22 วิ + IPv6 MTU 1360 → สลับสู่ Managed Datastores ผ่าน `.env` โดยไม่แก้ซอร์สโค้ด |
| **6:50–7:40** | S8 | **Security & Load** | ชี้เส้นทางป้องกัน 5 ชั้น (`Edge Auth → Nonce Guard → Score Clamp [-30,+30] → Output Filter → 24h Delete`) คู่กับแผนโหลด k6 200 VU (`p95 < 500ms`, 0% Lock Race, CI 11/12 ด่าน) |
| **7:40–8:35** | S9 | **Cost & Break-Even** | อธิบายเส้นกราฟจุดคุ้มทุน: ช่วง `<50` ห้อง/วัน Serverless ชนะ (`~฿0–300/ด.`), พอเกิน `300–500` ห้อง/วัน On-Prem Proxmox คุ้มกว่า · ชี้แจงตรงๆ เรื่อง GCE Nested VM (Auto-Stop 22:00 + ฿1,000 Shutdown) และการปิด External Cloud LB (`~฿630/ด.`) |
| **8:35–9:30** | S10 | **3-Lens Summary** | สรุปครบ 3 แกนของวิชา 240-229 SDA (`Cloud Technology · Operating Systems · Computer Architecture`) ปิดจบคมๆ เปิดรับคำถาม 5 นาที |

## 2. Q&A 5-Minute Reference (Jump to Appendix A1–A5)

| ประเด็นคำถามที่อาจถูกถาม | Appendix | แนวทางตอบกระชับ 20–30 วิ |
| :--- | :---: | :--- |
| **ทำไมใช้ Hybrid Proxmox ไม่ใช้ Serverless ล้วน?** *(อ.พิชญา)* | **A1 / S9** | ช่วงคนน้อย Serverless ถูกกว่าจริง แต่เมื่อโหลดโตเกิน 300–500 ห้อง/วัน ค่า Managed SQL/Redis พุ่งไป ฿8k–20k/ด. ส่วน On-Prem Proxmox คงที่ ~฿1.5–3.5k/ด. เราจึงออกแบบให้สลับผ่าน `.env` ได้โดยไม่แก้โค้ด |
| **ทำไมไม่เปิด External Cloud LB ตลอด?** *(อ.พิชญา)* | **A1 / S9** | Cloud Run มี Google Front End (GFE) HTTPS LB ฟรีอยู่แล้ว External GLB คิดค่าคงที่ ~฿630/ด. จึงผูก Terraform flag `enable_cloud_lb` ปิดไว้ช่วงพัฒนาและเปิดเฉพาะเมื่อต้องการ Same-Origin หรือ WAF |
| **ข้อความ 600 ตัวอักษร ทำไมต้องแยก ProcessPool?** *(อ.แสงสุรีย์)* | **A2** | ยอมรับตรงๆ ว่า 1 ห้องเดี่ยว IPC ~1–2ms ใกล้เคียงรันตรง แต่ถูกซ่อนหลังเวลา LLM 2 วิอยู่แล้ว และช่วยป้องกัน CPU-bound Thai segmentation แย่ง Python GIL เมื่อหลายสิบห้องจบพร้อมกัน |
| **ถ้า LLM ล่มหรือช้าระหว่างเล่นจะทำอย่างไร?** *(อ.ปัญญยศ)* | **A3 / S5** | มี Failover ข้ามค่าย 4 ชั้น (OpenRouter Gemini → Claude Haiku → Google Direct → บทพูดสำรอง) พร้อมเส้นตายร่วม 4.5 วิ และ TTS 4.0 วิ จึงไม่เกินหน้าต่าง Replay 15 วิ |
| **ป้องกัน Prompt Injection จากไมค์สาธารณะอย่างไร?** | **S8 / A3** | แยกข้อความผู้เล่นเป็นข้อมูลใน XML Nonce tag + บังคับ JSON Schema ปิด Tool Calling + โค้ด Python clamp คะแนน `[-30,+30]` และตรวจการ์ดเองทั้งหมด พร้อมหัก `-3.0` เมื่อเจอรูปแบบโจมตี |
| **ฟีเจอร์เสริมอย่าง LiveKit / Voice Cloning / Stripe ทำงานจริงไหม?** | **A4 / S3** | เขียนโค้ดเชื่อม API จริงพร้อมเทสต์ (LiveKit `stt-rt-v6` Outbound WSS, Soniox Clone พร้อม Consent Gate + คืนเหรียญ, Stripe PromptPay + Webhook Idempotency) แต่แยกควบคุมด้วย Feature Flags เพื่อไม่ให้รบกวนเสถียรภาพรอบเดโมห้องเรียน |
| **ระบบตรงเกณฑ์รายวิชา Cat I–VI ครบตรงไหนบ้าง?** | **A5** | เปิดตาราง A5 ชี้องค์ประกอบจริงครบทั้ง 6 หมวด พร้อมกำหนดการเก็บผลทดสอบ Production 30–31 ธ.ค. |
