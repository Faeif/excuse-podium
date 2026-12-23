import { GameRules, type RoomScoring, STANDARD_SCORING, withRoomScoring } from '@ep/contracts'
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
