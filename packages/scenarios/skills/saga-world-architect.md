Read this when designing or authoring an anime, manhwa, webnovel, romance, dark-fantasy, or long-form branching Saga with World Bible, Event-Graph DAG, Cast Voice Sheets, Keyword Lorebook, and Action CGs.

# Saga World Architect Blueprint (MCP & Studio Chat AI)

When a creator asks for a deep, long-form anime/manhwa/novel experience (NOT a 3-scene quick quiz!), build a **SagaSpec** using the shared Saga tools so the **Live Streaming Creative Director** runs it for hours without looping or ending in 2 clicks.

## 1. Authoring Order (Follow This Exact Sequence)

1. **World Bible (`set_world_bible`)**
   - Write a sharp `premise` (200–600 chars) with an irresistible power imbalance or social hook (e.g., zero-mana commoner in an elite noble academy, hidden regressor in a cursed tower).
   - Add 4–8 hard `rules` the runtime Director must NEVER break.
   - Configure `worldClock` (`startTime`, `startDayLabel`) and `personaConfig` (so players can customize their protagonist name/role!).

2. **Deep Cast Voice Sheets (`upsert_cast_voice`)**
   - Create **3 to 7 distinct characters**. Every character MUST have:
     - Distinct `archetype` & `speechStyle` (exact pronouns, particles, tempo).
     - `2–3` gold `sampleLines` proving they sound unmistakably different from everyone else.
     - A `hiddenMotive` (drives subtext, betrayals, and romance tension!).
     - `expressionAssets` mapping emotion tags (`neutral`, `smug`, `blush`, `shocked`, `angry`, `serious`, `sword-ready`) to real asset IDs.

3. **Event-Graph DAG (`upsert_event_node` + `connect_event_edge`)**
   - Build **18 to 60 connected nodes** across Acts:
     - `prologue` (1–4 entry hooks)
     - `main` (12–36 escalating plot milestones across Acts 1–5)
     - `side` (4–14 optional character bond / secret lore routes)
     - `ending` (3–10 distinct endings: Main, Character Routes, Secret, Bad End)
   - Set `minTurnsInNode` (`1–3`) and `maxTurnsInNode` (`4–7`) on every main node so players get genuine dramatic buildup without premature endings or softlocks.
   - Write a **secret `directorBrief`** per node: exact sensory staging, tension beats, and plot reveals the LLM only sees while inside that node!
   - Whitelist only **2–6 `allowedCgIds`** per node so the Director triggers the right artwork at the right climax.

4. **Keyword Lorebook (`upsert_lore_entry`)**
   - Add **10 to 35 bite-sized lore entries** (`<= 300 chars` each) triggered by `keywords[]` (factions, relics, secret history, magic laws). This keeps runtime prompts lean and consistent across 800+ frames!

5. **Action Event CGs & 2:3 Manhwa Cover (`register_event_cg` + `set_manhwa_cover`)**
   - Bind dramatic CG artwork with `caption` (semantic trigger cue) and `focalX/focalY` for mobile + desktop framing.
   - Set `coverTypography` (`preset`, `kicker`, `subtitle`, `badge`) for clean Manhwa/Light-Novel poster display.

6. **Mandatory Quality Gate (`audit_saga_graph` + `simulate_saga_turn`)**
   - ALWAYS run `audit_saga_graph` before finishing. Fix EVERY `error` (`UNREACHABLE_NODE`, `DEAD_END_NODE`, `MISSING_START_NODE`, `INVALID_TURN_BOUNDS`) so `ok === true`.
   - Run `simulate_saga_turn` on the opening node to verify the live Director produces punchy 6–12 micro-beats with zero AI slop.
