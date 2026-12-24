import { type RefObject, useLayoutEffect } from 'react'
import type { Cue } from '../../sfx/sfx.ts'
import { cueOf, layerOf } from './catalogue.ts'
import type { Direction } from './direct.ts'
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
    /** How long the line takes to come up; the shots share this time. */
    lineMs: number
    words: CrowdWords
    onCue: (cue: Cue) => void
  },
) {
  // The line decides when to play; a new translation or volume must not start it again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useLayoutEffect(() => {
    const parts = stage.current && findParts(stage.current)
    if (!parts || !direction || strength === 0) return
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
    const timers: ReturnType<typeof setTimeout>[] = []
    const { effects, opening } = direction
    const byLayer = new Map(effects.map((id) => [layerOf(id), id]))
    for (const id of byLayer.values()) PERFORM[id](performance)
    for (const cue of new Set([...byLayer.values()].map(cueOf))) if (cue) onCue(cue)
    if (opening) {
      const ms = lineMs / opening.shots.length
      opening.shots.forEach((shot, i) => {
        if (i === 0) SHOOT[shot](performance, ms)
        else timers.push(setTimeout(() => SHOOT[shot](performance, ms), ms * i))
      })
      uncover(performance, opening.cut)
      showTitle(performance, placeName, opening.title)
      onCue('whoosh')
    }
    return () => {
      timers.forEach(clearTimeout)
      for (const animation of running) animation.cancel()
      parts.front.replaceChildren()
    }
  }, [line, strength])
}
