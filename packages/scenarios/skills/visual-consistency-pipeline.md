Read this when generating multi-asset Saga artwork, character expression packs, consistent action CGs, or start-to-end video cutscenes.

# Visual Consistency Pipeline (Purist-Grade Multi-Asset Craft)

Great anime/manhwa sagas live or die by visual consistency. Players immediately notice when a heroine's hair color, eye shape, or uniform changes between scenes. Follow this strict 5-step Anchor Reference Pipeline whenever you create artwork via MCP (`list_media_models`, `draw_picture`, `draw_face`, `edit_picture`, `film_clip`).

## Step 1 — Inspect Live Media Models First

Always call `list_media_models` before spending creator coins so you know the exact model IDs, coin costs per image/reference, and video durations available in the workspace.

## Step 2 — Lock the World Style Anchor + Cast Reference Sheets

1. Establish ONE consistent art-direction prompt block (rendering medium, line weight, lighting palette, era/costume motif) and reuse it verbatim across every asset in the story.
2. Generate each lead character's `neutral` master portrait first (`draw_picture` with `kind: "character"`, `transparent: true`, `aspect_ratio: "2:3"`).
3. Save that returned `own.character.<id>` asset ID as the canonical Reference Anchor for the character.

## Step 3 — Branch Expressions & Outfits from the Anchor

- For facial expression packs (`teasing`, `angry`, `blush`, `shocked`, `sad`), prefer `draw_face` (or `edit_picture` referencing the exact neutral portrait) so hair silhouette, outfit collars, and lighting stay 100% locked.
- Never invent a character from scratch twice. Always pass their anchor portrait in `like: ["own.character.<id>"]` and describe only what changes (pose, expression, lighting, prop).

## Step 4 — Compose Multi-Character Action Event CGs

- When drawing a dramatic Action Event CG (`kind: "place"`, `aspect_ratio: "16:9"`), pass up to 4 anchors in `like`:
  - `picture 1`: Heroine / Rival character anchor
  - `picture 2`: Protagonist / Second character anchor
  - `picture 3`: Environment backdrop anchor
- Describe camera angle (low-angle dutch tilt, over-the-shoulder duel, dramatic rim lighting), motion blur, and energy VFX in English (<=400 chars), then bind the result using `register_event_cg`.

## Step 5 — Animate Key Climax Cutscenes & Audit

- For opening hooks or Act climaxes, call `film_clip` using the rendered keyframe as `place` (and optional `end_frame` for smooth camera/action transitions), then attach the clip to the Event Node via `set_node_video` (or `set_saga_openings` for scripted cold-open beats).
- Before publishing, ALWAYS run `audit_saga_graph` to verify zero unreachable nodes, zero dead ends, valid opening routes, and valid CG/cast references.
