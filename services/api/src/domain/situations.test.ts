import { describe, expect, test } from 'vitest'
import { loadSituationIds, nextWithoutRepeat } from './situations.ts'

describe('round situations', () => {
  test('uses every situation once before repeating any', () => {
    const ids = loadSituationIds('classroom-r301')
    const seen: string[] = []
    let current: string | undefined
    for (let round = 0; round < ids.length; round++) {
      current = nextWithoutRepeat(ids, 'R327', current)
      seen.push(current ?? '')
    }
    expect([...seen].sort()).toEqual([...ids].sort())
    expect(nextWithoutRepeat(ids, 'R327', current)).toBe(seen[0])
  })

  test('different rooms do not all open with the same situation', () => {
    const ids = loadSituationIds('classroom-r301')
    const openers = ['R327', 'K7QX', 'ABCD', 'WXYZ', 'H2JK', 'M9NP'].map((code) =>
      nextWithoutRepeat(ids, code, undefined),
    )
    expect(new Set(openers).size).toBeGreaterThan(1)
  })

  test('returns nothing for an unknown stage', () => {
    expect(nextWithoutRepeat(loadSituationIds('no-such-stage'), 'R327', undefined)).toBeUndefined()
  })
})
