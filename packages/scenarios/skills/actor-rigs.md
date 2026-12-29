Read this when writing custom Canvas 2D / Math actor rigs with `put_actor_rig` (`function drawActor(ctx, actor)`).

Your code runs inside a hardened Web Worker sandbox with an OffscreenCanvas (max 720×720) and a 400ms frame watchdog. Keep each frame under 4ms.

- **Use the built-in `EP.*` Rig Kit (0 chars of your 16,000-char budget):**
  - `EP.ik2(root, target, L1, L2, bend)` — 2-bone analytical inverse kinematics returning `{ x, y }` elbow/knee.
  - `EP.limb(ctx, a, b, width)` — crisp rounded limb segment.
  - `EP.mouth(ctx, x, y, open, mood, color)` — lip-synced mouth (`open` 0..1, `mood`: `'neutral' | 'roast-laugh' | 'shocked-rage' | 'facepalm-done'`).
  - `EP.spring(curr, target, vel, k, d, dt)` — returns `[nextVal, nextVel]` for bouncy hair, capes, or accessories.
  - `EP.lerp(a, b, t)`, `EP.clamp(v, lo, hi)`, `EP.ease(t)`, `EP.noise(x, y)`.
- **What `actor` gives you every frame:** `{ width, height, ms, t, mouth, pose, speaking, prop, knobs, taps }`.
- **Quality gates your rig must pass:**
  - Always draw inside `[0..width, 0..height]` with visible contrast (`2%–85%` coverage).
  - Visually react to BOTH `actor.mouth` (`0` vs `0.8`) AND all 4 `actor.pose` values.
  - Never allocate huge typed arrays, call `fetch`/`WebSocket`/`eval`, or write `while (true)` loops.
