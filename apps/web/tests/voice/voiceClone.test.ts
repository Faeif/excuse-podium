import { describe, expect, it } from 'vitest'
import {
  CLONE_PREVIEW_PRESETS,
  evaluateClipQuality,
  formatBytesCompact,
  VOICE_CLONE_COST_COINS,
  VOICE_CLONE_MAX_BYTES,
} from '../../src/lib/voiceClone.ts'

describe('voiceClone UX helpers', () => {
  it('flags oversized, too-long, too-short, and too-quiet clips before charging coins', () => {
    expect(VOICE_CLONE_COST_COINS).toBe(50)
    expect(evaluateClipQuality({ durationSec: 20, sizeBytes: 120_000, peakLevel: 0.4 })).toBe(
      'good',
    )
    expect(evaluateClipQuality({ durationSec: 3, sizeBytes: 50_000, peakLevel: 0.4 })).toBe(
      'too_short',
    )
    expect(evaluateClipQuality({ durationSec: 125, sizeBytes: 500_000, peakLevel: 0.4 })).toBe(
      'too_long',
    )
    expect(evaluateClipQuality({ durationSec: 15, sizeBytes: 100_000, peakLevel: 0.005 })).toBe(
      'too_quiet',
    )
    expect(evaluateClipQuality({ durationSec: 20, sizeBytes: VOICE_CLONE_MAX_BYTES + 1 })).toBe(
      'too_large',
    )
  })

  it('ships 3 i18n-backed sandbox preview presets and compact byte formatting', () => {
    expect(CLONE_PREVIEW_PRESETS).toHaveLength(3)
    expect(CLONE_PREVIEW_PRESETS.map((p) => p.id)).toEqual(['calm', 'playful', 'whisper'])
    expect(CLONE_PREVIEW_PRESETS.every((p) => p.textKey.startsWith('voiceClone.'))).toBe(true)
    expect(formatBytesCompact(512)).toBe('512 B')
    expect(formatBytesCompact(24_576)).toBe('24 KB')
    expect(formatBytesCompact(2 * 1024 * 1024)).toBe('2.0 MB')
  })
})
