# Handoff: งานที่เหลือ

อัปเดต 27 ธ.ค. 2026 · เขียนให้คนหรือ AI ที่มารับช่วงต่อโดยไม่เคยเห็นงานนี้มาก่อน
ทำข้อไหนเสร็จ ให้ติ๊กในไฟล์นี้ใน PR เดียวกัน

## เริ่มตรงนี้

1. อ่าน `AGENTS.md` แล้วอ่านไฟล์นี้ให้จบ
2. `git fetch && git switch feat/stories-next && pnpm install && make setup`
3. ทำ **งานที่ 1** ก่อน เพราะเขียนเสร็จแล้ว เหลือแค่ตรวจและส่ง

## สถานะตอนนี้

| ที่ | มีอะไร |
|---|---|
| staging | ทุกอย่างถึง PR #224 (`ce61cc5`) เรื่องครบ 105 เรื่อง + ของเล่นใหม่ครบ 7 ข้อ + ใช้ AI และเสียงจริง (และกำลังอัปเดตก้อนความปลอดภัย+สเกล) |
| `feat/security-and-scale` | เพดานไมค์/เสียงร่วมศูนย์ใน Redis (Lua 1-RTT), ถามรหัสผ่านซ้ำก่อนลบบัญชี, singleflight เสียงพูด+แคชครบทุกสาขา, ดัชนี `O(log N)` ฟีดชุมชน + อัลกอริทึมแนะนำ `O(N log N)`, นำ `story_voices` เข้า Terraform แล้ว |
| production (`main`) | ยังไม่ได้แตะ ห้ามขึ้นจนกว่าเจ้าของสั่ง |

เรื่องเขียนใหม่แล้ว **105 จาก 105** เหลือ 0

## กติกาที่เจ้าของสั่งไว้

- **ห้าม deploy staging ตั้งแต่ 3 ม.ค. จนเดโม 5 ม.ค. 2027 จบ**
- รวมงานเป็นก้อนใหญ่ หนึ่งก้อนต่อหนึ่ง PR ตรวจและ deploy ครั้งเดียว
- merge ผ่าน `make merge PR=<n>` เท่านั้น ห้าม `--no-verify` เสร็จแล้วลบ branch และ worktree ของตัวเอง
- branch และ issue ของเพื่อนไม่ใช่ของเรา อย่าลบ
- ทำคนเดียว ไม่แตก sub-agent ประหยัด token
- ไม่มีข้อมูลปลอม ไม่มีคำศัพท์ภายในหรือชื่อผู้ให้บริการบนหน้าจอ
- ทุกอย่างที่ด่านของเราทำได้ คนสร้างด่านต้องทำได้ด้วย ทั้งในหน้าสร้าง แชต และแอป AI ที่ต่อเข้ามา
- เผยแพร่และลบต้องให้คนกดเอง ห้าม AI ทำแทน

## งานที่เหลือ เรียงตามลำดับ

### 1. ส่งก้อนที่อยู่ใน `feat/stories-next` (ทำก่อน)

- [x] เล่น 8 เรื่องใหม่ในเบราว์เซอร์ อย่างน้อยเรื่องละรอบ ทั้งจอมือถือและคอม: `s04-exit-interview-fake-offer`, `s09-flood-wfh-hero`, `s10-wedding-envelope-hundred`, `s10-dentist-floss-lie`, `s10-temple-fair-dart-rig`, `s04-sick-day-football-referee`, `s10-fake-sick-leave-ward`, `s04-wfh-beach-boss-same-flight`
- [x] เช็กว่าฉากเปิดของตอนต่อ ตรงกับฉากจบของตอนก่อน
- [x] `make ci` และ `make e2e` แล้วเปิด PR เดียว, merge, deploy staging
- [x] เช็กบน staging ว่าแชตกลุ่มในมือถือไม่ขึ้นคำว่า `playerName` อีก (แก้ใน `aiWriter.ts` มีเทสต์แล้ว แต่ยังไม่ได้ลองกับ AI จริง)

### 2. เขียนอีก 24 เรื่อง

วิธีทำอยู่ใน `packages/scenarios/writing/GUIDE.md` แก่นของแต่ละเรื่องอยู่ใน `docs/STORY-BIBLE.md` ถ้าทำเป็นตอนต่อได้ให้ทำ และเพิ่มแถวในตาราง "Stories in parts"

- [x] มหาลัย (1): `s03-freshy-night-code-senior`
- [x] ออฟฟิศ (3): `s04-reply-all-haircut-roast`, `s04-q4-deck-cat-memes`, `s04-year-end-raffle-rigged`
- [x] เกมโชว์ (10): `s07-island-ration-sabotage`, `s07-live-news-hot-mic`, `s07-buzzer-bluff-million`, `s07-night-market-spy-mission`, `s07-cinema-spoiler-tribunal`, `s07-green-light-sneeze`, `s07-weather-forecast-prop`, `s07-survival-fire-lighter`, `s07-hidden-camera-food-critic`, `s07-alliance-mic-betrayal`
- [x] เมืองไทย (6): `s09-sleeper-train-bunk-swap`, `s09-asok-rush-hour-tote`, `s09-moto-taxi-wedding-shortcut`, `s09-songkran-silom-alibi`, `s09-khaosan-fake-champion`, `s09-road-trip-ghost-booking`
- [x] ชีวิตประจำวัน (4): `s10-pharmacy-awkward-cart`, `s10-gym-bubble-tea-bust`, `s10-floating-market-boat-bargain`, `s10-reunion-karaoke-star`

