Read this when tuning pacing, impact, screen juice, camera rhythm, or making a climax feel tactile and unforgettable.

Flat scenes treat every line with the same energy. Great game feel reserves maximum impact for the one beat that earns it.

- **Use three impact tiers (never fire Tier 3 twice in a row):**
  - **Tier 1 (Micro):** subtle `pop`, `sweat`, `notes`, or `plop` SFX for small beats and banter.
  - **Tier 2 (Turn):** `snap` camera zoom, `bang` / `ask` over-head cue, `spot` light, or `chime` when a clue clicks or a bluff lands.
  - **Tier 3 (Climax):** `shake` + `flash` / `lines` + `boom` / `slam` + character `lunge` or `knock` — spend this only on verdicts, betrayals, objections, or boss hits.
- **Silence is your loudest effect:** put an empty `effects: []` and `music: 'quiet'` on the 1–2 lines right before a reveal so the drop hits twice as hard.
- **Beat-to-action alignment:** attach SFX and `at: 0.3–0.6` offsets to the exact moment the punchline lands instead of firing everything at `at: 0`.
- **Respect player comfort:** never strobe or stack `flash` + `glitch` back-to-back across consecutive lines; the engine scales down automatically under `prefers-reduced-motion`, so keep dialogue readable even without animation.
