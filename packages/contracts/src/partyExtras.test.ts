import { describe, expect, test } from 'vitest'
import { evaluateCapFlood } from './partyExtras.ts'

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
