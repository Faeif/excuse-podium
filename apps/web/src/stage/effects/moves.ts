import { type CastPose, type MoveKey, STAGING_LIMITS, type StagedMove } from '@ep/contracts'
import { blockScene } from '../blocking.ts'
import type { OnStage } from '../standing.ts'

/** Drawn animation usually has this many pictures a second. */
const FRAMES_PER_SECOND = 12

export const framesIn = (ms: number) => Math.max(1, Math.round((ms / 1000) * FRAMES_PER_SECOND))
export const frameAt = (at: number, frames: number) => Math.round(at * frames)
export const timeOf = (frame: number, frames: number) =>
  Math.min(1, Math.max(0, Math.round((frame / frames) * 1000) / 1000))

export type Placing = Omit<MoveKey, 'at'>
const NUMBERS = ['x', 'y', 'size', 'tilt'] as const
type Dimension = (typeof NUMBERS)[number]

const inOrder = (keys: readonly MoveKey[]) => keys.toSorted((a, b) => a.at - b.at)

/** How fast a value goes through a key: never past the next one, and still where it turns or rests. */
function speedAt(keys: readonly MoveKey[], index: number, of: Dimension): number {
  const [before, here, after] = [keys[index - 1], keys[index], keys[index + 1]]
  if (!before || !here || !after) return 0
  const into = (here[of] - before[of]) / (here.at - before.at || 1)
  const out = (after[of] - here[of]) / (after.at - here.at || 1)
  return into * out <= 0 ? 0 : (2 * into * out) / (into + out)
}

function between(keys: readonly MoveKey[], index: number, at: number, of: Dimension): number {
  const [from, to] = [keys[index], keys[index + 1]] as [MoveKey, MoveKey]
  const span = to.at - from.at
  const t = (at - from.at) / span
  const [t2, t3] = [t * t, t * t * t]
  return (
    (2 * t3 - 3 * t2 + 1) * from[of] +
    (t3 - 2 * t2 + t) * span * speedAt(keys, index, of) +
    (3 * t2 - 2 * t3) * to[of] +
    (t3 - t2) * span * speedAt(keys, index + 1, of)
  )
}

/** Where they are at one moment. The keys are hit exactly; the way between them is filled in. */
export function moveAt({ keys: unordered, jerky }: StagedMove, at: number): Placing {
  const keys = inOrder(unordered)
  const index = Math.max(
    0,
    keys.findLastIndex((key) => key.at <= at),
  )
  const here = keys[index] as MoveKey
  const pose = keys.slice(0, index + 1).findLast((key) => key.pose)?.pose
  const { x, y, size, tilt } = here
  const still = { x, y, size, tilt, ...(pose && { pose }) }
  if (jerky || at <= here.at || index === keys.length - 1) return still
  const moved = Object.fromEntries(NUMBERS.map((of) => [of, between(keys, index, at, of)]))
  return { ...still, ...moved }
}

const within = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, Math.round(value * 10) / 10))

/** What the story can hold, however far somebody drags. */
const fitted = ({ x, y, size, tilt, pose }: Placing): Placing => ({
  x: within(x, -150, 150),
  y: within(y, -150, 150),
  size: within(size, 20, 300),
  tilt: within(tilt, -360, 360),
  ...(pose && { pose }),
})

/** Where the stage puts somebody who has no moves. */
export function standingAt(
  who: string,
  present: readonly OnStage[],
  speaker: string | null,
): Placing {
  const ids = present.map(({ id }) => id)
  const spots = Object.fromEntries(present.map(({ id, spot }) => [id, spot]))
  const mark = blockScene(ids, speaker, spots).find(({ id }) => id === who)
  return { x: mark?.x ?? 0, y: 0, size: (mark?.scale ?? 1) * 100, tilt: 0 }
}

/** Sets where they are at this frame. A key that is already there is replaced. */
export function putKey(move: StagedMove, at: number, placing: Placing, frames: number): StagedMove {
  const frame = frameAt(at, frames)
  const others = move.keys.filter((key) => frameAt(key.at, frames) !== frame)
  if (others.length >= STAGING_LIMITS.keys) return move
  return { ...move, keys: inOrder([...others, { at: timeOf(frame, frames), ...fitted(placing) }]) }
}

/** Moves one key to another frame. A key that is already there gives way. */
export function retime(move: StagedMove, from: number, to: number, frames: number): StagedMove {
  const key = move.keys.find(({ at }) => frameAt(at, frames) === from)
  if (!key || from === to) return move
  const { at: _, ...placing } = key
  const rest = { ...move, keys: move.keys.filter((other) => other !== key) }
  return putKey(rest, timeOf(to, frames), placing, frames)
}

/** A dragged path as keys. What else they looked like stays as it was. */
export const keysAlong = (samples: readonly Sample[], { size, tilt, pose }: Placing): MoveKey[] =>
  thinOut(samples).map(({ at, x, y }) => ({
    at: Math.round(at * 1000) / 1000,
    ...fitted({ x, y, size, tilt, ...(pose && { pose }) }),
  }))

export const styleOf = ({ x, y, size, tilt }: Placing) =>
  `translate(${x}%, ${y}%) rotate(${tilt}deg) scale(${size / 100})`

/** Puts everyone who moves in their place on this stage, and says which face each has now. */
export function applyMoves(
  stage: HTMLElement,
  moves: readonly StagedMove[],
  placingOf: (move: StagedMove) => Placing,
): Record<string, CastPose> {
  const poses: Record<string, CastPose> = {}
  for (const move of moves) {
    const actor = stage.querySelector<HTMLElement>(`[data-actor="${CSS.escape(move.who)}"]`)
    const placing = placingOf(move)
    if (actor) {
      actor.style.transition = 'none'
      actor.style.transform = styleOf(placing)
    }
    if (placing.pose) poses[move.who] = placing.pose
  }
  return poses
}

/** Lets the stage put them again. */
export function clearMoves(stage: HTMLElement, moves: readonly StagedMove[]) {
  for (const { who } of moves) {
    stage.querySelector(`[data-actor="${CSS.escape(who)}"]`)?.removeAttribute('style')
  }
}

export interface Sample {
  at: number
  x: number
  y: number
}

/** How far a point is from the straight way between two others, in percent of the stage. */
function strays(point: Sample, from: Sample, to: Sample): number {
  const t = (point.at - from.at) / (to.at - from.at || 1)
  return Math.hypot(
    point.x - (from.x + (to.x - from.x) * t),
    point.y - (from.y + (to.y - from.y) * t),
  )
}

/** Keeps the points of a dragged path that matter most, as few as `most`. */
export function thinOut(samples: readonly Sample[], most: number = STAGING_LIMITS.keys): Sample[] {
  if (samples.length <= 2) return [...samples]
  const kept = new Set([0, samples.length - 1])
  const TOO_SMALL_TO_SEE = 1.5
  while (kept.size < most) {
    const marks = [...kept].toSorted((a, b) => a - b)
    let worst = { index: -1, by: TOO_SMALL_TO_SEE }
    for (const [i, start] of marks.slice(0, -1).entries()) {
      const end = marks[i + 1] as number
      for (let index = start + 1; index < end; index++) {
        const by = strays(
          samples[index] as Sample,
          samples[start] as Sample,
          samples[end] as Sample,
        )
        if (by > worst.by) worst = { index, by }
      }
    }
    if (worst.index < 0) break
    kept.add(worst.index)
  }
  return [...kept].toSorted((a, b) => a - b).map((index) => samples[index] as Sample)
}
