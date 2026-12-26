import type { OnStage } from './standing.ts'

type Spot = NonNullable<OnStage['spot']>

export interface StageMark {
  id: string
  /** Offset from centre stage, in percent of the stage width. */
  x: number
  scale: number
  /** Whoever everybody looks at. */
  front: boolean
  row: 'near' | 'front' | 'back'
}

const SPOTS: Record<Spot, Pick<StageMark, 'x' | 'scale' | 'row'>> = {
  near: { x: 0, scale: 1.3, row: 'near' },
  'far-left': { x: -42, scale: 1, row: 'front' },
  left: { x: -26, scale: 1, row: 'front' },
  centre: { x: 0, scale: 1, row: 'front' },
  right: { x: 26, scale: 1, row: 'front' },
  'far-right': { x: 42, scale: 1, row: 'front' },
  'back-left': { x: -20, scale: 0.68, row: 'back' },
  back: { x: 4, scale: 0.68, row: 'back' },
  'back-right': { x: 20, scale: 0.68, row: 'back' },
}
/** Where people go by themselves, in the order they come on. */
const HOMES = ['left', 'right', 'back', 'far-left', 'far-right', 'back-left', 'back-right'] as const
const STEPS_FORWARD = 0.45
const LISTENS = 0.86

/**
 * Decides where everyone stands. Everybody keeps their side of the stage for as long as they are there,
 * and whoever speaks steps forward from it, so that a conversation has directions.
 */
export function blockScene(
  ids: readonly string[],
  speakerId: string | null,
  spots: Readonly<Record<string, OnStage['spot']>> = {},
): StageMark[] {
  const taken = new Set(ids.flatMap((id) => spots[id] ?? []))
  const free: Spot[] = ids.length === 1 ? ['centre'] : HOMES.filter((home) => !taken.has(home))
  return ids.map((id) => {
    const own = spots[id]
    const { x, scale, row } = SPOTS[own ?? free.shift() ?? 'back']
    const isSpeaker = id === speakerId
    const front = isSpeaker || speakerId === null
    if (own) return { id, x, row, front, scale: front || row === 'near' ? scale : scale * 0.94 }
    if (isSpeaker)
      return { id, x: x * (ids.length > 2 ? STEPS_FORWARD : 0.85), row: 'front', front, scale: 1 }
    return { id, x, row, front, scale: front || row === 'back' ? scale : scale * LISTENS }
  })
}
