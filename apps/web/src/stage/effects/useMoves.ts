import type { CastPose, StagedMove } from '@ep/contracts'
import { type RefObject, useLayoutEffect, useState } from 'react'
import { applyMoves, clearMoves, moveAt } from './moves.ts'

type Poses = Readonly<Record<string, CastPose>>
const NONE: Poses = {}
const isSame = (a: Poses, b: Poses) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([who, pose]) => b[who] === pose)

/** Walks the cast through their moves and says which face each has now. */
export function useMoves(
  stage: RefObject<HTMLElement | null>,
  moves: readonly StagedMove[] | undefined,
  {
    run,
    ms,
    still,
  }: {
    /** Another value starts the moves again. */
    run: unknown
    ms: number
    /** Shows only this moment, from 0 to 1. */
    still: number | undefined
  },
): Poses {
  const [poses, setPoses] = useState(NONE)
  // A voice that turns up late makes the line longer, but must not send everybody back.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useLayoutEffect(() => {
    const el = stage.current
    if (!el || !moves?.length) return setPoses(NONE)
    const started = performance.now()
    let next = 0
    const step = () => {
      const at = still ?? Math.min(1, (performance.now() - started) / ms)
      const now = applyMoves(el, moves, (move) => moveAt(move, at))
      setPoses((before) => (isSame(before, now) ? before : now))
      if (still === undefined && at < 1) next = requestAnimationFrame(step)
    }
    step()
    return () => {
      cancelAnimationFrame(next)
      clearMoves(el, moves)
    }
  }, [stage, moves, run, still])
  return poses
}
