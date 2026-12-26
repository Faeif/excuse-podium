import { fillPast, recallsPast, type SoloTurnRequest, type SoloTurnResponse } from '@ep/contracts'
import type { SoloStory } from '@ep/scenarios'
import { checkSafeText } from './textSafety.ts'

/** What the player said in other stories, only for a story that brings it up. */
export function pastFor(story: SoloStory, move: SoloTurnRequest['move']): string[] | undefined {
  const past = (move.kind === 'start' ? move.past : move.state.past)?.filter(
    (said) => !checkSafeText(said),
  )
  return past?.length && recallsPast(JSON.stringify(story.nodes)) ? past : undefined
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
