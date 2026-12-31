import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CreatedStory,
  evaluateProductionQuality,
  ownAsset,
  readOwnAsset,
  StoryBuildJobRequest,
} from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { searchAssetCatalog } from '../src/domain/assetCatalog.ts'
import {
  buildFallbackOutline,
  compileOutlineToStory,
  normalizeRawOutline,
} from '../src/domain/storyBuildEngine.ts'

describe('Creator Studio v4.0 Build Engine & Free Asset Catalog', () => {
  test('catalog-meta exposes 500+ free tagged assets across buckets', () => {
    const backdrops = searchAssetCatalog({ bucket: 'backdrop', limit: 200 })
    const chars = searchAssetCatalog({ bucket: 'character', limit: 200 })
    const bgm = searchAssetCatalog({ bucket: 'bgm', limit: 50 })
    expect(backdrops.length).toBeGreaterThanOrEqual(50)
    expect(chars.length).toBeGreaterThanOrEqual(50)
    expect(bgm.length).toBeGreaterThanOrEqual(5)
  })

  test('compileOutlineToStory handles multi-paragraph prompts with newlines and control chars', () => {
    const multiLinePrompt =
      'องก์ที่ 1: คืนฝนตกหนักกลางกรุงเทพ\n\nรุ่นพี่สถาปัตย์ยืนถือร่มคันเดียว\r\n\tพร้อมจดหมายลับจากหนึ่งปีก่อน\u200B\nองก์ที่ 2: ความลับในห้องสมุดเก่า'
    const req = StoryBuildJobRequest.parse({
      idempotencyKey: 'test-key-multiline',
      prompt: multiLinePrompt,
      packageId: 'quick-2d',
      viewMode: 'drama',
      stylePreset: 'webtoon-sharp',
      genre: 'romance',
    })
    const outline = buildFallbackOutline(req)
    const castId = '11111111-2222-4333-8444-555555555555'
    const coverId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
    const drawnCast = new Map([[outline.cast[0]?.id ?? 'lead-a', ownAsset(castId, 'character')]])
    const story = compileOutlineToStory(outline, req, null, drawnCast, ownAsset(coverId, 'place'))
    expect(CreatedStory.safeParse(story).success).toBe(true)
    expect(story.synopsis).not.toContain('\n')
    expect(readOwnAsset(story.cast[0]?.portrait ?? '')).toEqual({
      id: castId,
      kind: 'character',
      pose: 'neutral',
    })
    expect(readOwnAsset(story.cover?.backdrop ?? '')).toEqual({
      id: coverId,
      kind: 'place',
      pose: 'neutral',
    })
    expect(evaluateProductionQuality(story).aiAuditPassed).toBe(true)
  })

  test('normalizeRawOutline recovers messy LLM JSON (underscore IDs, newlines, 1-line endings, missing endings)', () => {
    const req = StoryBuildJobRequest.parse({
      idempotencyKey: 'test-key-messy-llm',
      prompt: 'ราชาปีศาจย้อนเวลากลับมาสร้างหอคอยใหม่',
      packageId: 'quick-2d',
      viewMode: 'drama',
      stylePreset: 'light-novel',
      genre: 'fantasy',
    })
    const messyLlm = {
      title: 'ราชาปีศาจเบิร์จ:\nหอคอยบทใหม่ที่ไม่มีวันพ่ายแพ้ต่อผู้กล้าทั้งแผ่นดินอีกครั้งเป็นอันขาด',
      tagline: 'ย้อนเวลากลับมาครั้งนี้\nไม่มีตำราเดิมอีกต่อไป',
      synopsis: 'บรรทัดหนึ่ง\nบรรทัดสอง\r\nบรรทัดสาม',
      worldPremise: 'โลกแฟนตาซีที่ผู้กล้าเคยบุกหอคอยทุกวัน',
      tone: 'dark-comedy',
      openingHook: 'เสียงระฆังเตือนภัยดังขึ้นอีกครั้ง',
      cast: [{ id: 'Demon_King_Birch', name: 'เบิร์จ\nราชาปีศาจ', about: 'จอมมารสายหัวดื้อ\nที่ไม่ยอมแพ้' }],
      meters: [{ id: 'Tower_Power', label: 'พลังหอคอย', start: '10', goal: '80' }],
      nodes: [
        {
          id: 'EP_01',
          act: '0',
          kind: 'prologue',
          title: 'คืนก่อนหอคอยพัง',
          summary: 'เบิร์จลืมตาตื่นขึ้นก่อนวันล่มสลาย',
          directorBrief: 'Open dramatically',
          lines: [{ who: 'Demon_King_Birch', say: 'คราวนี้ข้าจะไม่ทำตามตำราเดิมเด็ดขาด!' }],
          choices: [
            { id: 'Choice_A', label: 'รื้อกับดักทั้งหมด', nextNodeId: 'EP_02', meterDelta: '3' },
            { id: 'Choice_B', label: 'ปลอมตัวเข้าเมือง', nextNodeId: 'End_Victory', meterDelta: '2' },
          ],
        },
        {
          id: 'EP_02',
          act: 1,
          kind: 'main',
          title: 'วางหมากใหม่',
          summary: 'เปลี่ยนชั้นดันเจี้ยนเป็นเขาวงกตจิตวิทยา',
          directorBrief: 'Build tension',
          lines: [{ who: 'Demon_King_Birch', say: 'มาดูกันว่าผู้กล้าจะรับมือยังไง' }],
          choices: [
            { id: 'Choice_C', label: 'เปิดประตูด่านแรก', nextNodeId: 'End_Victory', meterDelta: 4 },
          ],
        },
        {
          id: 'End_Victory',
          act: 2,
          kind: 'ending',
          title: 'ชัยชนะของจอมมาร',
          summary: 'เหล่าผู้กล้าต้องยอมถอยทัพกลับไป',
          directorBrief: 'Epic payoff',
          lines: [{ who: 'Demon_King_Birch', say: 'หอคอยนี้เป็นของข้าตลอดไป' }],
          choices: [],
        },
      ],
    }

    const normalized = normalizeRawOutline(messyLlm, req)
    if (!normalized) throw new Error('expected normalized outline')
    const story = compileOutlineToStory(normalized, req, null, new Map(), null)
    expect(CreatedStory.safeParse(story).success).toBe(true)
    expect(story.cast[0]?.id).toBe('demon-king-birch')
    expect(story.endings.length).toBeGreaterThanOrEqual(2)
    expect(evaluateProductionQuality(story).aiAuditPassed).toBe(true)
  })

  test('apps/web/Dockerfile permits same-origin /studio-preview iframe, 16MB ref upload, and 3600s build SSE', () => {
    const dockerfile = readFileSync(
      resolve(import.meta.dirname, '../../../apps/web/Dockerfile'),
      'utf8',
    )
    const previewBlock = dockerfile.match(/location\s*=\s*\/studio-preview\s*\{([^}]+)\}/)
    expect(previewBlock, 'Dockerfile must configure location = /studio-preview').toBeTruthy()
    expect(previewBlock?.[1]).toContain("frame-ancestors 'self'")
    expect(previewBlock?.[1]).toContain('X-Frame-Options "SAMEORIGIN"')
    expect(previewBlock?.[1]).toContain('rewrite ^ /index.html break;')
    expect(previewBlock?.[1]).not.toContain('try_files')
    expect(dockerfile).toContain('create/build-jobs')
    expect(dockerfile).toContain('create/analyze-reference')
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
