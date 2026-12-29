# Excuse Podium Open Game Engine — Staff-SWE Master Plan (Wave 1–6)

> **Status:** Architecture Specification & Deep-Research Blueprint (Ready for Wave 1 kickoff)  
> **Target Repo:** `/Users/phanlopth/excuse-podium` (branch from `dev` @ `v1.3.2`)  
> **Core Goal:** ยกระดับ Excuse Podium จาก "เกมแนวแถภาพนิ่ง 1 สไตล์" เป็น **Open Interactive Game Engine ที่ AI (ผ่าน MCP / Studio Chat) และมนุษย์ (ผ่าน Studio UI) สร้างเกมได้ทุกแนว ทุกสไตล์ภาพ ทุกรูปแบบการโต้ตอบ และทุกอุปกรณ์** โดยยังคงเล่นได้ทั้ง **Solo, Party และ Online (`>2` คน)**, ปลอดภัยระดับ Sandbox, และไม่ทำให้หน้าแรกบวม (`~345 KB` gzipped)

---

## 1. Architectural Thesis & Trade-off Analysis

### เปรียบเทียบ 2 รูปทรงสถาปัตยกรรม (Two-Shape Sketch)

| เกณฑ์ | Shape A: ให้ AI พ่น Raw HTML/CSS/React/Three.js ต่อเรื่อง | **Shape B (เลือกใช้): 6 Composable Typed Primitives + 1 Unified Hardened Sandbox** |
| :-- | :-- | :-- |
| **ความคิดสร้างสรรค์** | สูงมากบนกระดาษ แต่พังง่ายบนมือถือและทำลาย layout | สูงมากในทางปฏิบัติ: ผสม 8 UI Skins × 6 วิธีตอบ × 5 สไตล์ตัวละคร × 3D/2D Stage × Custom Code Rig/Minigame/Device |
| **ความเสถียรข้ามโมเดล (MCP)** | โมเดลเล็ก/กลางพังเกือบ 100% | **High Floor** (Preset JSON 10 บรรทัดก็สวย) + **Open Ceiling** (โมเดลเก่งเขียน IK/Minigame/Device `16KB` + `EP.*` kit) |
| **Security** | เสี่ยง XSS, GPU driver hang, cookie/storage leak | `iframe sandbox="allow-scripts"` + CSP `default-src 'none'` + Web Worker API lockdown + **3D เป็น Declarative JSON เท่านั้น** |
| **Party / Online (`>2` คน)** | ซิงค์ state ข้าม Host + มือถือไม่ได้ | ทุก Primitive อยู่ใน `CreatedStory` & `SharedEpisode` ซิงค์ผ่าน SSE/Room เดิมได้ 100% |
| **Bundle & Performance** | บวมและ WebGL context หลุดบน iOS | `three` โหลดแบบ `React.lazy` เฉพาะฉาก 3D + **Single Shared WebGL Canvas** ต่อเวที |

### System Overview

```mermaid
flowchart TD
  subgraph Authoring["Authoring Layer (Single Source of Truth)"]
    MCP["External AI via MCP (Claude / Gemini / Cursor / Codex)"]
    CHAT["Studio Chat AI (storyChat.ts)"]
    UI["Studio Dual-Entry UI (Wizard <-> Full Studio)"]
  end

  subgraph Contracts["Typed Contracts (@ep/contracts)"]
    TOOLS["STORY_TOOLS + 22 Progressive Skills (read_skill)"]
    STORY["CreatedStory (Theme + Cast Visuals + 6 After Modes + Devices + Rigs/Widgets)"]
    PARTY["SharedEpisode Projection (partyStory.ts -> Solo / Party / Online)"]
  end

  subgraph Runtime["Browser Stage Engine (apps/web)"]
    CHROME["StoryTheme Chrome (8 Box Styles + Palette + Font + HUD)"]
    INTERACT["Interaction Runtime (choice+timer / talk / evidence / input / slider / minigame)"]
    DEVICES["Device Drawer (phone / terminal / dossier / recorder / scanner / custom)"]
    ACTORS["CastRig Dispatcher (Portrait+PNGTuber / Stickman2D / Pixel2D / Blocky3D / Custom2D)"]
    SANDBOX["1 Unified Hardened Sandbox (sandbox-box.html + EP.* Kit + 400ms Watchdog)"]
    WEBGL["Lazy Single Shared Three.js Canvas (stage-3d + blocky-3d + 2.5D Hybrid)"]
  end

  MCP --> TOOLS
  CHAT --> TOOLS
  UI --> TOOLS
  TOOLS --> STORY
  STORY --> PARTY
  STORY --> CHROME
  STORY --> INTERACT
  STORY --> DEVICES
  STORY --> ACTORS
  PARTY --> ACTORS
  ACTORS --> SANDBOX
  INTERACT --> SANDBOX
  DEVICES --> SANDBOX
  ACTORS --> WEBGL
```

---

## 2. Exact Contracts, Signatures & Module Boundaries

> หลักการออกแบบ: **100% Backward-Compatible** กับ 105 เรื่องเดิมใน `packages/scenarios/catalog/seasons/` และเรื่องที่ผู้ใช้สร้างไว้แล้วใน PostgreSQL (ทุก field ใหม่เป็น `.optional()` และ fallback กลับค่าเดิมทันที)

### 2.1 `StoryTheme` — [packages/contracts/src/storyTheme.ts](file:///Users/phanlopth/excuse-podium/packages/contracts/src/storyTheme.ts) *(ใหม่)*

```ts
export const BOX_STYLES = [
  'showtime',     // กรอบรายการวาไรตี้เดิม (default)
  'vn-classic',   // Visual Novel กึ่งโปร่งใสขอบเรืองแสง
  'comic-bubble', // บับเบิลมังงะมีหางชี้ตัวละคร + halftone
  'retro-rpg',    // กรอบพิกเซล 8-bit ขอบ 2 ชั้น
  'chat-phone',   // แชตมือถือเต็มจอ + typing indicator
  'terminal',     // จอแฮกเกอร์/CRT scanlines + monospace
  'cinema-sub',   // ซับไตเติลหนังมินิมอล ไม่มีกรอบบังฉาก
  'courtroom',    // แถบชื่อทนาย + ป้าย Objection/Verdict
] as const

export const THEME_FONTS = ['display', 'serif', 'mono', 'pixel', 'comic'] as const
export const HUD_STYLES = ['podium', 'rpg-bars', 'hearts', 'gauge', 'minimal', 'hidden'] as const

export const StoryTheme = z.object({
  boxStyle: z.enum(BOX_STYLES).default('showtime'),
  font: z.enum(THEME_FONTS).default('display'),
  hudStyle: z.enum(HUD_STYLES).default('podium'),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  surface: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  ink: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
}).strict()
```

- **Ownership:** `apps/web/src/stage/theme/StoryThemeProvider.tsx` map `StoryTheme` เป็น CSS Custom Properties บน root ของเวที พร้อม WCAG AA contrast guard (ถ้า `ink` กับ `surface` อ่านไม่ออก จะ auto-adjust ทันที).

### 2.2 Pluggable Interaction Modes — ขยาย `After` ใน [packages/contracts/src/createdStory.ts](file:///Users/phanlopth/excuse-podium/packages/contracts/src/createdStory.ts)

