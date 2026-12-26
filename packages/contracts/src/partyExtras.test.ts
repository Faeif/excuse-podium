import { describe, expect, test } from 'vitest'
import {
  CustomCardModerateRequest,
  CustomCardSubmitRequest,
  classifyRoundEnding,
  evaluateCapFlood,
} from './partyExtras.ts'

describe('classifyRoundEnding', () => {
  test('unlocks secret_chaos when banned hits >= 2 and must hits >= 1', () => {
    expect(
      classifyRoundEnding({
        championScore: 900,
        believabilityPole: 40,
        totalBannedHits: 2,
        totalMustHits: 1,
      }),
    ).toEqual({ kind: 'secret_chaos', unlockedCount: 3, totalEndings: 3 })
  })

  test('unlocks good ending on high champion score with non-negative believability', () => {
    expect(
      classifyRoundEnding({
        championScore: 650,
        believabilityPole: 10,
        totalBannedHits: 0,
        totalMustHits: 2,
      }),
    ).toEqual({ kind: 'good', unlockedCount: 1, totalEndings: 3 })
  })

  test('falls back to bad ending when champion score is low or crowd doubts', () => {
    expect(
      classifyRoundEnding({
        championScore: 420,
        believabilityPole: -15,
        totalBannedHits: 1,
        totalMustHits: 0,
      }),
    ).toEqual({ kind: 'bad', unlockedCount: 2, totalEndings: 3 })
  })
})

describe('evaluateCapFlood', () => {
  test('stays quiet below threshold and triggers cross then fire above threshold', () => {
    expect(evaluateCapFlood(4, 5).triggered).toBe(false)
    expect(evaluateCapFlood(5, 5)).toEqual({
      triggered: true,
      capCount: 5,
      threshold: 5,
      stickerId: 'sticker.cross',
      lineIndex: 0,
    })
    expect(evaluateCapFlood(10, 5)).toEqual({
      triggered: true,
      capCount: 10,
      threshold: 5,
      stickerId: 'sticker.fire',
      lineIndex: 2,
    })
  })
})

describe('custom card schemas', () => {
  test('validates submit and moderate payloads strictly', () => {
    expect(CustomCardSubmitRequest.parse({ kind: 'must', word: 'หมูกระทะ' })).toEqual({
      kind: 'must',
      word: 'หมูกระทะ',
    })
    expect(() => CustomCardSubmitRequest.parse({ kind: 'invalid', word: 'test' })).toThrow()
    expect(CustomCardModerateRequest.parse({ decision: 'approved' })).toEqual({
      decision: 'approved',
    })
  })
})
