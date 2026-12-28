import type { StagedSpot, StageSpot } from '@ep/contracts'

export interface OnStage {
  id: string
  /** Where the story put them. Without it the stage finds them a place. */
  spot?: Exclude<StageSpot, 'away'> | undefined
}

interface Entrance {
  who?: string | undefined
  stage?:
    | { moves?: readonly { who: string }[] | undefined; stand?: readonly StagedSpot[] | undefined }
    | undefined
}

const isCast = (who: string | undefined): who is string => who !== undefined && who !== 'you'

/** Everybody a line brings on, whether they speak or not. */
export const entersWith = ({ who, stage }: Entrance): string[] => [
  ...(isCast(who) ? [who] : []),
  ...(stage?.moves ?? []).map((move) => move.who),
  ...(stage?.stand ?? []).flatMap((stand) => (stand.spot === 'away' ? [] : [stand.who])),
]

/** Who is on stage after these lines of one place, in the order they came on. */
export function standing(lines: readonly Entrance[]): OnStage[] {
  const here = new Map<string, OnStage['spot']>()
  lines.forEach((line, index) => {
    for (const who of entersWith(line)) if (!here.has(who)) here.set(who, undefined)
    for (const { who, spot } of line.stage?.stand ?? []) {
      if (spot !== 'away') here.set(who, spot)
      // Somebody who says goodbye is seen until the last word.
      else if (who !== line.who || index < lines.length - 1) here.delete(who)
    }
  })
  return [...here].map(([id, spot]) => ({ id, spot }))
}