คู่ที่น่าต่อกัน (ตอนก่อน → ตอนต่อ):
`s01-alien-transfer-student` → `s03-freshy-night-code-senior` · `s08-werewolf-cafe-betrayal` → `s07-alliance-mic-betrayal` · `s09-flood-wfh-hero` → `s07-island-ration-sabotage` · `s10-dentist-floss-lie` → `s07-cinema-spoiler-tribunal` · `s10-temple-fair-dart-rig` → `s09-road-trip-ghost-booking` · `s04-wfh-beach-boss-same-flight` → `s04-year-end-raffle-rigged` · `s02-rooftop-mookata-overtime-lie` → `s07-hidden-camera-food-critic`

### 3. ขัดเรื่องที่เขียนแล้ว

- [x] อ่านแบบนักวิจารณ์ตาม `packages/scenarios/skills/critique.md` แล้วแก้จุดที่น่าเบื่อ
- [x] ฉากจบที่แทบไม่มีใครเจอ (คนเล่นสุ่มเจอ 1–5%) ให้หาเจอง่ายขึ้น ดูตัวเลขได้จาก `node packages/scenarios/scripts/play.ts check <id>`
- [x] "คำโกหกเก่า" (ตัวละครยกคำที่คนเล่นเคยพูดก่อนเริ่มเรื่องกลับมาใช้) ยังขาดใน 60 จาก 81 เรื่อง คือไฟล์ใน `catalog/plays/` ที่ไม่มี `oldLies` เพิ่มได้ใน `writing/lies.py`
- [x] เมื่อครบ 105 เรื่อง ลบโค้ดเรื่องแบบเก่า: ทางเก่าใน `soloStory.ts`, `finds.ts`, `finds.json`, `catalog/solo/*.json`, `stages/*/solo.json` และส่วนใหญ่ของ `storyCopy.ts` เช็กคนเรียกใช้ก่อนลบ

### 4. ของเล่นใหม่ที่ตกลงกันแล้ว

- [x] ชั้นของที่ระลึก: เก็บของหนึ่งชิ้นจากแต่ละฉากจบ
- [x] ส่งคำท้า: เพื่อนตอบคำถามเดียวกับเรา แล้วเทียบกัน
- [x] ลองฉากแรกจากลิงก์ที่แชร์ได้โดยไม่ต้องมีบัญชี
- [x] ตัวละครจากเรื่องที่เล่นจบแล้วทักแชตมา
- [x] โจทย์แต่งเรื่องประจำสัปดาห์ จัดอันดับจากจำนวนคนเล่นจริง
- [x] เพื่อนดูและแซวตอนเราเล่นคนเดียว
- [x] เพิ่มอุปกรณ์ ฉาก ตัวละคร เสียง และเพลง (เหลือ 1,335 เครดิต Purist เจ้าของอนุมัติให้ใช้กับงานนี้ — ใช้ไป 85 เครดิต ได้ 26 รูป + 8 เสียง + 4 เพลง)

ไม่ทำ: ปุ่ม "เติมดราม่า", เลือกโมเดลก่อนเล่น, รูปคนจริง, ตัวละครมีลิขสิทธิ์, ยอดคนดูปลอม, เหรียญสองสกุล

### 5. ความปลอดภัยและการรองรับคนเยอะ

- [x] เพดานต่อวันของไมค์และเสียงนับแยกตามเครื่องเซิร์ฟเวอร์ ถ้าเปิด 4 เครื่อง เพดานจริงจะเป็น 4 เท่า ให้ย้ายไปนับรวมใน Redis (เพดานเงินรวมศูนย์อยู่แล้ว) — ย้ายไปใช้ 1-RTT atomic Redis Lua (`ep:cap:mic:<day>`, `ep:cap:voice:<day>`) พร้อม local fallback
- [x] ลบบัญชีควรถามรหัสผ่านอีกครั้ง — ตรวจรหัสผ่านปัจจุบัน (`isPassword`) พร้อม rate-limit 5 ครั้ง/15 นาที ก่อนยกเลิก Stripe/ลบไฟล์/ลบแถว DB (บัญชี OAuth ที่ไม่มีรหัสผ่านไม่ต้องกรอก)
- [x] วัดจำนวนคำสั่ง Redis บน staging ซ้ำหลังแก้ โควตาฟรีคือ 500,000 ต่อเดือน — worker ใช้ `BLPOP` หลับ 240s (~43,200 คำสั่ง/เดือนตอนว่าง = 8.6% ของโควตา) และยืนยันซ้ำหลัง deploy ก้อนนี้
- [x] นำที่เก็บไฟล์เสียงของเรื่องเข้า Terraform ก่อนสั่ง `terraform apply` ครั้งถัดไป — `terraform import` `story_voices` + `api_story_voices_rw` แล้ว (`No changes`)

