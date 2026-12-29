# Excuse Podium V3 — 10-Minute Cloud-First Presentation Guide & Q&A Cheat Sheet

**Deck:** `docs/demo/Excuse-Podium-V3-SDA-Slides.pdf` (16 pages: 10 Main Slides + 6 Q&A Appendices `A1–A6`)  
**Live Production:** `https://ep-web-766whykjgq-as.a.run.app` (GCP `asia-southeast1`, `v1.3.0`)  
**Public Repo:** `https://github.com/Faeif/excuse-podium`  
**Audience:** ผศ.ดร.พิชญา ตัณฑัยย์ · รศ.ดร.แสงสุรีย์ วสุพงศ์อัยยะ · ผศ.ดร.ปัญญยศ ฉายกาญจน์

---

## 10-Minute Speaking Script (เน้น Cloud Architecture, Scaling & Cost Algorithms 100%)

### Slide 1 — Opening Cover (`0:00 – 0:20`, 20 วิ)
- สวัสดีอาจารย์ครับ พวกเรากลุ่ม 4 แฮกกาตุ๋ยเทมเพลส วันนี้จะนำเสนอ **Excuse Podium V3** ในมุมมองของ **Cloud Architecture & Scaling Engineering** ครับ
- ตัวระบบ Deploy อยู่บน Google Cloud `asia-southeast1` เวอร์ชัน `v1.3.0` พร้อมเล่นจริงวันนี้

### Slide 2 — Platform Overview: 6 โหมดบนเอนจินเดียว (`0:20 – 1:15`, 55 วิ)
- แอปเราไม่ได้มีแค่โหมดปาร์ตี้ห้องเรียน แต่เป็น **แพลตฟอร์มความบันเทิง AI 6 โหมดบนสถาปัตยกรรมเดียวกัน**:
  1. **Party Classroom (3–64+ คน)** และ **Online/Duo (1v1/2v2):** เล่นสดพร้อมกันหลายจอ + AI 3 ตัวพากย์ → โจทย์คือ *Race Condition และ Real-Time Fan-out*
  2. **Solo Interactive (100+ ตอน):** นิยาย AI มีเสียงพากย์และเลือกสายเรื่อง → โจทย์คือ *คนเล่นพร้อมกันหลักพันและห้ามจ่ายค่าพากย์ TTS ซ้ำทุกครั้ง*
  3. **Creator Studio:** แต่งเรื่อง AI วาดรูป โคลนเสียง Soniox + เติมเหรียญ Stripe Live → โจทย์คือ *แยกโหลดหนักไม่ให้ดึงห้องสดช้า และเหรียญต้องไม่หาย*
  4. **Live Talk:** โทรคุยสด 2 ทางกับ AI ผ่าน LiveKit → โจทย์คือ *WebRTC แพงและตันที่ 100 คน*
  5. **Mega-Room (5,000+ ผู้ชม) + Multi-Language PWA (TH/EN):** โจทย์คือ *Redis Sharding/HLL และโหลดเว็บไวแม้เพิ่มหลายภาษา*

### Slide 3 — Complete Cloud Architecture (`1:15 – 2:15`, 1 นาที)
- ชี้จากซ้ายไปขวาในภาพเดียว (`arch-cloud-overview.svg`):
  - **ซ้าย:** ผู้เล่นทั้ง 6 โหมดเข้าผ่าน Multi-Mode PWA (`Lazy i18n 19 KB`, Web Push VAPID)
  - **กลาง (Google Cloud Core):**
    - `Cloud Run Web & API (0..20)` รองรับ `5,000` connections พร้อม `API_ROLE=realtime|studio`
    - `Cloud Storage (GCS)` รับอัปโหลดตรงด้วย Signed PUT 1 MB และเก็บ Solo Voice/Art Cache (`$0` replay)
    - `Cloud Pub/Sub (Private OIDC)` คิว Async ปลุก `ep-worker-http (0..20)` ที่รัน `ThreadPool` (3× LLM + 3× TTS) + `ProcessPool` (Thai NLP หนี GIL) รองรับ 80 เทิร์นพร้อมกัน
    - `Cloud Build + Migrate Job (26 SQL) + Secret Manager + Cloud Functions Gen 2 (ops-fn v3)` + `Terraform 95+`
  - **ขวา:** `Upstash Redis` (Lua/SSE/HLL), `Neon PG 16` (PgBouncer/FORCE RLS/Outbox/MetricsBuffer), `OpenRouter + Soniox`, `LiveKit + Stripe Live`

