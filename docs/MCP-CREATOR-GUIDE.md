# Excuse Podium — Open Game Engine & MCP Creator Guide

> **For both Humans & AI Agents (Claude Desktop, Cursor, Codex, Gemini, ChatGPT via MCP, and Studio Chat AI).**  
> Read this guide to see every tool, visual style, interaction mode, device, sandbox kit, and progressive skill available in Excuse Podium.

---

## 1. Fast Workflow (How Any AI Should Build a Great Game via MCP)

1. **Read the right skills first** with `read_skill` (don't guess rules!):
   - New game / non-excuse mechanics → `game-mechanics`, `viral-hooks`, `game-feel`
   - Visual skin / 2D / 3D actors → `visual-styles`, `anime-and-trope-craft`
   - Dialogue quality → `human-dialogue`, `thai-talk`
   - Custom math rigs / minigames / devices → `actor-rigs`, `minigames-and-devices`, `own-effects`
   - Multiplayer (`2P Co-op`, `Party 3–16`, `Social Deduction`) → `party-chaos`
   - Multi-part sequels → `parts`
2. **Create or open a story:** `new_story` → `set_story` → `set_theme`.
3. **Add cast & visuals:** `put_character` (set `visual`, `speechExamples`, `stressResponse`, `tensions`).
4. **Build scenes with mixed mechanics:** `put_scene` (`go`, `ask` with `timerSec`/`watchers`/`talk` multi-outcome, `evidence`, `input`, `slider`, `minigame`) + `put_thing` / `put_item` (`device`, `action`) + `set_deals` + `set_map`.
5. **Add custom rigs / minigames / persistent effects (optional):** `put_actor_rig`, `put_widget`, `put_effect`.
6. **Direct climax beats:** `direct_line` (45 effects, 12 shots, 54 SFX, 24-keyframe `moves`, `music`, `mood`).
7. **Always verify before finishing:** call `play_test` and confirm `left_to_do` is empty (`0 problems`, all endings reachable).

---

## 2. Complete MCP Tools Reference (`STORY_TOOLS` + Connector)

| Tool | Purpose |
| :-- | :-- |
| `list_stories` / `open_story` / `new_story` | Manage and inspect your stories + remaining problems |
| `read_skill` | Load any of the 22 specialized craft skills on demand |
| `find_pictures` | Search built-in backdrops, portraits, and prop assets |
| `set_story` | Set title, tagline, synopsis, mood, genre, cover, words, rules, helper |
| `set_theme` | Set `boxStyle` (8 styles), `font` (5), `hudStyle` (6), and contrast-safe hex palette |
| `put_character` / `remove_character` | Define cast + `visual` (`portrait`, `stickman-2d`, `pixel-2d`, `blocky-3d`, `custom-2d`), `speechExamples`, `stressResponse`, `tensions` |
| `put_meter` / `remove_meter` | Up to 3 custom meters (HP, Trust, Heartbeat, Cash, Suspicion, etc.) |
| `put_scene` / `remove_scene` | Create scenes + `stageVisual` (`backdrop`, `stage-2d`, `stage-3d`) + 6 `after` interaction modes |
| `put_thing` / `remove_thing` | Place interactive objects/doors/switches/devices in a scene |
| `put_item` / `remove_item` | Create bag items, `StoryDevice` (`phone`, `terminal`, `dossier`, `recorder`, `scanner`, `custom`), and active `ItemAction` |
| `set_deals` / `set_map` / `set_old_lies` / `set_openings` | Configure trades/shops, free-roam room maps, pre-story lies `{lie}`, and multi-part `follows` openings |
| `put_ending` / `remove_ending` | Up to 8 conditional endings (`good`, `bad`, `funny`, `secret`) + trophy `keepsake` |
| `put_effect` / `remove_effect` | Custom Canvas 2D effects (`scope: line \| scene`, `layer: back \| front`) |
| `put_actor_rig` / `remove_actor_rig` | Custom Canvas 2D / Math actor rig (`drawActor(ctx, actor)`, 16KB + `EP.*` kit) |
| `put_widget` / `remove_widget` | Custom interactive Canvas 2D `minigame` (`drawGame`) or `device` (`drawDevice`), 16KB + `EP.*` kit |
| `direct_line` | Fine-tune camera shots, 45 effects, 54 SFX, 24-keyframe moves, voice tone, music, mood |
| `play_test` | Monte Carlo reachability check confirming every route & ending works |

---

## 3. Sandbox `EP.*` Built-In Math & Rig Kit (0 Chars From Your 16KB Budget)

Inside `put_actor_rig` (`drawActor`), `put_widget` (`drawGame` / `drawDevice`), and `sandbox-box.html`:
- `EP.ik2(root, target, l1, l2, bend)` — 2-bone analytical inverse kinematics
- `EP.limb(ctx, a, b, width)` — crisp rounded limb segment
- `EP.mouth(ctx, x, y, open, mood, fill)` — live voice lip-sync mouth
- `EP.spring(curr, target, vel, k, d, dt)` — spring-damper physics `[val, vel]`
- `EP.lerp(a, b, t)`, `EP.clamp(v, lo, hi)`, `EP.ease(t)`, `EP.noise(x, y)`

Security bounds enforced automatically: opaque sandboxed iframe (`allow-scripts` only), CSP `default-src 'none'`, Worker API lockdown (no network/WASM/storage/OffscreenCanvas allocation), `720×720` max canvas, `400ms` frame watchdog, `16KB` per rig/widget, `96KB` total custom code per story, and 2-crash circuit breaker fallback.
