import { describe, expect, test } from 'vitest'
import { GameRules, StageSpec } from './src/index.ts'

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
    expect(shape.safeParse({ aiWeight: 0.85, crowdWeight: 0.15, runoffGap: 3 }).success).toBe(true)
    expect(shape.safeParse({ aiWeight: 0.9, crowdWeight: 0.15, runoffGap: 3 }).success).toBe(false)
  })
})
