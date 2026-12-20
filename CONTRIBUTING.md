# ทำงานเป็นทีม — Excuse Podium V3

กติกาสั้นๆ ที่ทำให้ 3 คนทำงานพร้อมกันได้ไม่ชนกัน และทุกคนเข้าใจโค้ดทั้งโปรเจกต์ตอนสอบ

## เริ่มครั้งแรก

```bash
git clone git@github.com:Faeif/excuse-podium.git && cd excuse-podium
make setup        # ติดตั้ง dependency + git hooks (ต้องทำ ไม่งั้น hook ไม่ทำงาน)
make ci           # ต้องเขียวก่อนเริ่มงาน
```

## รอบการทำงาน 1 งาน

1. ดึงล่าสุด: `git switch dev && git pull`
2. แตก branch: `git switch -c feat/<area>-<slug>` เช่น `feat/web-lobby`, `fix/api-join-429`
3. ทำงานเป็นชิ้นเล็ก commit บ่อย ข้อความแบบ `feat(web): add lobby QR`
4. `git push -u origin HEAD` → hook รัน local CI ให้เอง ไม่ผ่าน = push ไม่ได้
   - แก้หน้าเว็บ: `make e2e` (เทสเบราว์เซอร์ ~20 วิ) และ `make shots` เอารูปไปแนบ PR — ดู `docs/STRUCTURE.md`
5. เปิด PR เข้า `dev` ด้วย `gh pr create --base dev` ชื่อ PR ต้องเป็นแบบ commit (`feat(web): ...`) เพราะจะกลายเป็น commit ตอน squash
6. ขอ review ตาม tier ด้านล่าง
7. merge ด้วย `make merge PR=<เลข>` เท่านั้น (ห้ามกดปุ่ม Merge บนเว็บ) สคริปต์จะเช็ค tier, review, ชื่อ PR, local CI และ `pnpm audit` ให้ แล้วลบ branch ทั้งในเครื่องและบน GitHub ให้เอง (branch ใช้ครั้งเดียว งานต่อไปแตกใหม่จาก `dev`) · เครื่องคนอื่นรัน `git fetch --prune` เพื่อล้าง branch ที่ถูกลบ

**ขนาด PR:** เป้า < 400 บรรทัดที่แก้ (ไม่นับไฟล์ generate/รูป) ใหญ่กว่านั้นให้แตก PR

## Review tiers (สคริปต์ `scripts/pr-tier.mjs` คำนวณให้จากไฟล์ที่แก้)

| Tier  | ไฟล์ที่แก้                                                                                                  | ต้องมี                                                    |
| :---: | :------------------------------------------------------------------------------------------------------ | :------------------------------------------------------ |
| **A** | เฉพาะ docs, `*.md`, เนื้อหาฉาก/การ์ด, ข้อความ i18n, รูป                                                      | local CI ผ่าน → merge เองได้                              |
| **B** | โค้ดทั่วไป (`apps/`, `services/`, `packages/` ที่ไม่ใช่ C)                                                     | + เพื่อน 1 คน approve                                     |
| **C** | auth, การให้คะแนน/FSM, prompt, `packages/contracts`, `rules.json`, CI/hooks, infra, `.env*`, SECURITY.md | + เพื่อน 1 คน approve **และคนรีวิวต้องรันของจริงบนเครื่องตัวเอง** |

GitHub ไม่ยอมให้คนเปิด PR approve PR ตัวเอง และ `make merge` ไม่นับ review ของคนเปิด PR

## คนรีวิวทำอะไร (≤ 15 นาที)

- อ่าน "ทำไม" ใน PR ก่อนอ่านโค้ด เข้าใจไหมว่าแก้ปัญหาอะไร
- เช็คตาม checklist ใน PR template
- ถามได้ทุกอย่างที่ไม่เข้าใจ คนเปิด PR ต้องอธิบายได้ทุกบรรทัด (ถ้าตอบไม่ได้ = ยังไม่พร้อม merge)
- คอมเมนต์แบบ `nit:` = ไม่บังคับแก้, `blocking:` = ต้องแก้ก่อน merge
- Approve เมื่อ: เข้าใจ, ทดสอบมีและผ่าน, ไม่มี `blocking:` ค้าง

## ใช้ AI ช่วยเขียนโค้ด

ใช้ได้ทุกตัว (Claude Code, Cursor, Codex, Gemini) — ทุกตัวอ่าน `AGENTS.md` ซึ่งมีกติกาโปรเจกต์และหลักการเขียนโค้ดอยู่แล้ว แต่:

- **คนเปิด PR เป็นเจ้าของโค้ด ไม่ใช่ AI** ต้องอ่านและอธิบายได้ทุกบรรทัด
- อย่าให้ AI แก้ไฟล์นอกงานที่สั่ง (ดู Surgical Changes ใน AGENTS.md)
- ห้าม `--no-verify` ห้ามปิด test ให้ผ่าน

## ใครดูแลส่วนไหน

ดู `.github/CODEOWNERS` — owner ถูกขอ review อัตโนมัติเมื่อ PR แตะส่วนนั้น แต่ใครก็ทำงานส่วนไหนก็ได้ (เพื่อให้ทุกคนรู้ทั้งระบบ) ใส่ GitHub username ของทุกคนในไฟล์นั้นก่อนเริ่ม P2

## ข้อจำกัดที่ต้องรู้

repo private บน GitHub ฟรี บังคับ branch protection ฝั่ง server ไม่ได้ กติกาข้างบนบังคับผ่าน `make merge` + hooks — ถ้าใครกด merge บนเว็บหรือ `--no-verify` ระบบห้ามไม่ได้ เป็นความรับผิดชอบของทีม