### Slide 4 — Why Each Cloud Service & บริหารเครดิต $300 (`2:15 – 3:15`, 1 นาที)
- เราเลือกบริการ Cloud จาก Workload จริงเพื่อยืดเครดิต **$300 GCP** ให้รันจริงได้ยาวหลายเดือน:
  - **Cloud Run `0..20`** แทน GKE/VM 24 ชม. → `$0` ตอนว่าง + ใช้ Built-in GFE HTTPS ฟรี (ประหยัดค่า LB คงที่ ~฿630/ด. แต่เตรียม `enable_cloud_lb` ใน Terraform ไว้เปิด Cloud CDN/Armor ได้ทันที)
  - **Pub/Sub Private OIDC + Worker `0..20`:** แยกงาน AI burst ออกเป็น Async มี Retry/DLQ `5×`
  - **Portable Hybrid Data Tier (Upstash + Neon):** ใช้โปรโตคอลมาตรฐานสลับกลับ Cloud SQL/Memorystore ได้ผ่าน env โดยไม่แก้โค้ด แต่ไม่เสียค่า Cloud SQL คงที่ ~฿2,100+/ด.

### Slide 5 — Deep Dive #1: 4 เสาการ Scale (`3:15 – 4:35`, 1 นาที 20 วิ)
- ชี้ 4 กล่องบน `arch-scale-techniques.svg` (เทียบแบบเดิม → แบบใหม่):
  1. **Compute:** Stateless Edge `0..20` + `API_ROLE` split + Pub/Sub OIDC Worker `0..20` (สเกลจริง `0→7` ใน `<9s`)
  2. **Redis:** 1-RTT `EVALSHA` Lua (-85–95% คำสั่ง), 1-Sub SSE Fan-out, `roomShardRouter` + HyperLogLog (`O(1)` RAM)
  3. **PostgreSQL:** PgBouncer Pooling + Write-Behind `metricsBuffer` (รวม Batch ก่อนลง DB) + Transactional Outbox (026) + `FORCE RLS` (26)
  4. **Storage & i18n:** GCS Direct Signed PUT (ไม่กิน RAM API) + Solo Content-Addressed Cache (`$0` replay) + Lazy i18n (`19 KB` gz/ภาษา)

### Slide 6 — Deep Dive #2: เทียบแบบเดิม vs เทคนิค Staff SWE (`4:35 – 5:45`, 1 นาที 10 วิ)
- ย้ำความต่างที่เป็นตัวเลขจริงให้เห็นชัด:
  - **1-RTT Lua:** ยุบ 6–10 RTT เหลือ 1 → ลดคำสั่ง Redis 85–95%, Race Condition `0%`
  - **1-Sub SSE:** จาก `O(users)` เหลือ `O(instances)` → k6 `534 VU` `0.00% 5xx`
  - **HLL + Sharding:** นับผู้ชม 5,000+ ด้วย RAM คงที่ `O(1)` ไม่ดึงห้องเวทีหน่วง
  - **Outbox + `metricsBuffer`:** ลด Write IOPS + การันตีเหรียญ/Stripe ไม่หาย 100%
  - **GCS Cache + Lazy i18n:** Solo เล่นซ้ำจ่าย AI `$0`, เพิ่มภาษากี่ภาษาเว็บก็ยังโหลดไว `19 KB`

### Slide 7 — Deep Dive #3: Discord-Stage & Cost Algorithms (`5:45 – 6:55`, 1 นาที 10 วิ)
- ชี้ซ้าย (**Discord-Stage Algorithm** ใน `discordStage.ts`):
  - คนพูด/AI หรือห้อง `≤50` คน → ใช้ **LiveKit WebRTC SFU (`<300ms`)**
  - ผู้ฟังที่เกิน `50` คน (51→10,000+) → สลับอัตโนมัติเป็น **LL-HLS ผ่าน CDN** → ทะลุเพดาน WebRTC 100 คน และ **ลดค่า Bandwidth ลง ~20 เท่า (~95%)** พร้อม `liveMeterLease` กันค้างสาย
- ชี้ขวา (**4-Tier Cost Funnel `T0→T3`**):
  - `T0` กฎเกม/FSM/Thai NLP รันในโค้ด (`$0`) → `T1` GCS Cache Solo (`$0` เล่นซ้ำ) → `T2` Flash-Lite ขนาน + Circuit Breaker (`-70%`) → `T3` Serverless `$0` Idle + FinOps Fn

