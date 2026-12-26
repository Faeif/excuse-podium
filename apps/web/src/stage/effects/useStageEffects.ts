import type { StagedEffect, StagedSound } from '@ep/contracts'
import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react'
import type { Cue } from '../../sfx/sfx.ts'
import { cueOf, layerOf } from './catalogue.ts'
import type { Direction } from './direct.ts'
import { MOMENTS, type MomentId } from './moments.ts'
import { type CrowdWords, PERFORM, type Performance, SHOOT, showTitle, uncover } from './perform.ts'

/** Marks what the effects take hold of; see `StageParts`. */
export const STAGE_PART = {
  picture: '[data-stage="picture"]',
  view: '[data-stage="view"]',
  front: '[data-stage="front"]',
  speaker: '[data-front="true"] [data-pose]',
} as const

function findParts(stage: HTMLElement): Performance['parts'] | null {
  const picture = stage.querySelector<HTMLElement>(STAGE_PART.picture)
  const front = stage.querySelector<HTMLElement>(STAGE_PART.front)
  if (!picture || !front) return null
  return {
    picture,
    front,
    views: [...stage.querySelectorAll<HTMLElement>(STAGE_PART.view)],
    actor: stage.querySelector<HTMLElement>(STAGE_PART.speaker),
  }
}

/** Gets the stage ready to play on, and remembers what runs so that it can be stopped. */
function setUp(stage: HTMLElement | null, strength: number, words: CrowdWords) {
  const parts = stage && findParts(stage)
  if (!parts || strength === 0) return null
  const running: Animation[] = []
  const performance: Performance = {
    parts,
    strength,
    words,
    animate: (el, frames, ms, options) => {
      const animation = el.animate(frames, {
        duration: ms,
        easing: 'cubic-bezier(.2,.8,.3,1)',
        ...options,
      })
      running.push(animation)
      return animation
    },
  }
  const stop = () => {
    for (const animation of running) animation.cancel()
  }
  return { performance, stop }
}

/** Plays what belongs to something the player did. The next line clears it away. */
export function useStageMoments(
  stage: RefObject<HTMLElement | null>,
  settings: { strength: number; words: CrowdWords; onSound: (sound: StagedSound) => void },
) {
  const latest = useRef(settings)
  useLayoutEffect(() => {
    latest.current = settings
  })
  return useCallback(
    (moment: MomentId) => {
      const { strength, words, onSound } = latest.current
      const { effects = [], sounds = [], buzz } = MOMENTS[moment]
      for (const sound of sounds) onSound(sound)
      const ready = setUp(stage.current, strength, words)
      if (!ready) return
      if (buzz) navigator.vibrate?.(buzz)
      for (const { id, power = 'normal' } of effects)
        PERFORM[id]({ ...ready.performance, strength: strength * POWER[power] })
    },
    [stage],
  )
}

const POWER = { soft: 0.5, normal: 1, strong: 1.6 } as const

/** What starts together plays together, except that one layer only shows the last of its own. */
function byStart(effects: readonly StagedEffect[]): [number, StagedEffect[]][] {
  const starts = new Set(effects.map(({ at = 0 }) => at))
  return [...starts].map((start) => {
    const starting = effects.filter(({ at = 0 }) => at === start)
    return [start, [...new Map(starting.map((one) => [layerOf(one.id), one])).values()]]
  })
}

/** Plays the direction of one line, and clears the stage when the line changes. */
export function useStageEffects(
  stage: RefObject<HTMLElement | null>,
  line: object | undefined,
  {
    direction,
    placeName,
    strength,
    lineMs,
    words,
    onCue,
  }: {
    direction: Direction | undefined
    placeName: string
    /** 0 plays nothing. */
    strength: number
    /** How long the line takes; the shots share this time. */
    lineMs: number
    words: CrowdWords
    onCue: (cue: Cue) => void
  },
) {
  // The line decides when to play; a new translation or volume must not start it again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useLayoutEffect(() => {
    const ready = direction && setUp(stage.current, strength, words)
    if (!ready) return
    const { performance, stop } = ready
    const timers: ReturnType<typeof setTimeout>[] = []
    const later = (ms: number, act: () => void) => {
      if (ms > 0) timers.push(setTimeout(act, ms))
      else act()
    }
    const { effects, shots = [], cut, opening } = direction
    for (const [at, starting] of byStart(effects)) {
      later(at * lineMs, () => {
        for (const { id, power = 'normal' } of starting)
          PERFORM[id]({ ...performance, strength: strength * POWER[power] })
        for (const cue of new Set(starting.map(({ id }) => cueOf(id)))) if (cue) onCue(cue)
      })
    }
    const shotMs = lineMs / shots.length
    shots.forEach((shot, i) => {
      later(shotMs * i, () => SHOOT[shot](performance, shotMs))
    })
    if (cut) uncover(performance, cut)
    if (opening) showTitle(performance, placeName, opening)
    if (opening || (cut && cut !== 'none')) onCue('whoosh')
    return () => {
      timers.forEach(clearTimeout)
      stop()
      performance.parts.front.replaceChildren()
    }
  }, [line, strength])
}
