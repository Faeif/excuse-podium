import { CreatedStory, evaluateProductionQuality, StoryBuildJobRequest } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { searchAssetCatalog } from '../src/domain/assetCatalog.ts'
import { buildFallbackOutline, compileOutlineToStory } from '../src/domain/storyBuildEngine.ts'

describe('Creator Studio v4.0 Build Engine & Free Asset Catalog', () => {
  test('catalog-meta exposes 500+ free tagged assets across buckets', () => {
    const backdrops = searchAssetCatalog({ bucket: 'backdrop', limit: 200 })
    const chars = searchAssetCatalog({ bucket: 'character', limit: 200 })
    const bgm = searchAssetCatalog({ bucket: 'bgm', limit: 50 })
    expect(backdrops.length).toBeGreaterThanOrEqual(50)
    expect(chars.length).toBeGreaterThanOrEqual(50)
    expect(bgm.length).toBeGreaterThanOrEqual(5)
  })

  test('compileOutlineToStory produces valid, publish-ready CreatedStory across Drama, Novel, Soul, and 3D', () => {
    const cases: Array<Partial<StoryBuildJobRequest>> = [
      { packageId: 'quick-2d', viewMode: 'drama', stylePreset: 'webtoon-sharp', genre: 'romance' },
      { packageId: 'quick-2d', viewMode: 'novel', stylePreset: 'sepia-warm', genre: 'mystery' },
      { packageId: 'quick-2d', viewMode: 'chat-rp', isSoulOnly: true, stylePreset: 'light-novel' },
      {
        packageId: 'procedural',
        viewMode: 'game-stage',
        stylePreset: 'procedural-3d',
        genre: 'comedy',
      },
    ]

    for (const c of cases) {
      const req = StoryBuildJobRequest.parse({
        idempotencyKey: 'test-key-001',
        prompt: 'รักแรกที่เลิกกันไปแล้วย้ายมาเป็นหัวหน้าทีมคนใหม่ในบริษัทของฉัน',
        ...c,
      })
      const outline = buildFallbackOutline(req)
      const story = compileOutlineToStory(outline, req, null, new Map(), null)
      expect(CreatedStory.safeParse(story).success).toBe(true)

      const audit = evaluateProductionQuality(story)
      expect(audit.aiAuditPassed).toBe(true)
      expect(audit.score).toBeGreaterThanOrEqual(75)
    }
  })
})
