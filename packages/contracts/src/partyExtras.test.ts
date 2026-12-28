import { describe, expect, test } from 'vitest'
import {
  CustomCardCreateRequest,
  CustomCardModerateRequest,
  evaluateCapFlood,
} from './partyExtras.ts'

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

describe('custom sabotage card contracts', () => {
  test('validates custom card create and moderate payloads strictly', () => {
    expect(CustomCardCreateRequest.parse({ kind: 'must', word: '  ชานมไข่มุก  ' })).toEqual({
      kind: 'must',
      word: 'ชานมไข่มุก',
    })
    expect(CustomCardCreateRequest.safeParse({ kind: 'must', word: '   ' }).success).toBe(false)
    expect(CustomCardModerateRequest.parse({ decision: 'approved' })).toEqual({
      decision: 'approved',
    })
    expect(CustomCardModerateRequest.safeParse({ decision: 'pending' }).success).toBe(false)
  })
})
