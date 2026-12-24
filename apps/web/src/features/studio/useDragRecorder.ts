import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { applyMoves, keysAlong, type Placing, type Sample } from '../../stage/effects/moves.ts'
import type { Mover } from './useMover.ts'

export type Recording = 'off' | 'ready' | 'on'

/** Writes down a drag as it happens, in the time of the line, and keeps the keys that matter. */
export function useDragRecorder(
  stage: RefObject<HTMLElement | null>,
  { move, ms, setMove }: Mover,
  { onStart, onEnd }: { onStart: () => void; onEnd: () => void },
) {
  const [recording, setRecording] = useState<Recording>('off')
  const hand = useRef<Placing | null>(null)
  const samples = useRef<Sample[]>([])
  const end = useCallback(() => {
    setRecording('off')
    onEnd()
    const from = hand.current
    if (!from || samples.current.length === 0) return
    setMove(move.who, {
      who: move.who,
      keys: keysAlong(samples.current, from),
      ...(move.jerky && { jerky: true }),
    })
  }, [move, setMove, onEnd])
  const latestEnd = useRef(end)
  latestEnd.current = end

  // The clock runs from the first touch; a new render must not start it again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (recording !== 'on') return
    const started = performance.now()
    samples.current = []
    let next = 0
    const step = () => {
      const at = Math.min(1, (performance.now() - started) / ms)
      const to = hand.current
      if (to && stage.current) {
        samples.current.push({ at, x: to.x, y: to.y })
        applyMoves(stage.current, [move], () => to)
      }
      if (at < 1) next = requestAnimationFrame(step)
      else latestEnd.current()
    }
    step()
    return () => cancelAnimationFrame(next)
  }, [recording])

  return {
    recording,
    hand,
    toggle: () => setRecording((now) => (now === 'off' ? 'ready' : 'off')),
    begin: () => {
      setRecording('on')
      onStart()
    },
    letGo: () => recording === 'on' && end(),
  }
}
