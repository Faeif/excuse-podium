Read this when designing gameplay beyond classic excuse-making, choosing how the player answers a scene, or wiring devices and active items.

A great scene chooses the interaction that matches the player's fantasy. Excuse Podium is not limited to excuses.

- **Pick the right `after.kind` per scene:**
  - `ask` (`options` + optional `say`): branching choices, timed pressure (`timerSec` + `timeoutNext`), and `watchers` (avatars who notice the pick). For free talk, set `say.mode` (`persuade`, `interrogate`, `flirt`, `negotiate`, `battle`, `custom`), a sharp `say.goal`, a hidden `say.rubric`, and 2–4 `say.outcomes[]` instead of only believed/doubted.
  - `evidence`: courtroom or detective contradiction — the player presents a held item from their bag (`matches[]` + `wrong`).
  - `input`: riddles, door passcodes, spell incantations, or terminal commands. Evaluates deterministically at `$0` with aliases (`accepted[]`), `hint`, and `maxTries`.
  - `slider`: haggling, betting, valuation, frequency tuning, or spicy/sweet dial (`min`, `max`, `step`, `unit`, `ranges[]`).
  - `minigame`: a 5–15 second interactive canvas widget (`widgetId`) returning `great | win | lose` to branch the story.
- **Give items real agency (`device` and `action`):**
  - Use `device` for `terminal` (files + alphanumeric password), `dossier` (multi-page case files with highlights), `recorder` (audio clips + radio `targetFreq`), `scanner` (needle bound to a live `meterId`), or `custom` widget.
  - Use `action` for active bag use (`consumable`, meter `change`, `gives`, `reply`, optional `next` jump).
- **Mix at least two interaction modes in a 6+ scene story** so players feel pace shifts instead of clicking identical buttons every turn.
