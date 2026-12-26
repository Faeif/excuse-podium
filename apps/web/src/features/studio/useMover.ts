import type { StagedMove } from '@ep/contracts'
import { stageLine } from '@ep/contracts/story-edit'
import { useMemo } from 'react'
import {
  frameAt,
  framesIn,
  moveAt,
  type Placing,
  putKey,
  standingAt,
  timeOf,
} from '../../stage/effects/moves.ts'
import { lineLength } from '../solo/lineReveal.ts'
import { useStudioContext } from './studioContext.ts'
import { useDirectedLine } from './useDirectedLine.ts'

const NO_MOVES: readonly StagedMove[] = []

/** The character being moved, where they are at the chosen frame, and how to change that. */
export function useMover() {
  const { story, spot, edit, goTo } = useStudioContext()
  const { part, id, at: line, line: said, present } = useDirectedLine()
  const moves = said?.stage?.moves ?? NO_MOVES
  const cast = useMemo(() => story.cast.map((member) => member.id), [story.cast])
  const isCast = (who: string | undefined) => who !== undefined && cast.includes(who)
  const mover = [spot.mover, moves[0]?.who, said?.who].find(isCast) ?? (story.cast[0]?.id as string)
  const speaker = isCast(said?.who) ? (said?.who as string) : null

  const ms = lineLength(said, false)
  const frames = framesIn(ms)
  const frame = Math.min(spot.frame, frames)
  const own = moves.find(({ who }) => who === mover)
  const stands = useMemo(() => standingAt(mover, present, speaker), [mover, present, speaker])
  // Until somebody moves them they stand where the stage puts them, and moves start from there.
  const move = useMemo<StagedMove>(
    () => own ?? { who: mover, keys: [{ at: 0, ...stands }] },
    [own, mover, stands],
  )
  const shown = useMemo(() => [...moves.filter((other) => other !== own), move], [moves, own, move])
  const placing = moveAt(move, timeOf(frame, frames))

  /** Changes with the same `field` in a row are undone together. */
  const setMove = (who: string, next: StagedMove | null, field?: string) => {
    const others = moves.filter((other) => other.who !== who)
    const { moves: _, ...kept } = said?.stage ?? {}
    const all = next && next.keys.length > 0 ? [...others, next] : others
    edit(
      stageLine(part, id, line, { ...kept, ...(all.length > 0 && { moves: all }) }),
      field && `${id}-${line}-move-${who}-${field}`,
    )
  }
  return {
    mover,
    move,
    /** Moves the creator made, without the one that only shows where somebody stands. */
    moves,
    shown,
    placing,
    stands,
    ms,
    frame,
    frames,
    isKey: own?.keys.some(({ at }) => frameAt(at, frames) === frame) ?? false,
    isMoved: own !== undefined,
    setMove,
    place: (change: Partial<Placing>, field: string) =>
      setMove(
        mover,
        putKey(move, timeOf(frame, frames), { ...placing, ...change }, frames),
        `${frame}-${field}`,
      ),
    goTo,
  }
}
export type Mover = ReturnType<typeof useMover>
