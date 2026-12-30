import { STORY_FORMATS } from '@ep/contracts'
import { describe, expect, it } from 'vitest'
import { listCatalogSummaries } from './catalog.ts'
import { listUnchainedCatalogSummaries } from './unchainedCatalog.ts'

describe('Explore Filter Anti-Empty-Catalog Coverage Gate (136 Episodes)', () => {
  const all = [...listCatalogSummaries(), ...listUnchainedCatalogSummaries()]

  it('has 136 total episodes (100 classic + 36 Unchained Worlds) with explicit formats', () => {
    expect(all.length).toBeGreaterThanOrEqual(136)
    for (const item of all) {
      expect(item.format, `${item.id} missing format`).toBeTruthy()
    }
  })

  it('guarantees >= 4 episodes for EVERY Visual Style filter chip', () => {
    const counts = {
      illustrated: all.filter((i) => (i.visualStyle ?? 'portrait') === 'portrait').length,
      stickman: all.filter((i) => i.visualStyle === 'stickman-2d' || i.visualStyle === 'custom-2d')
        .length,
      pixel: all.filter((i) => i.visualStyle === 'pixel-2d').length,
      '3d': all.filter((i) => i.visualStyle === 'blocky-3d' || i.visualStyle === 'model-3d').length,
      living: all.filter((i) => i.visualStyle === 'living-portrait' || i.visualStyle === 'model-3d')
        .length,
    }
    for (const [style, n] of Object.entries(counts)) {
      expect(n, `style=${style} has only ${n} episodes`).toBeGreaterThanOrEqual(4)
    }
  })

  it('guarantees >= 4 episodes for EVERY Game Format filter chip', () => {
    for (const fmt of STORY_FORMATS) {
      const n = all.filter((i) => (i.format ?? 'anime-vn') === fmt).length
      expect(n, `format=${fmt} has only ${n} episodes`).toBeGreaterThanOrEqual(4)
    }
  })

  it('guarantees >= 8 episodes for EVERY Difficulty, Length, and Play Mode chip', () => {
    expect(all.filter((i) => i.difficulty <= 2).length).toBeGreaterThanOrEqual(8)
    expect(all.filter((i) => i.difficulty === 3).length).toBeGreaterThanOrEqual(8)
    expect(all.filter((i) => i.difficulty >= 4).length).toBeGreaterThanOrEqual(8)
    expect(all.filter((i) => i.minutes <= 4).length).toBeGreaterThanOrEqual(8)
    expect(all.filter((i) => i.minutes >= 5 && i.minutes <= 8).length).toBeGreaterThanOrEqual(8)
    expect(all.filter((i) => i.minutes >= 9).length).toBeGreaterThanOrEqual(8)
    expect(all.filter((i) => i.playModes.includes('solo')).length).toBeGreaterThanOrEqual(8)
    expect(
      all.filter((i) => i.playModes.includes('party') || i.playModes.includes('online')).length,
    ).toBeGreaterThanOrEqual(8)
  })

  it('keeps high-traffic cross-filter intersections non-empty (e.g. chat-rp + mid + solo)', () => {
    const chatMidSolo = all.filter(
      (i) =>
        i.format === 'chat-rp' &&
        i.difficulty === 3 &&
        i.minutes >= 5 &&
        i.minutes <= 8 &&
        i.playModes.includes('solo'),
    )
    expect(chatMidSolo.length).toBeGreaterThanOrEqual(1)

    const stickmanShort = all.filter(
      (i) => (i.visualStyle === 'stickman-2d' || i.visualStyle === 'custom-2d') && i.minutes <= 4,
    )
    expect(stickmanShort.length).toBeGreaterThanOrEqual(4)
  })
})
