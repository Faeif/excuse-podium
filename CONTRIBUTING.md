# ทำงานเป็นทีม — Excuse Podium V3

กติกาสั้นๆ ที่ทำให้ 3 คนทำงานพร้อมกันได้ไม่ชนกัน และทุกคนเข้าใจโค้ดทั้งโปรเจกต์ตอนสอบ

## เริ่มครั้งแรก

```bash
git clone git@github.com:Faeif/excuse-podium.git && cd excuse-podium
make setup        # ตรวจเครื่องมือ (node/pnpm/gitleaks/gh) + ลง deps + hooks + Chromium
make ci           # ต้องเขียวก่อนเริ่มงาน
make dev          # เปิด Postgres + Redis (compose.yaml) และ web dev server
```

## รอบการทำงาน 1 งาน

1. ดึงล่าสุด: `git switch dev && git pull`
2. แตก branch: `git switch -c feat/<area>-<slug>` เช่น `feat/web-lobby`, `fix/api-join-429`
3. ทำงานเป็นชิ้นเล็ก commit บ่อย (ไม่บังคับรูปแบบข้อความ commit ระหว่างทาง เพราะตอน merge จะ squash ใช้ชื่อ PR แทน)
4. `git push -u origin HEAD` → hook รัน fast check (`biome` + `no-hardcode` + `typecheck` + `vitest` ~2 วิ)
   - ถ้างอกหน้าจอใหม่หรือแก้ layout ใหญ่: แนะนำแนบภาพจาก `make shots` ลง PR (ไม่ต้องทำกับ bugfix/refactor เล็ก)
5. เปิด PR เข้า `dev` ด้วย `gh pr create --base dev` **ชื่อ PR ต้องเป็น conventional commit** (`feat(web): ...`) เพราะจะกลายเป็น squash commit message
6. ขอ review ตาม 2 tier ด้านล่าง
7. merge ด้วย `make merge PR=<เลข>` เท่านั้น (ห้ามกดปุ่ม Merge บนเว็บ) สคริปต์จะ:
   - เช็ก `latestReviews` (บล็อกถ้ามี `CHANGES_REQUESTED`)
   - ทดสอบบนโค้ดที่ merge กับ `origin/dev` ล่าสุดจริง
   - รัน local CI (รัน Playwright E2E เฉพาะเมื่อแก้ `apps/web/`, `packages/` หรือ `services/`)
   - แจ้งเตือน `pnpm audit` แบบ advisory (ไม่บล็อก merge ถ้าเน็ตมอหลุด)
   - squash-merge + ลบ branch ทั้งในเครื่องและบน GitHub · เครื่องคนอื่นรัน `git fetch --prune`

**ขนาด PR:** เป้า < 400 บรรทัดที่แก้ (ไม่นับไฟล์ generate/รูป) ใหญ่กว่านั้นให้แตก PR

## Review tiers (2 ระดับ — คำนวณโดย `scripts/pr-tier.mjs`)

| Tier  | ไฟล์ที่แก้                                                                                                                                                  | ต้องมี                                                                |
| :---: | :------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------ |
| **A** | docs, `*.md`, เนื้อหาฉาก/การ์ด, i18n, รูป/tokens, และ UI แยกส่วนใน `apps/web/` หรือไฟล์ test                                                                   | local CI (+ E2E ถ้าแตะ web/packages) ผ่าน → merge เองได้ (แปะลิงก์ในแชท) |
| **B** | `packages/contracts`, `services/`, `rules.json`, auth/scoring/FSM/prompts, migrations, infra, CI/hooks, `package.json`, `SECURITY.md`, หรือ `dev → main` | + เพื่อน 1 คน approve (`latestReviews`)                               |

GitHub ไม่ยอมให้คนเปิด PR approve PR ตัวเอง และ `make merge` ไม่นับ review ของคนเปิด PR

## คนรีวิวทำอะไร (≤ 15 นาที)

- อ่าน "ทำไม" ใน PR ก่อนอ่านโค้ด เข้าใจไหมว่าแก้ปัญหาอะไร
- ถามได้ทุกอย่างที่ไม่เข้าใจ คนเปิด PR ต้องอธิบายได้ทุกบรรทัด (ถ้าตอบไม่ได้ = ยังไม่พร้อม merge)
- คอมเมนต์แบบ `nit:` = ไม่บังคับแก้, `blocking:` = ต้องแก้ก่อน merge
- Approve เมื่อ: เข้าใจ, ทดสอบมีและผ่าน, ไม่มี `blocking:` ค้าง

## ใช้ AI ช่วยเขียนโค้ด

ใช้ได้ทุกตัว (Claude Code, Cursor, Codex, Gemini) — ทุกตัวอ่าน `AGENTS.md` ซึ่งมีกติกาโปรเจกต์และหลักการเขียนโค้ดอยู่แล้ว แต่:

- **คนเปิด PR เป็นเจ้าของโค้ด ไม่ใช่ AI** ต้องอ่านและอธิบายได้ทุกบรรทัด
- อย่าให้ AI แก้ไฟล์นอกงานที่สั่ง (ดู Surgical Changes ใน `AGENTS.md`)
- ห้าม `--no-verify` ห้ามปิด test ให้ผ่าน

## ใครดูแลส่วนไหน

ดู `.github/CODEOWNERS` — owner ถูกขอ review อัตโนมัติเมื่อ PR แตะส่วนนั้น แต่ใครก็ทำงานส่วนไหนก็ได้ (เพื่อให้ทุกคนรู้ทั้งระบบ) ใส่ GitHub username ของทุกคนในไฟล์นั้นก่อนเริ่ม W1

## ข้อจำกัดที่ต้องรู้

repo private บน GitHub ฟรี บังคับ branch protection ฝั่ง server ไม่ได้ กติกาข้างบนบังคับผ่าน `make merge` + hooks — ถ้าใครกด merge บนเว็บหรือ `--no-verify` ระบบห้ามไม่ได้ เป็นความรับผิดชอบของทีม
