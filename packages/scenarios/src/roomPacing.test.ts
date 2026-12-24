import { GameRules, RoomPacing, STANDARD_PACING, withRoomPacing } from '@ep/contracts'
import { expect, test } from 'vitest'
import rulesJson from '../rules.json' with { type: 'json' }

const rules = GameRules.parse(rulesJson)
const paced = (choice: Partial<RoomPacing>) =>
  GameRules.parse(withRoomPacing(rules, RoomPacing.parse({ ...STANDARD_PACING, ...choice })))

test('standard pacing leaves default rules unchanged', () => {
  expect(paced({})).toEqual(rules)
})

test('pacing overrides mutate only timers and sabotage card limits', () => {
  const custom = paced({
    sabotage: 40,
    prep: 60,
    record: 30,
    sabotagePerJuror: 3,
    sabotagePerDefendant: 4,
  })
  expect(custom.seconds).toEqual({ ...rules.seconds, sabotage: 40, prep: 60, record: 30 })
  expect(custom.limits).toEqual({
    ...rules.limits,
    sabotagePerJuror: 3,
    sabotagePerDefendant: 4,
  })
  expect(custom.scoring).toEqual(rules.scoring)
  expect(custom.points).toEqual(rules.points)
})

test('out-of-bounds or non-integer pacing values are rejected', () => {
  const invalidCases: unknown[] = [
    { ...STANDARD_PACING, sabotage: 9 },
    { ...STANDARD_PACING, sabotage: 61 },
    { ...STANDARD_PACING, prep: 14 },
    { ...STANDARD_PACING, prep: 91 },
    { ...STANDARD_PACING, record: 9 },
    { ...STANDARD_PACING, record: 46 },
    { ...STANDARD_PACING, sabotagePerJuror: 0 },
    { ...STANDARD_PACING, sabotagePerJuror: 5 },
    { ...STANDARD_PACING, sabotagePerDefendant: 0 },
    { ...STANDARD_PACING, sabotagePerDefendant: 5 },
    { ...STANDARD_PACING, record: 15.5 },
    { ...STANDARD_PACING, extra: 1 },
  ]
  for (const bad of invalidCases) {
    expect(() => RoomPacing.parse(bad)).toThrow()
  }
})
