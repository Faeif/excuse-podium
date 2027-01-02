Read this when designing gameplay beyond classic excuse-making, choosing how the player answers a scene, or wiring devices and active items.

A great scene chooses the interaction that matches the player's fantasy and respects the player's intelligence.

## ZERO-SPOILER PUZZLE RULE (MANDATORY)

- **NEVER leak answers in `placeholder` or `hint`!** For `input`, `terminal`, and `phone.lock`:
  - `placeholder` MUST only describe format (e.g. `"กรอกรหัส 4 หลัก..."`, `"พิมพ์ชื่อผู้ต้องสงสัย..."`, `"Enter 4-digit PIN..."`) — NEVER put the real answer or a near-copy of the answer as faint placeholder text!
  - Put actual clues inside scene dialogue, inspectable `things`, `dossier` pages, `phone.chats`, or `phone.notes` so the player genuinely pieces them together.
  - `hint` should point to WHERE the clue is hidden (e.g. `"ลองดูเวลาที่ข้อความสุดท้ายถูกส่งในมือถือ"`), never hand over the literal solution.
- **Avoid lazy "drag slider to exact target X" puzzles.** Only use `slider` for meaningful judgment/risk-reward decisions (haggling price vs patience, bribe amount vs suspicion, voltage risk vs reward) where multiple ranges have distinct story consequences.

## INTERACTION MODES (`after.kind`)

- `ask` (`options` + optional `say`): branching choices, timed pressure (`timerSec` + `timeoutNext`), and `watchers`. For free talk, set `say.mode` (`persuade`, `interrogate`, `flirt`, `negotiate`, `battle`, `custom`), a sharp `say.goal`, a hidden `say.rubric`, and 2–4 `say.outcomes[]`.
- `evidence`: courtroom or detective contradiction — player presents a held item from their bag (`matches[]` + `wrong`).
- `input`: riddles, door passcodes, deduction answers, or terminal commands (`accepted[]`, non-spoiling `hint`, `maxTries`).
- `slider`: strategic haggling, betting, risk allocation (`min`, `max`, `step`, `unit`, `ranges[]`).
- `minigame`: a 10–25 second stateful Canvas 2D arcade/puzzle widget (`widgetId`) returning `great | win | lose` — ALWAYS read `minigames-and-devices` first and never build single-bar baby games.

## AGENCY & PACING

- Give items real agency via `device` (`terminal`, `dossier`, `recorder`, `scanner`, or `custom` widget) and `action` (`consumable`, `change`, `gives`, `reply`, optional `next`).
- Mix at least two interaction modes in a 6+ scene story so players feel real gameplay variety.
