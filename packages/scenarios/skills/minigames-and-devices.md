Read this when building interactive Canvas 2D minigames (`put_widget` kind `'minigame'`) or custom interactive devices (`kind: 'device'`).

A great web minigame takes 2 seconds to understand and 5–15 seconds to win or lose on both phone touchscreens and desktop mice.

- **Minigame signature:** `function drawGame(ctx, game)` where `game` provides `{ width, height, ms, t, leftMs, taps, pointer, knobs, finish(outcome, score) }`.
  - Call `game.finish('great' | 'win' | 'lose', score)` once the player wins or fails. If the timer expires without calling `finish`, the host resolves `'lose'`.
  - Always draw a clear 2–4 word objective and live progress bar inside the canvas.
  - Use large tap targets (>= 48px) so players on mobile never mis-tap.
- **Custom Device signature:** `function drawDevice(ctx, dev)` where `dev` provides `{ width, height, ms, taps, pointer, meters, clues, knobs, emit(result) }`.
  - Examples: bomb-defusal wire panel, ghost EMF radar, safe dial, potion mixer, spaceship power grid.
- **Use built-in `EP.*` helpers** (`EP.lerp`, `EP.clamp`, `EP.ease`, `EP.noise`) and stay under 4ms/frame with zero network/DOM calls.
