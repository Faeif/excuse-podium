Read this when building interactive Canvas 2D minigames (`put_widget` kind `'minigame'`) or custom interactive devices (`kind: 'device'`).

A great web minigame respects the player's intelligence: 2 seconds to understand, 10–25 seconds of genuine tactile skill or deduction to win or lose on both phone touchscreens and desktop mice/keyboards.

## HARD ANTI-SLOP RULES (MANDATORY)

1. **NEVER build lazy baby-games:** DO NOT make "drag a slider to target number 50", "tap once inside a static green rectangle", or single-click progress bars. Those insult the player's intelligence.
2. **NEVER spoil or leak the answer:** Never print the winning number, passcode, or exact solution inside instructions, knobs, or faint hints. Give rules or feedback signals (like Mastermind bulls/cows, heat/cold radar, wire-color logic rules, or boss attack telegraphs) so the player genuinely earns the win.
3. **Always maintain rich stateful gameplay inside the closure** (outside `drawGame`): track player position, enemies/hazards, combo/lives (`hp`), multi-stage progress (e.g. 3/3 locks cracked or 5 waves survived), hit-flash particles, and clear win/lose states.

## PROVEN HIGH-CRAFT GENRE PATTERNS (pick one that fits the story)

- **Cyber/Hacking:** 3×3 or 4×4 Rotating Circuit Grid, Signal Packet Interception (moving firewall nodes + 3-stage breach), or Simon-Says Encrypted Sequence Lock (remember 4–5 flashes and tap in order).
- **Mystery/Heist:** Logic Wire-Cut Panel (3 clues + 4 colored wires + countdown), Mastermind 4-Digit Vault Deduction (green = right spot, yellow = wrong spot, 5 tries), or Stealth Vision-Cone Sneak (hold/drag to move behind sweeping guard cones).
- **Action/RPG/Boss Duel:** 3-Stage Directional Parry & Counter (boss telegraphs Left/Center/Right strike → tap/press matching shield before impact, 3 hits to break boss guard, 3 HP for player), or Top-Down Bullet/Hazard Dodge Arena (move with pointer/arrows for 15s while collecting 5 energy cores).
- **Comedy/Cooking/Chaos:** Multi-Burner Grill/Kitchen Rush (items cook from raw → golden → burnt; tap at golden peak across 4 slots to serve 6 perfect orders before timer ends).

## TECHNICAL CONTRACT

- **Minigame signature:** `function drawGame(ctx, game)` where `game` provides `{ width, height, ms, t, leftMs, taps, pointer, keys, knobs, finish(outcome, score) }`.
  - Consume `game.taps` safely by tracking `let seenTaps = 0;` and processing `for (; seenTaps < game.taps.length; seenTaps++)` so each tap fires ONCE (never re-triggering on subsequent frames!).
  - Call `game.finish('great' | 'win' | 'lose', score)` once the player wins or runs out of lives.
  - Design for exact logical `game.width × game.height` (`640×360` default, 1:1 coordinate space) with >=48px touch targets, crisp high-contrast HUD, and <=4ms/frame (zero `shadowBlur`, zero DOM/network APIs).
- **Custom Device signature:** `function drawDevice(ctx, dev)` where `dev` provides `{ width, height, ms, taps, pointer, keys, meters, clues, knobs, emit(result) }`.
- **Built-in helpers:** `EP.lerp`, `EP.clamp`, `EP.ease`, `EP.noise`, `EP.spring`, `EP.ik2`, `EP.limb`, `EP.mouth`.
