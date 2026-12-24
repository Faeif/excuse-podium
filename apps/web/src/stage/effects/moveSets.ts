import type { MoveStep, StagedMove } from '@ep/contracts'
import { type Placing, putKey } from './moves.ts'

/** Added to where they stand; size is a part of their own. */
type Step = Pick<MoveStep, 'at'> & Partial<MoveStep>

/** Ready-made moves, to be changed key by key. */
const MOVE_SETS = {
  fromLeft: [{ at: 0, x: -130 }, { at: 0.35 }],
  fromRight: [{ at: 0, x: 130 }, { at: 0.35 }],
  toLeft: [{ at: 0.5 }, { at: 0.95, x: -130 }],
  toRight: [{ at: 0.5 }, { at: 0.95, x: 130 }],
  hop: [{ at: 0 }, { at: 0.1, y: -14 }, { at: 0.2 }, { at: 0.3, y: -9 }, { at: 0.4 }],
  lunge: [{ at: 0 }, { at: 0.12, size: 92 }, { at: 0.25, size: 165, y: 30 }],
  sway: [
    { at: 0 },
    { at: 0.25, tilt: -6 },
    { at: 0.5, tilt: 6 },
    { at: 0.75, tilt: -6 },
    { at: 1 },
  ],
  float: [{ at: 0 }, { at: 0.5, y: -12 }, { at: 1 }],
  faint: [{ at: 0.2 }, { at: 0.35, tilt: -8 }, { at: 0.6, tilt: 88, y: 6 }],
  sneak: [
    { at: 0, x: -24, y: 18 },
    { at: 0.25, x: -16, y: 14 },
    { at: 0.5, x: -8, y: 18 },
    { at: 0.75, y: 14 },
    { at: 1, x: 6, y: 18 },
  ],
} as const satisfies Record<string, readonly Step[]>
export type MoveSetId = keyof typeof MOVE_SETS
export const MOVE_SET_IDS = Object.keys(MOVE_SETS) as MoveSetId[]

interface Stage {
  who: string
  stands: Placing
  frames: number
}

/** Plays steps from where somebody stands, however large they are there. */
export function moveOf(
  { steps, jerky }: { steps: readonly Step[]; jerky: boolean },
  { who, stands, frames }: Stage,
): StagedMove {
  const empty: StagedMove = { who, keys: [], ...(jerky && { jerky }) }
  return steps.reduce((move, { at, x = 0, y = 0, size = 100, tilt = 0, pose }) => {
    const placing = {
      x: stands.x + x,
      y: stands.y + y,
      size: (stands.size * size) / 100,
      tilt: stands.tilt + tilt,
      ...(pose && { pose }),
    }
    return putKey(move, at, placing, frames)
  }, empty)
}

export const moveFrom = (id: MoveSetId, stage: Stage): StagedMove =>
  moveOf({ steps: MOVE_SETS[id], jerky: id === 'sneak' }, stage)

const rounded = (value: number) => Math.round(value * 10) / 10

/** A move somebody made, without the place and size it was made at. */
export const stepsOf = ({ keys }: StagedMove, stands: Placing): MoveStep[] =>
  keys.map(({ at, x, y, size, tilt, pose }) => ({
    at,
    x: rounded(x - stands.x),
    y: rounded(y - stands.y),
    size: rounded((size / stands.size) * 100),
    tilt: rounded(tilt - stands.tilt),
    ...(pose && { pose }),
  }))
