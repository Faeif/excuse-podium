import type { SoloTurnResponse } from '@ep/contracts'
import { getSoloStory, type SoloStory } from '@ep/scenarios'
import { describe, expect, test } from 'vitest'
import { pastFor, withPast } from './soloPast.ts'

const plain = getSoloStory('case-01-first-day', 'en') as SoloStory
const recalls = {
  ...plain,
  nodes: [{ say: 'You said: “{past1|the cat did it}”' }],
} as unknown as SoloStory
const start = (past?: string[]) => ({ kind: 'start' as const, ...(past && { past }) })

describe('what somebody said in other stories', () => {
  test('is only taken along by a story that quotes it', () => {
    expect(pastFor(recalls, start(['My bus had feelings']))).toEqual(['My bus had feelings'])
    expect(pastFor(plain, start(['My bus had feelings']))).toBeUndefined()
    expect(pastFor(recalls, start())).toBeUndefined()
  })

  test('stands where the story quotes it, and has words of its own without a past', () => {
    const turn = {
      beats: [{ say: 'You said: “{past1|the cat did it}”' }],
      next: { kind: 'ending', text: 'Case {past2|nine} closed' },
    } as unknown as SoloTurnResponse
    expect(withPast(turn, ['My bus had feelings'])).toMatchObject({
      beats: [{ say: 'You said: “My bus had feelings”' }],
      next: { text: 'Case nine closed' },
    })
  })
})
