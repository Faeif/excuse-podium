import { expect, test } from 'vitest'
import { copyWrittenStory } from '../../scenarios/src/storyCopy.ts'
import { playTest } from './createdStoryPlay.ts'

test('random players all reach an ending, and the shares add up', () => {
  const played = playTest(copyWrittenStory('classroom-r301', 'th') as never, 200)
  const sum = played.endings.reduce((all, { share }) => all + share, 0)
  expect(sum).toBeGreaterThanOrEqual(97)
  expect(sum).toBeLessThanOrEqual(103)
  expect(played.lines).toBeGreaterThan(5)
  expect(played.choices).toBeGreaterThan(1)
})