### Slide 8 — Live Production Demo (`6:55 – 8:30`, 1 นาที 35 วิ)
- เชิญอาจารย์/เพื่อนสแกน QR จริงบนจอ (`ep-web-766whykjgq-as.a.run.app`)
- โชว์สั้นๆ ให้เห็นครบ: Solo 100+ ตอน (เสียงจาก GCS Cache), สลับภาษา TH/EN (`19 KB`), Party/Studio บน Prod จริง

### Slide 9 — Next-Stage Scale Roadmap: 10K → 100K+ (`8:30 – 9:30`, 1 นาที)
- ถ้าคนใช้โตขึ้น 10×–100× เราต่อยอดได้ทันทีโดย **ไม่ต้องรื้อโค้ด**:
  - **Stage 2 (10K+):** เปิด Terraform `enable_cloud_lb` (Cloud CDN + Cloud Armor) หรือ Cloudflare+R2 (`$0` Egress), แยก Deploy `ep-api-realtime` vs `ep-api-studio`, เปิด Multi-Cell Sharded Redis + PG Read Replicas, ขยายโควตา vCPU หรือเปิด Hybrid K3s+KEDA เมื่อเกิน 300–500 ห้อง/วัน, ต่อ LiveKit Egress → LL-HLS CDN + OpenTelemetry Traces
  - **Stage 3 (100K+ Global):** Multi-Region Cloud Run + Geo-Sharded Redis Cells + BigQuery Analytics จาก Outbox + SLO Burn-Rate Auto-Rollback

### Slide 10 — Summary (`9:30 – 10:00`, 30 วิ)
- สรุปครบ 3 แกนรายวิชา 240-229: **Cloud Technology · Operating Systems · Computer Architecture** แล้วเปิดรับคำถาม Q&A ครับ

---

## Q&A Cheat Sheet (เปิด Appendix หน้า A1–A6 ตามคำถามอาจารย์)

| ถ้าอาจารย์ถามว่า... | เปิดหน้า | คำตอบสั้นและคม |
| :--- | :---: | :--- |
| "พิสูจน์ยังไงว่า Auto-Scale และรับโหลดได้จริง?" | **A1** | ยิง 16 Pub/Sub turns พร้อมกันบน Prod → `ep-worker-http` สเกลจริง **0→7 เครื่องใน `<9s`** (`16/16 HTTP 204`, GCS `200 OK`) + k6 **534 VU `0.00% 5xx`**, Burst p95 `368.6 ms` |
| "Deploy ยังไงให้เว็บไม่ล่มและมี Alert ไหม?" | **A2** | Cloud Build 2nd-Gen: Build Alpine → Trivy `0/0` → Auto-Migrate Job (26 SQL) → Canary Gate ตรวจ `/readyz` ก่อนสลับทราฟฟิก 100% + Discord Ops 3 ช่อง (`#critical`, `#deploys`, `#trust`) |
| "ความปลอดภัย / Prompt Injection / แยกข้อมูลผู้ใช้ทำยังไง?" | **A3** | ป้องกัน 5 ชั้น (HMAC → Nonce XML Tag → Clamp `[-30,+30]` → PG Filter → 24h TTL) + CI Gate บังคับ **`FORCE RLS` ครบ 26 migrations** + Worker ล็อก Private OIDC (`403`) |
| "เมื่อไหร่ควรเลิกใช้ Serverless แล้วไปเปิด VM/Proxmox เอง?" | **A4** | คำนวณ Break-Even อยู่ที่ **~300–500 ห้อง/วัน** ต่ำกว่านั้น Serverless (`$0` Idle) ถูกกว่าชัดเจน; เกินกว่านั้นเปิด Hybrid K3s+KEDA (YAML พร้อมแล้วใน `infra/k3s/`) |
| "ตอนทำจริงบน GCP เจอปัญหาเทคนิคอะไรที่ยากสุด?" | **A5** | เจอ gVisor Netstack บน Cloud Run ทำแพ็กเก็ต Redis 5.7 KB ผ่าน Tailscale หลุด `0/20` (IPv6 MTU 1360) แต่เพราะเราออกแบบ Data Layer เป็นมาตรฐาน จึงสลับไป Upstash+Neon ผ่าน env ได้โดยไม่แก้โค้ด |
| "ครอบคลุมเกณฑ์รายวิชา 240-229 หมวดไหนบ้าง?" | **A6** | ครบทั้ง 6 หมวด (**26/27** รายการในตาราง Sec02 — เว้นเฉพาะ `IoTs` ตามความจริง) รวม **3-Layer DR Snapshots** (Cross-Provider DB Snapshot ลง Write-Only GCS + `story-voices` Object Versioning + Pre-Rollout Pub/Sub Snapshot) |
