import {
  GameRules,
  type RoomScoring,
  STANDARD_SCORING,
  tasteShares,
  withRoomScoring,
} from '@ep/contracts'
import { expect, test } from 'vitest'
import rulesJson from '../rules.json' with { type: 'json' }

const rules = GameRules.parse(rulesJson)
const scored = (choice: Partial<RoomScoring>) =>
  GameRules.parse(withRoomScoring(rules, { ...STANDARD_SCORING, ...choice }))

test('the standard choice is exactly how every room worked before', () => {
  expect(scored({})).toEqual(rules)
})

test('any vote share adds up to a whole', () => {
  for (let voteShare = 0; voteShare <= 100; voteShare++) {
    expect(scored({ voteShare }).scoring.crowdWeight).toBe(voteShare / 100)
  }
})

test('each choice changes only what it names', () => {
  expect(scored({ banned: 'heavy' }).points).toEqual({ ...rules.points, banned: -5 })
  expect(scored({ challenge: 'double' }).points).toEqual({ ...rules.points, challenge: 200 })
  expect(scored({ typing: 'equal' }).scoring.inputMultipliers).toEqual({
    ...rules.scoring.inputMultipliers,
    text: 1,
  })
  expect(scored({ tie: 'never' }).scoring.runoffGap).toBe(0)
})

test('the judges can be told what to look at, but not to look at nothing', () => {
  const taste = { believable: 40, funny: 80, creative: 40, inCharacter: 0 }
  expect(scored({ judges: { mood: 'harsh', taste } }).scoring.judges).toEqual({
    mood: 'harsh',
    taste,
  })
  expect(tasteShares(taste)).toEqual({ believable: 25, funny: 50, creative: 25, inCharacter: 0 })
  const nothing = { believable: 0, funny: 0, creative: 0, inCharacter: 0 }
  expect(() => scored({ judges: { mood: 'normal', taste: nothing } })).toThrow()
})
