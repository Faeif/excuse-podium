import { describe, expect, test } from 'vitest'
import {
  formatScoreChipValue,
  markSpokenWords,
  poleToSavedPercent,
  resolveCastName,
} from './ShowtimeStage.tsx'

describe('ShowtimeStage helpers (Spoken Words, Live Pole, Mystery Reveal, Cast Names)', () => {
  test('maps believabilityPole -100..+100 cleanly to 0..100% saved share', () => {
    expect(poleToSavedPercent(-100)).toBe(0)
    expect(poleToSavedPercent(0)).toBe(50)
    expect(poleToSavedPercent(24)).toBe(62)
    expect(poleToSavedPercent(100)).toBe(100)
    expect(poleToSavedPercent(999)).toBe(100)
  })

  test('resolves real Thai cast names instead of raw slugs', () => {
    expect(resolveCastName('ajarn-pae')).toBe('อ.เป๊ะ')
    expect(resolveCastName('gossip-queen')).toBe('เจ้าแม่หลังข่าว')
    expect(resolveCastName('unknown-id')).toBe('พิธีกร')

    expect(formatScoreChipValue({ totalScore: 652, mysteryHidden: false })).toBe('652')
    expect(formatScoreChipValue({ totalScore: 413, mysteryHidden: true })).toBe('???')
  })

  test('marks the words that scored and keeps the sentence intact', () => {
    const said = 'อาจารย์ครับ แฟลชไดรฟ์หาย ผมลืม WIFI ลืมจริงๆ'
    const parts = markSpokenWords(said, ['แฟลชไดรฟ์', 'wifi'], ['ลืม'])
    expect(parts.map(({ text }) => text).join('')).toBe(said)
    expect(parts.filter(({ mark }) => mark === 'must').map(({ text }) => text)).toEqual([
      'แฟลชไดรฟ์',
      'WIFI',
    ])
    expect(parts.filter(({ mark }) => mark === 'banned').map(({ text }) => text)).toEqual([
      'ลืม',
      'ลืม',
    ])
    expect(markSpokenWords('', ['a'], [])).toEqual([])
  })
})