```ts
// 1) Generalized AI Judge (ปลดล็อกออกจากคำว่า Excuse!)
export const TalkOutcome = Outcome.extend({
  id: Id,
  label: cleanSingleLineText(1, 60),    // เช่น "เขินจนยอมรับ", "จับพิรุธได้", "ถูกไล่ออก"
  when: cleanSingleLineText(1, 200),    // เกณฑ์ให้ AI ตัดสินว่าจะพาเข้าทางนี้เมื่อไร
  isDefault: z.literal(true).optional(),
}).strict()

export const TalkJudge = z.object({
  to: Id,
  mode: z.enum(['excuse', 'persuade', 'interrogate', 'flirt', 'negotiate', 'battle', 'custom']).default('excuse'),
  goal: cleanSingleLineText(1, 200).optional(),     // สิ่งที่ผู้เล่นต้องทำในฉากนี้
  rubric: cleanSingleLineText(1, 400).optional(),   // กติกาตัดสินเฉพาะฉาก (ซ่อนจากผู้เล่นได้)
  outcomes: z.array(TalkOutcome).min(2).max(4).optional(), // 2-4 ทางแยก! (ถ้าไม่ใส่ fallback เป็น believed/doubted เดิม)
  believed: Outcome.optional(), // legacy compat
  doubted: Outcome.optional(),  // legacy compat
}).strict()

// 2) 6 Discriminated `After` Modes
export const After = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('go'), next: Id }).strict(),
  z.object({
    kind: z.literal('ask'), // choice + optional talk + timerSec + watchers
    prompt: text(LIMITS.say),
    timerSec: z.number().int().min(5).max(120).optional(),
    timeoutNext: Id.optional(),
    options: z.array(Outcome.extend({
      id: Id, label: text(LIMITS.label), tone: AnswerTone.optional(),
      needs: StoryCondition.optional(), watchers: z.array(Id).max(3).optional(),
    }).strict()).max(LIMITS.options),
    say: TalkJudge.optional(),
  }).strict(),
  z.object({
    kind: z.literal('evidence'), // ชูหลักฐานจากกระเป๋าหรือเลือกเบาะแสจับผิด
    prompt: text(LIMITS.say),
    targetWho: Id.optional(),
    matches: z.array(z.object({ itemId: Id, outcome: Outcome }).strict()).min(1).max(6),
    wrong: Outcome,
  }).strict(),
  z.object({
    kind: z.literal('input'), // ทายคำ / กรอกรหัส / พิมพ์คาถา ($0 ไม่เรียก LLM)
    prompt: text(LIMITS.say),
    placeholder: text(60).optional(),
    caseSensitive: z.boolean().default(false),
    accepted: z.array(cleanSingleLineText(1, 80)).min(1).max(12),
    hint: text(120).optional(),
    correct: Outcome,
    wrong: Outcome,
    maxTries: z.number().int().min(1).max(5).default(3),
  }).strict(),
  z.object({
    kind: z.literal('slider'), // ต่อราคา / วางเดิมพัน / จูนค่า
    prompt: text(LIMITS.say),
    min: z.number().min(-10_000).max(10_000),
    max: z.number().min(-10_000).max(10_000),
    step: z.number().positive().default(1),
    unit: text(16).optional(), // เช่น "บาท", "%", "MHz"
    ranges: z.array(z.object({
      min: z.number(), max: z.number(), outcome: Outcome,
    }).strict()).min(2).max(5),
  }).strict(),
  z.object({
    kind: z.literal('minigame'), // มินิเกมโต้ตอบใน Unified Sandbox!
    prompt: text(LIMITS.say),
    widgetId: Id, // อ้างถึง story.widgets[]
    timerSec: z.number().int().min(5).max(60).default(15),
    outcomes: z.object({
      great: Outcome.optional(),
      win: Outcome,
      lose: Outcome,
    }).strict(),
  }).strict(),
])
```

