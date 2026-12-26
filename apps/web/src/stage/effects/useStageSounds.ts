import type { StagedSound } from '@ep/contracts'
import { useEffect, useRef } from 'react'

/** Plays what is heard with a line. It is kept apart from the effects, which some people switch off. */
export function useStageSounds(
  line: { stage?: { sounds?: readonly StagedSound[] | undefined } | undefined } | undefined,
  lineMs: number,
  onSound: (sound: StagedSound) => void,
) {
  const latest = useRef({ lineMs, onSound })
  useEffect(() => {
    latest.current = { lineMs, onSound }
  })
  useEffect(() => {
    const { lineMs } = latest.current
    const timers = (line?.stage?.sounds ?? []).map((sound) =>
      setTimeout(() => latest.current.onSound(sound), (sound.at ?? 0) * lineMs),
    )
    return () => timers.forEach(clearTimeout)
  }, [line])
}
