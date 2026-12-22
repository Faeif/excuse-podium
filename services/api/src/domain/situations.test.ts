import { describe, expect, test } from 'vitest'
import { loadSituationIds, nextSituationId } from './situations.ts'

describe('round situations', () => {
  test('uses every situation once before repeating any', () => {
    const ids = loadSituationIds('classroom-r301')
    const seen: string[] = []
    let current: string | undefined
    for (let round = 0; round < ids.length; round++) {
      current = nextSituationId(ids, 'R327', current)
      seen.push(current ?? '')
    }
    expect([...seen].sort()).toEqual([...ids].sort())
    expect(nextSituationId(ids, 'R327', current)).toBe(seen[0])
  })

  test('different rooms do not all open with the same situation', () => {
    const ids = loadSituationIds('classroom-r301')
    const openers = ['R327', 'K7QX', 'ABCD', 'WXYZ', 'H2JK', 'M9NP'].map((code) =>
      nextSituationId(ids, code, undefined),
    )
    expect(new Set(openers).size).toBeGreaterThan(1)
  })

  test('returns nothing for an unknown stage', () => {
    expect(nextSituationId(loadSituationIds('no-such-stage'), 'R327', undefined)).toBeUndefined()
  })
})