- **Judge Refactor ([services/api/src/domain/soloJudge.ts](file:///Users/phanlopth/excuse-podium/services/api/src/domain/soloJudge.ts)):**
  - เมื่อ `say.mode !== 'excuse'` หรือมี `say.goal` / `say.outcomes`, เปลี่ยน delimiter tag เป็น `PLAYER_INPUT_<nonce>` และส่ง `goal`, `rubric`, `outcomes[]` ให้ LLM คืน `{ outcomeId, sway, line, tone, remember }` — **ยังคง Prompt Cache Prefix + Nonce Injection Protection 100%**

### 2.3 Devices, Equipment & Props — ขยาย [packages/contracts/src/item.ts](file:///Users/phanlopth/excuse-podium/packages/contracts/src/item.ts)

```ts
export const StoryDevice = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('phone'), data: StoryPhone }).strict(),
  z.object({
    kind: z.literal('terminal'), // คอมแฮก / แท็บเล็ต / log กล้อง
    title: cleanSingleLineText(1, 40),
    lockCode: cleanSingleLineText(1, 32).optional(), // รองรับตัวอักษรไทย-อังกฤษ ไม่ล็อกแค่ 4 หลัก!
    lockHint: cleanSingleLineText(0, 120).optional(),
    files: z.array(z.object({
      name: cleanSingleLineText(1, 40),
      body: cleanSingleLineText(1, 600),
      locked: z.boolean().optional(),
    }).strict()).min(1).max(8),
  }).strict(),
  z.object({
    kind: z.literal('dossier'), // แฟ้มคดี / คัมภีร์ / สมุดบันทึก
    title: cleanSingleLineText(1, 40),
    pages: z.array(z.object({
      heading: cleanSingleLineText(1, 60),
      body: cleanSingleLineText(1, 500),
      image: AssetId.optional(),
      highlight: cleanSingleLineText(1, 80).optional(),
    }).strict()).min(1).max(6),
  }).strict(),
  z.object({
    kind: z.literal('recorder'), // เทปเสียง / วิทยุจูนคลื่น
    title: cleanSingleLineText(1, 40),
    targetFreq: z.number().min(80).max(110).optional(), // สำหรับวิทยุจูนคลื่น
    clips: z.array(z.object({
      label: cleanSingleLineText(1, 40),
      transcript: cleanSingleLineText(1, 300),
      secret: z.boolean().optional(),
    }).strict()).min(1).max(6),
  }).strict(),
  z.object({
    kind: z.literal('scanner'), // เครื่องจับโกหก / เรดาร์ผี / วัดพลัง
    title: cleanSingleLineText(1, 40),
    meterId: Id.optional(), // ผูกค่าจริงกับมิเตอร์ในเรื่อง!
    labels: z.object({ low: text(32), mid: text(32), high: text(32) }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('custom'), // อุปกรณ์เขียนโค้ดเองใน Unified Sandbox!
    title: cleanSingleLineText(1, 40),
    widgetId: Id,
  }).strict(),
])

export const ItemAction = z.object({
  label: cleanSingleLineText(1, 32), // เช่น "กินเพิ่มความกล้า", "สแกนห้อง", "ไขกลอน"
  consumable: z.boolean().default(false),
  change: Change.optional(),         // เพิ่ม/ลดมิเตอร์ทันทีเมื่อกดใช้
  gives: Id.optional(),              // ปลดล็อกไอเทม/เบาะแสใหม่
  reply: Spoken.optional(),          // ตัวละครทักทันทีตอนกดใช้
  next: Id.optional(),
}).strict()
```

- ปลดล็อก `Hidden.code` จาก `^\d{4}$` → `cleanSingleLineText(1, 32)` (รหัสตัวเลข 4 หลักเดิมยังผ่านทั้งหมด).

### 2.4 Multi-Style Actors, 3D Stages & Unified Sandbox — [packages/contracts/src/actorVisual.ts](file:///Users/phanlopth/excuse-podium/packages/contracts/src/actorVisual.ts) *(ใหม่)*

```ts
export const PROP_SLOTS = ['none', 'mic', 'sword', 'flashlight', 'folder', 'coffee', 'phone', 'gavel', 'glasses', 'crown', 'sign'] as const

export const ActorVisual = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('portrait'),
    motion: z.enum(['classic', 'pngtuber', 'cutout']).default('classic'),
    bounce: z.number().min(0).max(2).default(1),
  }).strict(),
  z.object({
    kind: z.literal('stickman-2d'),
    ink: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#111111'),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#e11d48'),
    lineWidth: z.number().min(2).max(12).default(5),
    headShape: z.enum(['circle', 'oval', 'square', 'anime-chibi']).default('circle'),
    accessory: z.enum(['none', 'glasses', 'cap', 'crown', 'tie', 'horns', 'halo', 'scarf', 'headset']).default('none'),
    prop: z.enum(PROP_SLOTS).default('none'),
    style: z.enum(['clean', 'sketch', 'neon', 'chalk']).default('clean'),
  }).strict(),
  z.object({
    kind: z.literal('pixel-2d'),
    palette: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(2).max(8),
    archetype: z.enum(['hero', 'mage', 'detective', 'office', 'cat', 'robot', 'ghost', 'villain']).default('hero'),
    prop: z.enum(PROP_SLOTS).default('none'),
  }).strict(),
  z.object({
    kind: z.literal('blocky-3d'), // Roblox R6 / Voxel Blocky (Declarative JSON Only!)
    colors: z.object({
      head: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      torso: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      arms: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      legs: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    }).strict(),
    face: z.enum(['classic', 'smug', 'anime', 'visor', 'pixel', 'blank']).default('classic'),
    hat: z.enum(['none', 'tophat', 'cap', 'crown', 'helmet', 'horns', 'headphones']).default('none'),
    prop: z.enum(PROP_SLOTS).default('none'),
  }).strict(),
  z.object({
    kind: z.literal('custom-2d'),
    rigId: Id, // อ้างถึง story.rigs[] (รันใน Unified Sandbox)
    prop: z.enum(PROP_SLOTS).default('none'),
  }).strict(),
])

export const StageVisual = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('backdrop') }).strict(), // ใช้ scene.backdrop เดิม
  z.object({ kind: z.literal('stage-2d'), effectId: Id }).strict(), // Procedural Canvas 2D BG
  z.object({
    kind: z.literal('stage-3d'), // Declarative Three.js World (Zero Raw GLSL!)
    preset: z.enum([
      'courtroom', 'interrogation', 'classroom', 'rooftop', 'dungeon',
      'cyber-alley', 'spaceship', 'cafe', 'stage-arena', 'void-grid',
    ]),
    sky: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    floor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    fog: z.number().min(0).max(1).default(0.2),
    camera: z.enum(['wide', 'dramatic-low', 'over-shoulder', 'orbit-slow']).default('wide'),
    lighting: z.enum(['day', 'sunset', 'noir', 'neon', 'horror']).default('day'),
  }).strict(),
])
```

- **Cast Psychology Enhancements** (distilled from `hiyam.ai` + `khuiai.com`, optional on `CreatedCastMember`):
  - `visual?: ActorVisual`
  - `speechExamples?: string[]` (max 3 ตัวอย่างคำติดปากสั้นๆ)
  - `stressResponse?: 'fight' | 'flight' | 'freeze' | 'deflect'`
  - `tensions?: Array<{ with: Id, kind: 'rival' | 'crush' | 'suspect' | 'debt' | 'secret-ally', heat: 1..5 }>`
- **Code Budgets & Security Bounds (`SANDBOX_LIMITS`):**
  - `code` ต่อ 1 rig / widget: **`16,000 chars`** (`16 KB`) + ฟรี **`EP.*` Rig Kit** (`ik2`, `spring`, `limb`, `mouth`, `lerp`, `clamp`, `ease`, `noise`)
  - สูงสุด: **`6 rigs`** + **`6 widgets`** + **`6 effects`** ต่อเรื่อง, **เพดานโค้ดรวมทั้งเรื่อง `<= 96 KB`**
  - `knobs`: สูงสุด **`8 knobs`** ต่อชิ้น
  - `OwnEffect` เพิ่ม **`scope: 'line' | 'scene'`** และ **`layer: 'back' | 'front'`**

### 2.5 Hardened Unified Sandbox ([packages/assets/public/sandbox-box.html](file:///Users/phanlopth/excuse-podium/packages/assets/public/sandbox-box.html))

1 กล่องเดียวรองรับ 4 `mode` (`actor | effect | minigame | device`) พร้อม **6 Security Controls**:
1. **Opaque Origin & Strict CSP:** `iframe sandbox="allow-scripts"` (ห้าม `allow-same-origin`), CSP `default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'`
2. **Worker API Lockdown (กัน Memory/Side-Channel Bomb):** ใน preamble ล็อก `OffscreenCanvas`, `WebAssembly`, `SharedArrayBuffer`, `Atomics`, `importScripts`, `indexedDB`, `caches`, `BroadcastChannel` = `undefined`; ล็อก `canvas.width/height` สูงสุด `720×720` ไม่ให้ user code resize เอง
3. **Host-Driven / 60fps Capped Clock + Visibility Pause:** หยุด tick ทันทีเมื่อ `document.hidden` หรืออยู่นอก viewport (`IntersectionObserver`)
4. **`400ms` Watchdog + Circuit Breaker:** เฟรมค้างเกิน `400ms` → `worker.terminate()` ทันที; ตายเกิน 2 ครั้ง → auto-fallback เป็น `portrait` / safe choice ไม่ทำให้เกมค้าง
5. **Server Pre-Parse Guard ([effectCode.ts](file:///Users/phanlopth/excuse-podium/services/api/src/domain/effectCode.ts)):** เช็ก byte size `<= 16KB` ก่อน `node:vm.Script` + static lint เตือน fast-feedback ให้ AI แก้ทันที (`eval`, `Function(`, `fetch`, `WebSocket`, `while(true)`)
6. **Accessibility & Safety:** เคารพ `prefers-reduced-motion` (freeze frame `t=0` หรือ fallback เป็น `portrait`), แปะป้าย `Custom Code` บน community story + ผูกเข้า Report/Moderation เดิม

---

## 3. Deep Research: Open-Source Skill Repos & Creator Skills Architecture

จากการสำรวจ GitHub repos และวิเคราะห์ UX ของ `hiyam.ai/create` + `khuiai.com/en/create-character` + เกมอินดี้ไวรัลปี 2025–2026:

### 3.1 Open-Source Repos ที่กลั่นแนวคิดมาใช้ (MIT / Open Patterns, Zero Bloat)

| Repo / แหล่งอ้างอิง | จุดเด่นที่ดึงมาใช้ | นำมาลงตรงไหนใน Excuse Podium |
| :-- | :-- | :-- |
| **`gamedev-skills/awesome-gamedev-agent-skills`** (`game-feel` + `dialogue-systems`) | Event-tier feedback (small/med/large), trauma shake, hit-stop, squash-stretch, accessibility flags (`reduce-shake`), graph reachability | Skill `game-feel.md` + ปรับ `play_test` graph checker |
| **`jwynia/agent-skills`** | Branching diagnostics, multi-POV tension, narrative pacing | Skill `game-mechanics.md` + `critique.md` |
| **`doorlessai/stickman-video-director`** (MIT) & **`CodeByJJ/stick-figure-animation-kit`** (MIT) | Dual Model+Code engine, analytical 2-bone IK, high-contrast stickman comic timing | `Stickman2DRenderer` + `EP.ik2` / `EP.limb` ใน `sandbox-box.html` + Skill `actor-rigs.md` |
| **`dimasma0305/blockrig`** & **`Three.js BLOCKS`** (MIT) | Roblox R6 6-part procedural box rig + joint pivots + low-poly scene blocks | `Blocky3DRenderer` + `Stage3DBackdrop` (Wave 4) |
| **`renpy-mcp` / `twine-mcp` / Ink / Yarn Spinner** | Closed-loop MCP authoring (schema → validate → playtest → fix) | `STORY_TOOLS` + `verify_story` + `verify_rig` |
| **UX Audit: `hiyam.ai/create` + `khuiai.com`** (via `/browser`) | Dual-entry Wizard↔Studio (ไม่ล้างงานเดิม), Saved Quick Commands, Cast Tensions, 4-Pose Preview Grid, Hidden AI Logic vs Public Goal, Reusable Library, Card Badges | Studio UX upgrades (Wave 1–3 & Wave 5) |

### 3.2 ขยาย Progressive Skills ใน [packages/scenarios/skills/](file:///Users/phanlopth/excuse-podium/packages/scenarios/skills/) (13 เดิม + 9 ใหม่ = **22 Skills**)

ทุกไฟล์ขึ้นต้นด้วย `"Read this when ..."` ตามรูปแบบใน [skills.ts](file:///Users/phanlopth/excuse-podium/packages/scenarios/src/skills.ts) เพื่อให้ทั้ง MCP และ Studio Chat AI โหลดเฉพาะตอนต้องใช้:

1. **`game-mechanics.md`** — เลือก 6 โหมดโต้ตอบ (`choice+timer`, `talk` multi-outcome, `evidence`, `input`, `slider`, `minigame`) และตั้ง `goal/rubric` ให้สนุกโดยไม่ยึดติดแนวแถ
2. **`game-feel.md`** — หลัก Game Feel / Juice (Small/Medium/Large impact tiers, dramatic silence ก่อน climax, timing ของ SFX + camera + `moves`)
3. **`visual-styles.md`** — จับคู่ `StoryTheme` (8 boxStyles) + `ActorVisual` + `StageVisual` (รวม 2.5D Hybrid) ให้คุมอารมณ์เรื่องอยู่หมัด
4. **`actor-rigs.md`** — คู่มือเขียน `drawActor` ด้วย `EP.*` Kit (`ik2`, `spring`, `limb`, `mouth`), 4 poses, lip-sync, prop slots และกฎ `<4ms/frame`
5. **`minigames-and-devices.md`** — ออกแบบมินิเกม 5–15 วิที่เล่นได้บนทัชสกรีน+เมาส์ (เข้าใจใน 2 วิ มี win/lose ชัด) และสร้างอุปกรณ์ (`terminal / dossier / recorder / scanner / custom`) ที่ผูกปมเรื่อง
6. **`viral-hooks.md`** — สูตรเกมไวรัลจาก *Liar's Bar*, *That's Not My Neighbor*, *Exit 8*, *Buckshot Roulette*, *Slay the Princess*: 3-second hook, Clutch-or-Fail binary, Zeigarnik loop, Betrayal Economy, Quote-Card punchline
7. **`anime-and-trope-craft.md`** — แปลง trope อนิเมะ/มังงะ (Isekai Villainess, Shonen Boss Trial, Mind-Game Chess, Rom-Com Love-War) เป็นเรื่องต้นฉบับ 100% **ปลอดลิขสิทธิ์ตาม `PRODUCT.md §7.7`**
8. **`party-chaos.md`** — ออกแบบด่านสำหรับ `>2` คน (Party / Online / 2P Co-op / Social Deduction) ให้ลูกขุนร่วมกดดัน, ปั่นบลัฟ, ถือ Secret Goals และเกิดโมเมนต์ฮาบนจอใหญ่
9. **`human-dialogue.md`** *(+ อัปเดต [thai-talk.md](file:///Users/phanlopth/excuse-podium/packages/scenarios/skills/thai-talk.md))* — บทพูดสมจริงเหมือนมนุษย์ทั้ง TH & EN, เลือกระดับภาษาและสแลงตามวัย/บทบาทตัวละคร, Subtext, การพูดแทรก/ชะงัก และกันบทพูดแบบ AI-cringe

### 3.3 Human-Authentic Dialogue & Voice Register System (ผล Web Research 2025–2026)

> **กฎทอง:** **ห้ามยัดศัพท์วัยรุ่นใส่ปากทุกตัวละคร** (ผู้พิพากษาวัย 55 พูดคำว่า "ชีเสิร์ฟ" โดยไม่มีเหตุผล = cringe ทันที) — ให้จับคู่ **Voice Register** ตามอายุ อาชีพ และความสัมพันธ์ของตัวละครแต่ละตัวจริง:

| ประเภทตัวละคร | Register & จังหวะการพูด (TH) | Register (EN) | ตัวอย่างสแลง/คำพูดที่เหมาะ (ใช้อย่างมีจังหวะ ≤1 คำ/ฉาก) |
| :-- | :-- | :-- | :-- |
| **เพื่อนซี้ / วัยรุ่น Gen Z / แชตตีสอง** | ละประธาน หางเสียง `อะ/ดิ/วะ/นะ` ขำแห้ง-กวนตีน ตอบสั้นรัว | Casual, clipped, lowercase chat cadence, ironic dry wit | *แพ้เสียงในหัว*, *สลิ้งแตก*, *อาจจะยังน้า*, *ตีเก๊*, *ช็อตฟีล*, *สาดไปสมาชิก*, *เช็คเกลียว*, *อ่อม*, *ปั่นเกิ๊น*, *2/10 (กันซีน)* |
| **อาจารย์ / หัวหน้า / ผู้พิพากษา / ผู้ใหญ่** | สุภาพเย็นชา ประชดนิ่มๆ เว้นจังหวะกดดัน ใช้สรรพนามเปลี่ยนตอนโกรธ (`เธอ → คุณ`) | Measured, clipped politeness, pointed pauses | *"น่าสนใจดีนะ... ลองอธิบายอีกรอบสิ"*, *"คิดว่าไม่รู้เหรอ?"* |
| **นักสืบ / แฮกเกอร์ / บาริสต้ากะดึก** | ประโยคสั้นมาก มี Subtext ไม่บอกอารมณ์ตรงๆ ตอบแบบเฉไฉ | Minimalist noir, subtext-heavy, deflective non-answers | *"กาแฟเย็นหมดแล้ว จะเล่าหรือจะนั่งจ้องแก้วต่อ"* |
| **ตัวละครอนิเมะ / จอมมาร / ต่างโลก** | จังหวะใหญ่โตโอเวอร์แล้วหักดิบด้วยคำบ้านๆ (Deadpan Contrast) | Grandiose proclamation snapped into mundane reality | *"นามแห่งจอมมาร... เดี๋ยว ขอรับออเดอร์ชาไทยหวานน้อยก่อน"* |

- **Anti-AI-Slop Rules ที่ฝังลง `human-dialogue.md` + `thai-talk.md`:**
  1. **Subtext over Exposition:** ห้ามให้ตัวละครอธิบายอารมณ์ตัวเองตรงๆ (*"ฉันกำลังรู้สึกโกรธและผิดหวังมาก"*) — ให้แสดงผ่านการกระทำหรือคำพูดอ้อมๆ
  2. **Interruptions & Messy Breaths:** ใช้การตัดประโยค (`"เดี๋ยว—อย่าเพิ่งเปิด—"`) การพูดซ้ำตอนลน (`"เปล่า... ไม่ใช่แบบนั้น"`) และจำกัด ~12 คำ/บับเบิล (อ่านออกเสียงแล้วไม่หอบ)
  3. **Zero Translated Thai:** ห้ามใช้โครงสร้างแปลจากอังกฤษ (*"มันเป็นสิ่งที่"*, *"ทำการ"*, *"ในการที่จะ"*) และเขียนภาษาอังกฤษใหม่จากบริบทจริงไม่ใช่แปลคำต่อคำ
  4. **Gender-Neutral Player Options:** ตัวเลือกของผู้เล่นไทยต้องไม่ล็อกเพศ (ห้ามใส่ `ครับ/ค่ะ`, `ผม/หนู`) ตามกฎเดิมของ [thai-talk.md](file:///Users/phanlopth/excuse-podium/packages/scenarios/skills/thai-talk.md)

---

## 4. Implementation Roadmap — Wave 1 ถึง Wave 5 (Engine & Harness)

### Wave 1 — Unlock Gameplay Mechanics, UI Themes & Smart Devices
- **Contracts:** `storyTheme.ts`, อัปเกรด `createdStory.ts` (`After` 6 โหมด + `TalkJudge` multi-outcome + `theme`), อัปเกรด `item.ts` (`StoryDevice` presets + `ItemAction` + alphanumeric `Hidden.code`), mirror ใน `services/worker/src/worker/contracts.py`.
- **Backend & AI:** อัปเกรด [soloJudge.ts](file:///Users/phanlopth/excuse-podium/services/api/src/domain/soloJudge.ts) & [soloPlay.ts](file:///Users/phanlopth/excuse-podium/services/api/src/domain/soloPlay.ts) รองรับ `evidence / input / slider / timerSec` + `talk` multi-outcome; เพิ่ม `set_theme`, อัปเดต `put_scene`, `put_item` ใน [storyTools.ts](file:///Users/phanlopth/excuse-podium/packages/contracts/src/storyTools.ts).
- **Frontend:** `StoryThemeProvider` (8 `boxStyle` + contrast guard), `EvidencePicker`, `TextInputChallenge`, `SliderChallenge`, `CountdownBar`, `DeviceModal` (`terminal / dossier / recorder / scanner`), และ Dual-Entry Draft ↔ Full Studio + Quick Theme/Mechanic Controls.
- **Skills:** เพิ่ม `game-mechanics.md`, `game-feel.md`, `viral-hooks.md`.
- **Exit Gate:** `pnpm -s check` (with `VITEST_MAX_WORKERS=4`) + Worker Pytest parity + E2E ทดสอบเล่นครบทั้ง 5 interaction modes ใหม่ (ก่อน minigame) และ 8 `boxStyle`.

### Wave 2 — Multi-Style 2D Actors (`Stickman2D` / `Pixel2D` / `PNGTuber`) & All-Mode Parity
- **Contracts:** `actorVisual.ts` (`portrait+motion`, `stickman-2d`, `pixel-2d`), `cast.speechExamples`, `cast.stressResponse`, `cast.tensions`, อัปเกรด [partyStory.ts](file:///Users/phanlopth/excuse-podium/packages/contracts/src/partyStory.ts) & [episodeV2.ts](file:///Users/phanlopth/excuse-podium/packages/contracts/src/episodeV2.ts) ให้ส่ง `visual`, `theme`, และ `roleBriefs[]` (ข้อมูลลับรายที่นั่งสำหรับ 2-Player Asymmetric Co-op / 1v1 Duel / Social Deduction โดยใช้โครงสร้าง `ApartFrame` + `SecretGoals` เดิมโดยไม่ต้องสร้าง network layer ใหม่!).
- **Frontend:** `Stickman2DRenderer` (Canvas 2D + 2-bone analytical IK + real-time RMS lip-sync + 4 poses + 10 prop slots), `Pixel2DRenderer`, `pngtuber`/`cutout` spring bounce ใน [CastRig.tsx](file:///Users/phanlopth/excuse-podium/apps/web/src/stage/CastRig.tsx) (ใช้งานอัตโนมัติทั้ง `SoloStage`, `ApartFrame` และ `ShowtimeStage` ของ Party/Online!).
- **Skills:** เพิ่ม `visual-styles.md`, `anime-and-trope-craft.md`, `party-chaos.md`.
- **Exit Gate:** ทดสอบทั้ง Solo, 2-Player Co-op/Duel, และ Party 3-cast พร้อมกัน `<1ms/frame` + RMS lip-sync + 4 poses + 0 regression ใน 105 เรื่องเดิม.

### Wave 3 — Unified Hardened Sandbox (`actor` / `effect` persistent / `minigame` / `custom device`) + `EP.*` Kit
- **Sandbox:** สร้าง [packages/assets/public/sandbox-box.html](file:///Users/phanlopth/excuse-podium/packages/assets/public/sandbox-box.html) พร้อม 6 security controls + `EP.*` Math/IK/Spring/Mouth Kit + `16KB` per item / `96KB` per story cap.
- **Contracts & MCP:** เพิ่ม `put_actor_rig`, `remove_actor_rig`, `put_widget`, `remove_widget` ใน `STORY_TOOLS`; ขยาย `OwnEffect` รองรับ `scope: 'line' | 'scene'` และ `layer: 'back' | 'front'`; อัปเกรด [effectCode.ts](file:///Users/phanlopth/excuse-podium/services/api/src/domain/effectCode.ts).
- **Studio UX:** 4-Pose + Live Lip-Sync Preview Grid, Knob Sliders (8 knobs), Saved Quick Commands bar ใน Studio Chat, Reusable Rig/Widget Library (ต่อยอด `KeptEffect`).
- **Skills:** เพิ่ม `actor-rigs.md`, `minigames-and-devices.md`.
- **Exit Gate:** Security penetration unit tests (API lockdown, `while(true)` 400ms kill, canvas resize block, circuit breaker fallback) + เล่นจบจริงครบทั้ง 4 sandbox modes.

### Wave 4 — Lazy `Three.js` 3D Engine (`blocky-3d` Roblox R6 + `stage-3d` + 2.5D Hybrid)
- **Dependency:** ติดตั้ง `three` ใน `apps/web` โหลดเฉพาะผ่าน `React.lazy(() => import('./three/ThreeStageCanvas'))` — **ห้ามหลุดเข้า main bundle** (verify `vite build` หน้าแรกยังคง `~345 KB` gzipped!).
- **Renderer:** `Single Shared WebGL Canvas` ต่อเวที (รองรับ 3 `blocky-3d` actors + `stage-3d` 10 presets ใน context เดียวกัน) + **2.5D Hybrid** (วาง `portrait` / `stickman-2d` / `pixel-2d` / `custom-2d` บนพื้นหลัง `stage-3d` พร้อม perspective lighting).
- **Exit Gate:** Bundle diff check + iOS/mobile single-context check + Party 3-cast 3D test + WebGL unavailable fallback.

### Wave 5 — Automated Rig & Game Eval Harness + Discovery Polish
- **Eval Harness:** `scripts/eval-rigs.mjs` (Playwright headless) ตรวจอัตโนมัติ:
  1. Zero runtime/watchdog errors
  2. Non-blank coverage (`2%–85%` canvas area)
  3. Real pixel delta ระหว่าง `mouth=0` vs `0.8` และระหว่าง 4 poses
  4. Avg frame time `< 4ms`
  5. Minigame/Device finishable (`win` & `lose` reachable)
  6. Export contact sheet PNG สำหรับ visual QA
- **Discovery & Tests:** `tests/rigEval.test.ts` + real capability badges บนการ์ดด่านใน `/episodes` & `/community` (`🎙️ Voice`, `🕺 Animated Rig`, `🧊 3D Stage`, `🎮 Minigame`, `👥 Party Ready` — Zero-Mock คำนวณจาก schema จริง).

---

## 5. Wave 6 — Flagship Showcase Catalog: "Unchained Worlds" (50 Original Games)

> **ปรัชญา Wave 6:** สร้างคอลเลกชัน **"Unchained Worlds"** จำนวน **50 เกมต้นฉบับ 2 ภาษา (TH/EN)** ที่ **ไม่ซ้ำกับ 100 เรื่องเดิมใน `s01–s10` แม้แต่เรื่องเดียว**, **ปลอดลิขสิทธิ์ 100%** (ได้แรงบันดาลใจจากกลไกเกมระดับตำนานอย่าง *Reigns, Danganronpa, VA-11 Hall-A, Stanley Parable, Inscryption, WarioWare, Keep Talking and Nobody Explodes, Jackbox, Liar's Bar, That's Not My Neighbor, Papers Please, Exit 8, Buckshot Roulette, Slay the Princess, Roblox Doors, R.E.P.O., One Night Werewolf, Wavelength, Spyfall, Her Story*), และ **ผลิตผ่าน MCP + 22 Skills + Eval Harness ของเราเอง (Dogfooding 100%)**

---

### 5.1 เมทริกซ์รูปแบบการเล่น · ฉากเริ่ม · โครงสร้างเรื่อง · ฉากจบ (6 × 6 × 6 Variety System)

#### A. 6 โหมดการเล่น (Play Modes — ครบ 50 เกม)
| โหมดการเล่น | จำนวน | ความยาว/รอบ | ประสบการณ์หลัก |
| :-- | :--: | :--: | :-- |
| **1. Solo Micro-Arcade** | **10 เกม** | 2–4 นาที | เข้าไว จบไว เล่นซ้ำติดมือ (WarioWare / Reigns / Exit 8 / Stickman Skits) |
| **2. Solo Deep Interactive** | **12 เกม** | 7–12 นาที | เดินแมป เปิดอุปกรณ์ ไขคดี ชงเครื่องดื่ม ปั้นความสัมพันธ์ มี 5–8 ฉากจบ |
| **3. Serialized 3-Part Sagas (`follows`)** | **12 เกม** *(4 ซีรีส์ × 3 ตอน)* | 6–10 นาที/ตอน | ตอนต่อเนื่องจริง! ฉากเริ่มตอน 2 & 3 เปลี่ยนตาม Ending ตอนก่อน (`StoryFollows.openings`) |
| **4. 2-Player Co-op / 1v1 Duel** | **6 เกม** | 4–8 นาที | จอแยก 2 คน: กู้ระเบิดแบบคนนึงเห็นจออีกคนถือคู่มือ, 1v1 ศาล/จีบ/แร็ป *(เล่น Solo vs AI ได้ด้วย)* |
| **5. Party Host + Phones (`3–16 คน`)** | **6 เกม** | 5–10 นาที | จอใหญ่ `ShowtimeStage` + มือถือทุกคน โหวต/บลัฟ/ป่วนสด ไร้คนตกรอบนั่งรอ |
| **6. Online Social Deduction (`3–8 คน`)** | **4 เกม** | 5–8 นาที | ต่างคนต่างจอผ่าน `ApartFrame` + `roleBriefs` แจกบทลับ/สายลับ/คนร้าย ต้มกันสดๆ |

#### B. 6 สไตล์ฉากเริ่ม (Opening Styles)
1. **Cold-Open Crisis (`0–3 วิ`):** เสียงไซเรน/นาฬิกานับถอยหลังทันทีโดยไม่เกริ่น
2. **Device-First Boot:** เปิดมาเป็นหน้าจอมือถือ/คอมแฮก/กล้องวงจรปิดก่อนเห็นหน้าตัวละคร
3. **Rulebook / Shift Briefing:** รับกฎ 3 ข้อของกะทำงาน/ด่านตรวจก่อนลูกค้าคนแรกเดินเข้ามา
4. **Secret-Setup (`oldLies` / Loadout Pick):** เลือกความลับ/ของพกติดตัวก่อนเปิดม่านแล้วโดนเอากลับมาตอกหน้าทีหลัง
5. **Saga Carry-Over Recap (`StoryFollows`):** เปิดตอน 2/3 ด้วยผลลัพธ์จากชะตากรรมที่เลือกไว้ตอนก่อน
6. **Fourth-Wall Meta:** ผู้บรรยายหรือบอสหันมาคุยกับผู้เล่นตรงๆ ทะลุจอ

#### C. 6 โครงสร้างการดำเนินเรื่อง & ฉากจบ (Progression & Fates)
- **Structures:** `Branching Diamond` · `Hub-and-Spoke Map` (เดินสำรวจห้องอิสระ) · `Wave Gauntlet` (ไล่ด่าน 5–7 รอบ) · `Time-Loop Recursive` (วนลูปจำเบาะแสข้ามรอบ) · `Asymmetric Info Dance` (แต่ละคนเห็นข้อมูลไม่เท่ากัน) · `3-Part Serialized Trilogy` (`follows`)
- **Endings:** 4–8 Fates (`good / bad / funny / secret`) + **True Secret Ending** (ต้องรวมเบาะแส/รหัสลับ) + **Meta Ending** + **Cliffhanger Unlock → Next Part** + **Keepsake Trophy & 9:16 Shareable Verdict Card**

#### D. การกระจาย Visual Styles & Box Themes (ครบทุกตัวใน 50 เกม)
- **8 `boxStyle`:** `showtime` (6), `vn-classic` (7), `comic-bubble` (7), `retro-rpg` (7), `chat-phone` (5), `terminal` (7), `cinema-sub` (6), `courtroom` (5)
- **6 Actor Styles:** `stickman-2d` (10), `blocky-3d` (9), `pixel-2d` (9), `portrait+pngtuber/cutout` (10), `custom-2d` math rig (6), `2.5D Hybrid Mix` (6)

---

### 5.2 รายชื่อครบทั้ง 50 เกมต้นฉบับ (Unchained Worlds — Zero Overlap กับ `s01–s10`)

#### หมวด 1: Solo Micro-Arcade (10 เกม · 2–4 นาที · ติดมือแบบเล่นซ้ำไม่หยุด)
| # | ชื่อเกม (TH / EN) | Visual / Stage / Box | ฉากเริ่ม & โครงสร้าง | กลไกหลัก & อุปกรณ์ |
| :--: | :-- | :-- | :-- | :-- |
| **1** | **ปัดซ้ายปัดขวา: รัชกาล 90 วิ** *(Swipe Monarch: 90-Second Reign)* | `stickman-2d` (มงกุฎ) · `stage-3d: courtroom` · `showtime` | Cold-Open · Gauntlet 6 ฎีกา (*Reigns*-inspired) | `choice` 2 ทางจับเวลา 6 วิ คุม 3 มิเตอร์ห้ามล้นหรือเป็น 0 (ล้นก็ตาย 0 ก็ตาย!) |
| **2** | **ทางเดินใต้ดินช่องออกที่ 8** *(Subway Corridor: Exit 8)* | `custom-2d` (เงาผิดรูป) · `stage-2d` (flicker) · `cinema-sub` | Rulebook 3 ข้อ · Anomaly Loop (*Exit 8*) | `scanner` ตรวจจุดเพี้ยน + `choice` เดินหน้า/หันหลัง 5 รอบต่อเนื่อง |
| **3** | **Wario-Shift: 5 วิห้ามพลาด!** *(5-Second Chaos Shift)* | `stickman-2d` (`sketch`) · `stage-2d` · `comic-bubble` | Cold-Open · WarioWare Micro-Gauntlet 5 มินิเกม | `minigame` สั้น 5 วิรัวๆ (รับจาน/ปัดแมลง/ปิดวาล์ว/หลบเจ้านาย/กดเบรก) |
| **4** | **ดีลเลอร์ปืนฉีดน้ำชี้ชะตา** *(Water-Gun Roulette: Double or Wet)* | `custom-2d` (ดีลเลอร์กลไกสปริง) · `stage-3d: void-grid` · `terminal` | Rulebook · Probability Duel (*Buckshot Roulette*) | `ItemAction` (แว่นส่องแท็งก์/กุญแจมือ/ผ้าเช็ดตัว) + `choice` ยิงตัวเองหรือดีลเลอร์ |
| **5** | **ตู้กดน้ำต้องคำสาปตีสาม** *(3 AM Cursed Vending Machine)* | `pixel-2d` · `stage-2d` ฝนตก (`scope: scene`) · `retro-rpg` | Cold-Open · Time-Loop 3 รอบ | `input` กดรหัสช่องเครื่องดื่มลับ + `ItemAction` ดื่มแล้วเปลี่ยนชะตา 6 แบบ |
| **6** | **หมอผีสายไอทีปะทะผีเราเตอร์** *(IT Exorcist vs The Router Ghost)* | `stickman-2d` (`neon`) · `stage-3d: cyber-alley` · `chat-phone` | Device-First (Wi-Fi หลุด!) · Boss Rush | `scanner` เรดาร์สัญญาณผี + `minigame` วาดยันต์ปราบผี + `ItemAction` รีสตาร์ท |
| **7** | **รปภ.คอนโดกะดึก: นี่ไม่ใช่ลูกบ้าน!** *(Night Guard: Not Tenant 9B)* | `portrait` (`cutout`) · `stage-3d: interrogation` · `terminal` | Shift Briefing · Inspection Gauntlet (*Not My Neighbor*) | `dossier` เทียบทะเบียนบ้านกับหน้าผู้มาเยือน + `recorder` ฟังเสียงเคาะ + จับเวลา |
| **8** | **พ่อค้าก๋วยเตี๋ยวกับเจ็ดลูกค้าตัวตึง** *(Midnight Noodle Rush)* | `pixel-2d` · `stage-3d: cafe` (**2.5D Hybrid**) · `comic-bubble` | Cold-Open · Gauntlet 5 ออเดอร์ | `slider` ตั้งระดับเผ็ด/เปรี้ยว + `minigame` ลวกเส้นให้พอดีเวลา + `talk: persuade` |
| **9** | **ประมูลของเก่าต้องสงสัย** *(Cursed Antiques Auction)* | `portrait` (`pngtuber`) · `stage-3d: stage-arena` · `showtime` | Secret-Setup · Bluffing Bidding | `slider` ยกป้ายสู้ราคา + `dossier` แอบส่องใบรับรองปลอม + `talk: negotiate` |
| **10** | **ผู้บรรยายกำลังโกหกคุณ** *(Do Not Obey The Narrator)* | `custom-2d` (ลูกศร/ตาขนาดยักษ์) · `stage-3d: void-grid` · `cinema-sub` | Fourth-Wall Meta · Defiance Tree (*Stanley Parable*) | `talk: custom` เถียงกับผู้บรรยายตรงๆ + กดฝ่าฝืนคำสั่งทุกทางเพื่อปลดล็อก 8 ฉากจบ |

---

#### หมวด 2: Solo Deep Interactive (12 เกม · 7–12 นาที · เดินแมป · อุปกรณ์ · เนื้อเรื่องเข้มข้น)
| # | ชื่อเกม (TH / EN) | Visual / Stage / Box | ฉากเริ่ม & โครงสร้าง | กลไกหลัก & อุปกรณ์ |
| :--: | :-- | :-- | :-- | :-- |
| **11** | **ด่านตรวจวีซ่าแดนมังกร** *(Border Inspector: Dragon Gate)* | `pixel-2d` · `stage-2d` หิมะตก · `retro-rpg` | Shift Briefing · Moral Dilemma Gauntlet (*Papers Please*) | `dossier` ตรวจพาสปอร์ต + `input` คีย์รหัสเขต + `talk: negotiate` (สินบน vs กฎหมาย) |
| **12** | **คดีแมวส้มกับปลาทูหายในหอ 404** *(Detective Whiskers: Case 404)* | `pixel-2d` (นักสืบ+แมว) · `stage-2d` · `retro-rpg` | Case-File · Hub-and-Spoke `map` 4 ห้อง | เดินสำรวจ + `scanner` จับโกหก + `evidence` ชูหลักฐานเปิดโปงกลางหอ |
| **13** | **ศึกชิงคำสารภาพ: ใครเขินก่อนแพ้!** *(Love-War: First to Blush Loses)* | `portrait` (`pngtuber`) · `stage-3d: rooftop` (sunset) · `vn-classic` | Secret-Setup · Mind-Game 5 ยก (*Kaguya-sama*) | `talk: flirt` (3 ทางแยก: เขิน/ช็อตฟีล/รุกกลับ) + `scanner` วัดชีพจรหัวใจ + `tensions` |
| **14** | **ห้องเชือดทนายฝึกหัด: คดีไมค์ระเบิด** *(Rookie Counsel: The Exploding Mic)* | `portrait` (`cutout`) · `stage-3d: courtroom` (**2.5D Hybrid**) · `courtroom` | Cold-Open · Trial + Cross-Exam (*Danganronpa / Ace Attorney*) | `recorder` กรอเทปหาเสียงแทรก + `evidence` ยิง Truth Bullet ชี้จุดขัดแย้ง + `talk: interrogate` |
| **15** | **แฮกเซิร์ฟเวอร์เกรดก่อนตีห้า** *(4 AM Grade Server Heist)* | `pixel-2d` · `stage-2d` เมทริกซ์ · `terminal` | Device-First · Hacking Puzzle + Stealth | `terminal` เจาะไฟล์ log + `input` พิมพ์คำสั่งแฮก + `talk: custom` ตอนอาจารย์โทรมาเช็ก! |
| **16** | **กระท่อมไพ่กระดาษและกฎที่ซ่อนอยู่** *(Cabin of Paper Cards)* | `custom-2d` (การ์ดมีชีวิต) · `stage-3d: dungeon` (noir) · `cinema-sub` | Cold-Open · Tabletop + Escape Room (*Inscryption*) | เล่นการ์ดผ่าน `choice` + ลุกเดินสำรวจห้อง (`map`) ไขรหัสตู้เซฟเพื่อแฮกกฎการ์ด! |
| **17** | **แชตลับตีสองในห้องปิดตาย** *(2 AM Locked-Room Group Chat)* | `portrait` (`pngtuber`) · `stage-3d: classroom` (night) · `chat-phone` | Device-First · Investigation via Phone (*Her Story*) | `phone` ค้นแชต/รูป/สายโทรเข้า + `input` ไขรหัสประตู + `evidence` ชี้ตัวคนร้าย |
| **18** | **ห้องสอบไลเซนส์จอมเวทสายปั่น** *(Chaotic Archmage Practical Exam)* | `custom-2d` (วงเวทหมุน `EP.ik2`) · `stage-3d: dungeon` · `comic-bubble` | Rulebook · 3-Stage Exam | `input` ร่ายคำคาถา + `minigame` ลากเส้นเชื่อมวงเวท + `talk: battle` ข่มขวัญกรรมการ |
| **19** | **กู้ระเบิดปลอมก่อนห้างปิด 90 วิ** *(Defuse the Mall Prank Bomb)* | `stickman-2d` (เหงื่อแตก) · `stage-3d: cyber-alley` · `terminal` | Cold-Open · Timed Puzzle | `device: custom` (แผงตัดสายไฟใน Sandbox!) + `dossier` คู่มือสายไฟ + `choice` จับเวลา |
| **20** | **คาเฟ่เที่ยงคืนของคนอกหัก** *(Midnight Heartbreak Espresso)* | `portrait` (`pngtuber`) · `stage-3d: cafe` (**2.5D Hybrid**) · `vn-classic` | Shift Briefing · Empathetic Mixology (*Coffee Talk*) | ชงเครื่องดื่มตามอารมณ์ลูกค้า (`slider` ความหวาน/เข้ม + `ItemAction`) แตก 6 ฉากจบซึ้ง/ฮา |
| **21** | **ยานกู้ภัยออกซิเจนเหลือ 12%** *(Escape Pod: 12% Oxygen)* | `blocky-3d` (ชุดนักบิน) · `stage-3d: spaceship` · `terminal` | Cold-Open · Hard Sci-Fi Survival | `terminal` จัดสรรไฟฟ้าระบบยาน + `slider` ปรับวาล์วแรงดัน + `minigame` ปะรอยรั่ว |
| **22** | **สำนักข่าวตีสอง: พาดหัวเปลี่ยนโลก** *(2 AM Newsroom: Print or Kill?)* | `portrait` (`cutout`) · `stage-3d: interrogation` · `courtroom` | Device-First · Media Ethics Thriller | `dossier` เช็กแหล่งข่าวปลอม + `recorder` ฟังคลิปหลุด + `talk: persuade` บรรณาธิการ |

---

#### หมวด 3: Serialized 3-Part Sagas (`follows` — 4 ซีรีส์ × 3 ตอน = 12 เกมต่อเนื่อง!)
> **ความเจ๋ง:** แต่ละซีรีส์เชื่อมต่อด้วย `StoryFollows` จริง — **จบตอน 1 แบบไหน ตอน 2 เปิดฉากด้วยผลกรรมนั้น และส่งต่อไปถึงตอนจบใหญ่ในตอน 3!**

##### 🕰️ Saga A: *คดีหอนาฬิกากลางทะเล (The Sea-Clock Tower Trilogy)* — แนวสืบสวน-ขึ้นศาล-วนลูป
| # | ตอน | Visual / Stage / Box | ฉากเริ่ม & กลไกเด่น |
| :--: | :-- | :-- | :-- |
| **23** | **Part 1: แขกคนที่เจ็ดบนเรือข้ามฟาก** *(The Seventh Guest)* | `portrait` (`cutout`) · `stage-3d: courtroom` · `vn-classic` | Secret-Setup (`oldLies`) · `map` สำรวจดาดฟ้าเรือ + `dossier` รายชื่อแขก → จบด้วยผู้ต้องสงสัย 3 สาย |
| **24** | **Part 2: ศาลเที่ยงคืนใต้หอนาฬิกา** *(Midnight Trial at the Tower)* | `portrait` (`cutout`) · `stage-3d: courtroom` · `courtroom` | `StoryFollows` รับผลจาก Part 1 · `evidence` ชูหลักฐาน + `recorder` เทปเสียงระฆัง + `talk: interrogate` |
| **25** | **Part 3: เข็มนาฬิกาที่ย้อนกลับ** *(When the Pendulum Reverses)* | `portrait` + `custom-2d` (ฟันเฟืองยักษ์) · `stage-3d: void-grid` · `cinema-sub` | `StoryFollows` รับผลจาก Part 2 · `minigame` หยุดฟันเฟืองเวลา + True Secret Ending เปิดเผยตัวบงการ! |

##### 🌃 Saga B: *บันทึกบาริสต้านครนีออน (Neon Barista Chronicles Trilogy)* — แนว Cyberpunk Mixology × Memory Hack (*VA-11 Hall-A*)
| # | ตอน | Visual / Stage / Box | ฉากเริ่ม & กลไกเด่น |
| :--: | :-- | :-- | :-- |
| **26** | **Part 1: แก้วแรกของคืนฝนกรด** *(First Pour in Acid Rain)* | `pixel-2d` · `stage-3d: cyber-alley` (**2.5D Hybrid**) · `vn-classic` | Shift Briefing · ผสมสูตรเครื่องดื่ม (`slider` + `ItemAction`) ล้วงความลับจากแฮกเกอร์หนีตาย |
| **27** | **Part 2: ชิปความทรงจำในถ้วยกาแฟ** *(Memory Chip in the Espresso)* | `pixel-2d` · `stage-2d` (persistent rain) · `terminal` | `StoryFollows` · `terminal` แกะไฟล์ความทรงจำลูกค้า + `talk: negotiate` กับสายลับองค์กร |
| **28** | **Part 3: รุ่งเช้าเหนือตึกคอร์ปอเรชัน** *(Dawn Over MegaCorp Tower)* | `pixel-2d` · `stage-3d: rooftop` (neon) · `terminal` | `StoryFollows` · `device: custom` แฮกสัญญาณเมือง + 6 ฉากจบกำหนดชะตานครนีออน |

##### ⚔️ Saga C: *พงศาวดารสติ๊กแมนทะลุมิติ (Stickman Unbound Trilogy)* — แนว Shonen Stickman Action × Meta Boss (*Alan Becker* × *Undertale*)
| # | ตอน | Visual / Stage / Box | ฉากเริ่ม & กลไกเด่น |
| :--: | :-- | :-- | :-- |
| **29** | **Part 1: ก้างปลาตื่นรู้กลางหน้ากระดาษ** *(Awakening on Canvas)* | `stickman-2d` (`clean` + ดาบ IK) · `stage-2d` สมุดโน้ต · `comic-bubble` | Fourth-Wall Meta · `minigame` หลบยางลบยักษ์ + `talk: battle` คุยกับผู้วาด |
| **30** | **Part 2: สังเวียนหุ่นเส้นสามมิติ** *(Arena of the Third Dimension)* | `stickman-2d` ปะทะ `blocky-3d` (**2.5D Hybrid**) · `stage-3d: stage-arena` · `comic-bubble` | `StoryFollows` · `minigame` ปัดป้องจังหวะ QTE + `choice` ไว้ชีวิตหรือลบบอส (Mercy vs Fight!) |
| **31** | **Part 3: ศึกสุดท้ายนอกกรอบ Sandbox** *(Final Boss Beyond the Frame)* | `custom-2d` (IK เต็มสูบ + aura) · `stage-3d: void-grid` · `comic-bubble` | `StoryFollows` · บอสจำว่าคุณเลือก Mercy/Fight ใน Part 1–2! + `talk: custom` + True Meta Ending |

##### 🕯️ Saga D: *คฤหาสน์ 7 วันห้ามเชื่อใคร (Seven Days at Hollow Manor Trilogy)* — แนว Gothic Mystery × Survival (*Zero Escape* × *Slay the Princess*)
| # | ตอน | Visual / Stage / Box | ฉากเริ่ม & กลไกเด่น |
| :--: | :-- | :-- | :-- |
| **32** | **Part 1: ประตูที่ไม่มีลูกบิด** *(The Door Without a Handle)* | `blocky-3d` (ถือไฟฉาย) · `stage-3d: dungeon` (horror) · `cinema-sub` | Cold-Open · `map` เดินสำรวจคฤหาสน์ + `input` ไขปริศนาประตู + `tensions` แขก 4 คน |
| **33** | **Part 2: พินัยกรรมในห้องใต้หลังคา** *(The Attic Will)* | `blocky-3d` · `stage-3d: interrogation` · `vn-classic` | `StoryFollows` · `dossier` พินัยกรรมปลอม + `scanner` วัดอุณหภูมิวิญญาณ + `choice` จับเวลาหักหลัง |
| **34** | **Part 3: คืนที่เจ็ดและคำสารภาพสุดท้าย** *(Night Seven: Final Confession)* | `blocky-3d` + `portrait` (**2.5D Hybrid**) · `stage-3d: dungeon` · `cinema-sub` | `StoryFollows` · `evidence` รวมหลักฐานจากทั้ง 3 ตอน + 8 ฉากจบรวม True Secret Ending |

---

#### หมวด 4: 2-Player Asymmetric Co-op & 1v1 Duel (6 เกม · 4–8 นาที · คู่หู/ดวล 1v1!)
> ใช้ `ApartFrame` + `roleBriefs[]` แจกข้อมูลไม่เท่ากันให้มือถือ 2 เครื่อง *(และเล่น Solo vs AI Partner/Rival ได้ด้วย!)*

| # | ชื่อเกม (TH / EN) | ประเภท | Visual / Stage / Box | กลไก 2 คน (Asymmetric / Duel) |
| :--: | :-- | :--: | :-- | :-- |
| **35** | **อย่าเพิ่งตัดสายสีแดง!** *(Don't Cut the Red Wire!)* | **Co-op 2 คน** | `stickman-2d` · `stage-3d: cyber-alley` · `terminal` | (*Keep Talking*-style) คนที่ 1 เห็น `device: custom` แผงระเบิด · คนที่ 2 ถือ `dossier` คู่มือบนมือถือ ต้องตะโกนบอกกันให้ทัน 60 วิ! |
| **36** | **โจรปล้นพิพิธภัณฑ์กับแฮกเกอร์หน้าจอ** *(Heist: Thief & Hacker)* | **Co-op 2 คน** | `pixel-2d` · `stage-2d` แผนผังเลเซอร์ · `terminal` | คนที่ 1 เดินในห้องเลเซอร์ (`choice` จับเวลา) · คนที่ 2 เห็นจอ CCTV & รหัสปิดกล้องต้องส่งรหัสช่วยเพื่อน! |
| **37** | **ศึกทนายปะทะอัยการ 1v1** *(Courtroom Duel: Defense vs Prosecution)* | **Duel 1v1** | `portrait` (`cutout`) · `stage-3d: courtroom` · `courtroom` | ต่างคนได้หลักฐานคนละชุดใน `roleBriefs` ผลัดกันชู `evidence` & พูด `talk: interrogate` ให้ AI ผู้พิพากษาชูคะแนน! |
| **38** | **ศึกแร็ปสดกลางลานจอดรถ** *(Parking Lot Freestyle Battle)* | **Duel 1v1** | `stickman-2d` (ถือไมค์+หมวก) · `stage-3d: stage-arena` · `comic-bubble` | ดวลไมค์/พิมพ์คำคล้องจองใส่กัน (`talk: battle`) พร้อมคำบังคับประจำยก + เอฟเฟกต์ไฟลุกเมื่อคอมโบติด! |
| **39** | **ศึกจีบข้ามโต๊ะ: ใครหลุดยิ้มก่อนแพ้** *(Tabletop Flirt Duel 1v1)* | **Duel 1v1** | `portrait` (`pngtuber`) · `stage-3d: cafe` · `chat-phone` | 2 คนสลับส่งมุกจีบ/ปั่นประสาท (`talk: flirt`) โดยมี `scanner` เกจใจสั่นวัดว่าใครเขินจนหลุดก่อน! |
| **40** | **นักบินกับหอบังคับการในพายุ** *(Cockpit & Tower in Zero Visibility)* | **Co-op 2 คน** | `blocky-3d` · `stage-3d: spaceship` · `cinema-sub` | คนนึงคุม `slider` ระดับปีก/ความเร็ว · อีกคนอ่าน `scanner` เรดาร์พายุช่วยนำร่องลงจอดฉุกเฉิน! |

---

#### หมวด 5: Party Host + Phones (`3–16 คน` · 6 เกม · 5–10 นาที · จอใหญ่ + มือถือไร้คนตกรอบ!)
| # | ชื่อเกม (TH / EN) | Visual / Stage / Box | แรงบันดาลใจ | กลไกปาร์ตี้ |
| :--: | :-- | :-- | :-- | :-- |
| **41** | **โต๊ะไพ่โกหกหลังเที่ยงคืน** *(Midnight Liar's Table)* | `blocky-3d` (หน้ากาก) · `stage-3d: interrogation` · `cinema-sub` | *Liar's Bar* | ผลัดกันวางเดิมพัน (`slider`) + บลัฟด้วยเสียง (`talk: persuade`) คนอื่นกดจับโกหก → แพ้โดนรูเล็ตน้ำพริก! |
| **42** | **คลื่นจิตตรงกันไหม? (Spectrum Guess)** *(Mind-Wavelength Showdown)* | `stickman-2d` · `stage-3d: stage-arena` · `showtime` | *Wavelength* | คนใบ้ได้จุดบนสเกล 0–100 (เช่น *"เย็นชา ↔ คลั่งรัก"*) พูดคำใบ้ 1 คำ ทั้งห้องเลื่อน `slider` ทายพร้อมกัน! |
| **43** | **รันเวย์แฟชั่น 60 วิ: ธีมไปซื้อแกง** *(60s Runway: Street-Food Couture)* | `blocky-3d` (แต่งสี/หมวก/พร็อพ) · `stage-3d: stage-arena` · `showtime` | *Dress to Impress* | เลือกชุด+พร็อพใน 30 วิ แล้วขึ้นเวทีพรีเซนต์ให้ทั้งห้องกดโหวตคะแนน + ปาการ์ดป่วน! |
| **44** | **โรงแรม 100 ประตู: ไฟกะพริบแล้วซ่อน!** *(Hotel 100 Doors: Hide Together!)* | `blocky-3d` (ไฟฉาย) · `stage-3d: dungeon` · `cinema-sub` | *Roblox Doors* | เดินเปิดประตูทีละบาน ไฟกะพริบต้องตัดสินใจใน 6 วิว่าจะซ่อนตู้หรือผลักเพื่อนบัง! |
| **45** | **ทีมเก็บขยะอวกาศห้ามทำของแตก** *(Space Scrap Crew: Don't Drop It!)* | `blocky-3d` (นักบิน) · `stage-3d: spaceship` · `terminal` | *R.E.P.O.* | เล่น `minigame` เลี้ยงสมดุลกล่องของมีค่า + `slider` โหวตแบ่งส่วนแบ่งเงิน (ใครโลภมากพาทีมล่ม!) |
| **46** | **วิลล่าหาคู่แต่ทุกคนมีปมลับ** *(Secret-Chaos Dating Villa)* | `portrait` (`pngtuber`) · `stage-3d: cafe` · `vn-classic` | *Love Island / Yam* | ทุกคนถือความลับใน `SecretGoals` + `cast tensions` 3 คู่ คุยจีบ-ปั่นดราม่าแล้วโหวตเปิดโปงกลางวิลล่า |

---

#### หมวด 6: Online Social Deduction (`3–8 คน` · 4 เกม · 5–8 นาที · บทลับต่างคนต่างจอ!)
| # | ชื่อเกม (TH / EN) | Visual / Stage / Box | แรงบันดาลใจ | กลไกบทลับ (`roleBriefs` + `SecretGoals`) |
| :--: | :-- | :-- | :-- | :-- |
| **47** | **สายลับในร้านหมูกระทะ** *(Spyfall: Who Doesn't Know Where We Are?)* | `stickman-2d` · `stage-3d: cafe` · `chat-phone` | *Spyfall* | ทุกคนรู้สถานที่ลับยกเว้น 1 คนที่เป็นสายลับ! ผลัดกันถามคำถาม 1 ประโยค จับพิรุธให้ได้ใน 5 นาที |
| **48** | **คืนเดียวรู้เรื่อง: ใครคือตัวปลอม?** *(One Night Impostor: Who Swapped Roles?)* | `pixel-2d` · `stage-3d: dungeon` (**2.5D Hybrid**) · `retro-rpg` | *One Night Werewolf* | แจกบทลับ (*นักสืบ / โจรสลับไพ่ / ตัวปลอม / คนบ้า*) มีเวลาถกกัน 4 นาทีแล้วโหวตชี้ตัวพร้อมกันครั้งเดียวจบ! |
| **49** | **รหัสลับสายลับสองสี** *(Secret Codenames: One-Word Clue)* | `portrait` (`cutout`) · `stage-3d: cyber-alley` · `courtroom` | *Codenames* | หัวหน้าทีมใบ้ได้แค่ "1 คำ + 1 ตัวเลข" เชื่อมหลักฐานบนกระดาน หลบคำต้องห้ามให้ได้! |
| **50** | **ประชุมบอร์ดลับ: ใครคือไส้ศึก?** *(Shadow Boardroom: Catch the Mole)* | `blocky-3d` · `stage-3d: courtroom` · `showtime` | *Blood on the Clocktower* | ผู้บริหาร 1 คนเป็นไส้ศึกที่รู้ข้อมูลปลอมจาก `dossier` ลับ ทุกคนต้องเปิด `terminal` เทียบตัวเลขและโหวตไล่ออกก่อนบริษัทเจ๊ง! |

---

## 6. Verification & Dogfooding Protocol (Zero-Mock Guarantee)

ทุก Wave ต้องผ่านเกณฑ์นี้ก่อน merge เข้า `dev`:
1. **Contract & Parity Tests:** `packages/contracts` (Zod strict) + `services/worker` (Pydantic parity) + `VITEST_MAX_WORKERS=4 pnpm -s check` (0 failures).
2. **Security & Budget Gates:**
   - Main web chunk size delta `< +15 KB` gzipped (verify `three` อยู่ใน lazy chunk เท่านั้น).
   - Sandbox security test suite ยืนยัน 6/6 controls (API lockdown, `400ms` kill, canvas resize lock, circuit breaker, CSP, `prefers-reduced-motion`).
3. **Wave 6 Automated QA (`eval-rigs.mjs` + `play_test`) สำหรับครบทั้ง 50 เกม:**
   - ทุกเกม (50/50) ผ่าน `findStoryProblems()` = `0 errors`, ทุก Ending reachable (`play_test`), 4 ซีรีส์ (`follows`) เชื่อม `openings` ครบทุก Ending ของตอนก่อน.
   - ทุก Rig / Minigame / Custom Device ผ่าน headless Playwright eval (`<4ms/frame`, real lip-sync pixel delta, finishable win/lose) + ตรวจภาษา TH/EN + DMCA-safe check.

