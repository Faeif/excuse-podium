import { fillPast, recallsPast, type SoloTurnRequest, type SoloTurnResponse } from '@ep/contracts'
import type { SoloStory } from '@ep/scenarios'
import { checkSafeText } from './textSafety.ts'

const recallsPastCache = new WeakMap<SoloStory, boolean>()

function storyRecallsPast(story: SoloStory): boolean {
  const cached = recallsPastCache.get(story)
  if (cached !== undefined) return cached
  const result = recallsPast(JSON.stringify(story.nodes))
  recallsPastCache.set(story, result)
  return result
}

/** What the player said in other stories, only for a story that brings it up. */
export function pastFor(story: SoloStory, move: SoloTurnRequest['move']): string[] | undefined {
  const past = (move.kind === 'start' ? move.past : move.state.past)?.filter(
    (said) => !checkSafeText(said),
  )
  return past?.length && storyRecallsPast(story) ? past : undefined
}

/** Puts the player's own old words where the story quotes them. */
export function withPast(turn: SoloTurnResponse, past: string[] | undefined): SoloTurnResponse {
  const { beats, next } = turn
  return {
    ...turn,
    beats: beats.map((beat) => ({ ...beat, say: fillPast(beat.say, past) })),
    next:
      next.kind === 'ending'
        ? { ...next, text: fillPast(next.text, past) }
        : { ...next, prompt: fillPast(next.prompt, past) },
  }
}