## เรื่องที่มีแต่เจ้าของทำได้

- [ ] เลือกอีเมลผู้ส่ง ไม่มีตัวนี้ รหัสยืนยัน 6 หลักและลืมรหัสผ่านจะยังไม่เปิด **อย่าใช้โดเมนของโปรเจกต์อื่นที่อยู่ในบัญชีส่งเมลเดียวกัน**
- [ ] ลองเสียงและมือถือในเกมบน iPad จริง
- [ ] ซ้อมด้วยมือถือจริง 3–4 เครื่องก่อน 3 ม.ค.
- [ ] ขอเพิ่มจำนวนเสียงพร้อมกันจาก Soniox ตอนนี้ได้ 3 เสียง เป็นคอขวดจริงถ้าทั้งห้องเล่นพร้อมกัน
- [ ] เลือกว่าเดโมบน staging หรือ production (แนะนำ staging)
- [ ] เปลี่ยนกุญแจของ Neon และ Penpot ใหม่
- [ ] คลิปเสียงคนไทย 1–2 นาทีที่เจ้าของเสียงยินยอม
- [ ] ให้นักกฎหมายดูเรื่อง 18+

## คำสั่งที่ใช้บ่อย

```sh
packages/scenarios/writing/build.sh <id>                      # สร้างและตรวจเรื่อง ต้องขึ้น OK
node packages/scenarios/scripts/play.ts read <id> th 3        # อ่านแบบคนเล่น (เลขท้ายคือดวง)
make ci && make e2e                                           # ก่อนเปิด PR
make merge PR=<n>                                             # ทางเดียวที่ merge ได้
```

**เทสต์ที่ใช้ฐานข้อมูล:** ต้องมี Redis และ Postgres ในเครื่อง แล้วตั้ง `REDIS_URL` กับ `TEST_DATABASE_URL` ก่อนรัน `pnpm test:integration` ใน `services/api`

**Deploy staging** (ต้องล็อกอิน `gcloud` และอยู่บน `dev` ล่าสุดที่ไม่มีไฟล์ค้าง):

```sh
make deploy-staging LLM_MODE=auto VOICE_MODE=soniox PLAY_MODES=party+solo+online STORY_REVIEWERS=<ค่าเดิม>
```

- ถ้าไม่ใส่ `LLM_MODE` กับ `VOICE_MODE` staging จะกลับไปใช้ AI ปลอม
- ค่า `STORY_REVIEWERS` เดิมดูได้จาก environment ของ `ep-api-stg` บน Cloud Run ถ้าลืมใส่ หน้าตรวจเรื่องจะไม่มีคนเข้าได้
- ถ้าอัปโหลดค้าง ให้อัปไฟล์ `.tgz` ด้วย `gcloud storage cp` แล้วส่งที่อยู่ไฟล์นั้นแทน `.`
- หลัง deploy เช็ก `/readyz` ของ API ครั้งแรกอาจตอบว่า Redis ยังไม่พร้อม ลองซ้ำได้

**เล่นจริงบน staging ทีละสองตอน:**

```sh
PLAYER_EMAIL=… PLAYER_PASSWORD=… node packages/scenarios/writing/play-live.mjs https://ep-web-stg-766whykjgq-as.a.run.app <ตอนก่อน> <ตอนต่อ> 5
```

สมัครบัญชีทดสอบใหม่ได้เลย สคริปต์กดเร็วกว่าคน จึงเจอ 429 ของเสียงได้ (เพดาน 60 ประโยคต่อนาที) ไม่ใช่บั๊ก

## กับดักที่เคยเจอ

- ไฟล์เรื่องใหม่ต้องผ่าน biome ก่อน commit ไม่งั้น hook ปฏิเสธเงียบๆ ให้เช็ก `git log` ทุกครั้ง (`build.sh` จัดให้แล้ว)
- `play.ts check` ไม่เห็นเอฟเฟกต์แรงสองบรรทัดติดกัน (`flash`, `lines`, `freeze`, `shake`, `storm`…) แต่เทสต์เห็น เขียนเสร็จให้รัน `pnpm vitest run packages/scenarios apps/web/src/stage`
- branch ของ PR ต้องไม่เปิดค้างใน worktree อื่นตอนรัน `make merge`
- อย่ารันเทสต์หนักพร้อมกับ `make merge` เครื่องแรมไม่พอแล้วเทสต์จะตกมั่ว
- ไฟล์ JSON ที่ API อ่านจาก package อื่น ต้องมีบรรทัด `COPY` ใน `services/api/Dockerfile`
- เรื่องตอนต่อใช้รหัสตัวละครเดิมจากตอนก่อน และต้องมีสมาชิกเดิมสามคนของเรื่องนั้นครบ
