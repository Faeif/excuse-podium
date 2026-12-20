import { describe, expect, test } from 'vitest'
import {
  computeTokenHighlights,
  formatScoreChipValue,
  getActiveTokenIndex,
  poleToSavedPercent,
  resolveCastName,
} from './ShowtimeStage.tsx'

describe('ShowtimeStage helpers (Word-Pop spans, Live Pole, Mystery Reveal, Cast Names)', () => {
  test('maps believabilityPole -100..+100 cleanly to 0..100% saved share', () => {
    expect(poleToSavedPercent(-100)).toBe(0)
    expect(poleToSavedPercent(0)).toBe(50)
    expect(poleToSavedPercent(24)).toBe(62)
    expect(poleToSavedPercent(100)).toBe(100)
    expect(poleToSavedPercent(999)).toBe(100)
  })

  test('resolves real Thai cast names instead of raw slugs and matches multi-token Thai spans', () => {
    expect(resolveCastName('ajarn-pae')).toBe('อ.เป๊ะ')
    expect(resolveCastName('gossip-queen')).toBe('เจ้าแม่หลังข่าว')
    expect(resolveCastName('unknown-id')).toBe('พิธีกร')

    const tokens = [
      { text: 'อาจารย์ครับ', startMs: 0, endMs: 400, isFinal: true },
      { text: 'แฟลช', startMs: 450, endMs: 700, isFinal: true },
      { text: 'ไดรฟ์', startMs: 700, endMs: 950, isFinal: true },
      { text: 'ลืม', startMs: 1000, endMs: 1200, isFinal: true },
    ]
    expect(computeTokenHighlights(tokens, ['แฟลชไดรฟ์'], ['ลืม'])).toEqual([
      'none',
      'must',
      'must',
      'banned',
    ])
    expect(getActiveTokenIndex(tokens, 500)).toBe(1)
    expect(getActiveTokenIndex(tokens, 5000)).toBe(-1)

    expect(formatScoreChipValue({ totalScore: 652, mysteryHidden: false })).toBe('652')
    expect(formatScoreChipValue({ totalScore: 413, mysteryHidden: true })).toBe('???')
  })
})
