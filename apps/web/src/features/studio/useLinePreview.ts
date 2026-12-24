import type { SoloBeat } from '@ep/contracts'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { play } from '../../sfx/sfx.ts'
import type { Direction } from '../../stage/effects/direct.ts'
import { useCrowdWords, useEffectStrength } from '../../stage/effects/useEffectSettings.ts'
import { useStageEffects } from '../../stage/effects/useStageEffects.ts'
import { lineLength } from '../solo/lineReveal.ts'

/** Effects that start on the last letter still need time to be seen. */
const TAIL_MS = 1800

export interface Take {
  direction: Direction
  ms: number
}

/** Plays the chosen line on the studio's stage: when asked, and after every change to its staging. */
export function useLinePreview(
  stage: RefObject<HTMLElement | null>,
  line: Pick<SoloBeat, 'say' | 'stage'> | undefined,
  direction: Direction,
  {
    placeName,
    isDirecting,
    replay,
  }: {
    placeName: string
    isDirecting: boolean
    /** Another number plays the line. */
    replay: number
  },
) {
  const [take, setTake] = useState<Take | null>(null)
  const strength = useEffectStrength()
  const words = useCrowdWords()
  const ms = lineLength(line, false)
  const start = useCallback(() => setTake({ direction, ms }), [direction, ms])
  const stop = useCallback(() => setTake(null), [])

  const { effects, shots, cut, opening } = direction
  const look = JSON.stringify([effects, shots, cut, opening])
  const shown = useRef(look)
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of the staging plays it
  useEffect(() => {
    const isNew = shown.current !== look
    shown.current = look
    if (isNew && isDirecting) start()
  }, [look, isDirecting])
  const played = useRef(replay)
  useEffect(() => {
    if (played.current === replay) return
    played.current = replay
    start()
  }, [replay, start])

  useEffect(() => {
    if (!take) return
    const timer = setTimeout(() => setTake(null), take.ms + TAIL_MS)
    return () => clearTimeout(timer)
  }, [take])

  useStageEffects(stage, take ?? undefined, {
    direction: take?.direction,
    placeName,
    strength,
    lineMs: take?.ms ?? 0,
    words,
    onCue: play,
  })
  return { take, start, stop }
}
