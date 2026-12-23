import { describe, expect, test } from 'vitest'
import { GameRules, StageSpec } from './index.ts'

const cast = (role: 'lead' | 'bubble', id: string) => ({ id, role, asset: `cast.x.${id}` })

describe('StageSpec', () => {
  test('requires exactly one lead voice among three cast members', () => {
    const base = { id: 'classroom-r301', backdrop: 'backdrop.classroom-r301', situations: ['a'] }
    expect(
      StageSpec.safeParse({
        ...base,
        cast: [cast('lead', 'a'), cast('bubble', 'b'), cast('bubble', 'c')],
      }).success,
    ).toBe(true)
    expect(
      StageSpec.safeParse({
        ...base,
        cast: [cast('lead', 'a'), cast('lead', 'b'), cast('bubble', 'c')],
      }).success,
    ).toBe(false)
  })
})

describe('GameRules', () => {
  test('rejects score weights that do not sum to 1', () => {
    const shape = GameRules.shape.scoring
    const mult = { voice: 1.0, text: 0.9, choice: 0.6 }
    expect(
      shape.safeParse({
        aiWeight: 0.85,
        crowdWeight: 0.15,
        crowdPriorVotes: 4,
        runoffGap: 30,
        inputMultipliers: mult,
      }).success,
    ).toBe(true)
    expect(
      shape.safeParse({
        aiWeight: 0.9,
        crowdWeight: 0.15,
        crowdPriorVotes: 4,
        runoffGap: 30,
        inputMultipliers: mult,
      }).success,
    ).toBe(false)
  })
})
