# Excuse Podium — Open Game Engine & MCP Creator Guide

Live interactive documentation portal: **`/docs`** (and `/create/guide`)  
Machine-readable LLM reference: **`/llms.txt`**  
Live MCP Endpoint (Streamable HTTP + OAuth 2.1): **`/api/mcp`**

## 60-Second MCP Setup

Add Excuse Podium to your MCP client (`Claude Desktop`, `Cursor`, `Antigravity`, or `Codex`):

```json
{
  "mcpServers": {
    "excuse-podium": {
      "url": "https://ep-web-766whykjgq-as.a.run.app/api/mcp"
    }
  }
}
```

Sign in via OAuth when prompted, then ask your AI agent to read the skills via `read_skill` and build a complete game end-to-end.

## Core Capabilities (All Live in Runtime)

| Layer | Shipped Primitives |
| --- | --- |
| **Visual Actors** | Viral 2.5D Cel-Shaded `stickman-2d` (10 outfits, 10 hair/hats/masks, 5 eye styles, 15 props, ground shadow), 32×48 outlined `pixel-2d`, Roblox-R6 toon `blocky-3d`, `portrait` (PNGTuber/cutout), sandboxed `custom-2d` (`drawActor`) |
| **3D / 2.5D Worlds** | 15 toon-shaded shadowed Three.js stages: `backyard-fence`, `voxel-meadow`, `bank-vault`, `toon-porch`, `donut-street`, `courtroom`, `interrogation`, `classroom`, `rooftop`, `dungeon`, `cyber-alley`, `spaceship`, `cafe`, `stage-arena`, `void-grid` |
| **UI Themes** | 9 `boxStyle` presets (`viral-shorts`, `showtime`, `vn-classic`, `comic-bubble`, `retro-rpg`, `chat-phone`, `terminal`, `cinema-sub`, `courtroom`), 5 fonts, 6 HUD styles |
| **Interactions** | Timed `ask` + `watchers`, multi-outcome `talk` (7 modes), `evidence`, `input`, `slider`, interactive sandbox `minigame` (`drawGame`) |
| **Devices & Multiplayer** | `phone`, `terminal`, `dossier`, `recorder`, `scanner`, `custom` (`drawDevice`), active `item.action`, 3-part `StoryFollows` sagas, per-seat private `roleBriefs` on player phones |

## Verification Gate
Always run `play_test` via MCP (or `node scripts/eval-rigs.mjs` locally) before publishing to guarantee zero unreachable endings, zero dead references, and zero template slop.
