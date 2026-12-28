import { getSoloStory, loadSoloJudgePrompt } from '@ep/scenarios'
import type { Redis } from 'ioredis'
import { describe, expect, it, vi } from 'vitest'
import { StoryMetricsBuffer } from '../src/adapters/metricsBuffer.ts'
import {
  computeCultureFit,
  type FeedCandidate,
  qualifiesForViralTranslation,
  rankPersonalizedFeed,
  wilsonLowerBound,
} from '../src/domain/feedRanker.ts'
import { buildSoloJudgeMessages } from '../src/domain/soloJudge.ts'

describe('4-Stage Personalized Cross-Border Feed Ranker', () => {
  const nowMs = Date.UTC(2026, 11, 29, 0, 0, 0)

  it('prevents 1-play clickbait from beating high-depth completed stories via Wilson lower bound', () => {
    const luckyOnePlay = wilsonLowerBound(1, 1)
    const provenHit = wilsonLowerBound(180, 200)
    expect(provenHit).toBeGreaterThan(luckyOnePlay)
  })

  it('gates Tier 1 viral localization properly by cultural scope, turns, and completion rate', () => {
    expect(
      qualifiesForViralTranslation({
        turns: 250,
        plays: 50,
        completions: 25,
        culturalScope: 'regional',
      }),
    ).toBe(true)
    expect(
      qualifiesForViralTranslation({
        turns: 500,
        plays: 50,
        completions: 40,
        culturalScope: 'local',
      }),
    ).toBe(false)
    expect(
      qualifiesForViralTranslation({
        turns: 120,
        plays: 30,
        completions: 25,
        culturalScope: 'universal',
      }),
    ).toBe(false)
  })

  it('ranks local + taste-aligned stories highest, filters seen/completed, and enforces diversity spacing', () => {
    const base = {
      originCountry: 'TH',
      hasViewerTranslation: true,
      plays: 40,
      turns: 320,
      completions: 28,
      hearts: 12,
      shares: 4,
      bounces: 2,
      publishedAtMs: nowMs - 4 * 3_600_000,
    }

    const candidates: FeedCandidate[] = [
      {
        ...base,
        slug: 'th-office-1',
        originLocale: 'th',
        culturalScope: 'regional',
        genre: 'office',
        creatorId: 'c1',
      },
      {
        ...base,
        slug: 'th-office-2',
        originLocale: 'th',
        culturalScope: 'regional',
        genre: 'office',
        creatorId: 'c1',
      },
      {
        ...base,
        slug: 'th-horror-1',
        originLocale: 'th',
        culturalScope: 'regional',
        genre: 'horror',
        creatorId: 'c2',
      },
      {
        ...base,
        slug: 'vn-breakout-1',
        originLocale: 'vi',
        originCountry: 'VN',
        culturalScope: 'regional',
        genre: 'romance',
        creatorId: 'c3',
      },
      {
        ...base,
        slug: 'seen-story',
        originLocale: 'th',
        culturalScope: 'regional',
        genre: 'campus',
        creatorId: 'c4',
      },
    ]

    const viewer = {
      locale: 'th',
      country: 'TH',
      genreWeights: { office: 0.95, horror: 0.8, romance: 0.6 },
      followedCreatorIds: new Set<string>(),
      seenSlugs: new Set(['seen-story']),
      completedSlugs: new Set<string>(),
      nowMs,
    }

    const [thOffice, , , vnBreakout] = candidates
    expect(thOffice && computeCultureFit(thOffice, viewer)).toBe(1.0)
    expect(vnBreakout && computeCultureFit(vnBreakout, viewer)).toBe(0.72)

    const ranked = rankPersonalizedFeed(candidates, viewer, 4)
    expect(ranked.map((r) => r.candidate.slug)).not.toContain('seen-story')
    // Diversity spacing separates the two identical-genre office stories from the same creator.
    expect(ranked[0]?.candidate.slug).toBe('th-office-1')
    expect(ranked[1]?.candidate.genre).not.toBe('office')
  })
})

describe('StoryMetricsBuffer batched Redis pipeline flushing', () => {
  it('coalesces multiple increments into a single Redis pipeline execution', async () => {
    const sadd = vi.fn().mockReturnThis()
    const hincrby = vi.fn().mockReturnThis()
    const expire = vi.fn().mockReturnThis()
    const exec = vi.fn().mockResolvedValue([])
    const fakeRedis = {
      pipeline: vi.fn(() => ({ sadd, hincrby, expire, exec })),
    } as unknown as Pick<Redis, 'pipeline'>

    const buffer = new StoryMetricsBuffer({ redis: fakeRedis })
    buffer.record('story-a', 'turns', 1)
    buffer.record('story-a', 'turns', 3)
    buffer.record('story-a', 'plays', 1)
    buffer.record('story-b', 'hearts', 1)

    const flushed = await buffer.flush()
    expect(flushed).toBe(2)
    expect(buffer.pendingStoryCount).toBe(0)
    expect(sadd).toHaveBeenCalledWith('ep:metrics:dirty', 'story-a', 'story-b')
    expect(hincrby).toHaveBeenCalledWith('ep:metrics:delta:story-a', 'turns', 4)
    expect(hincrby).toHaveBeenCalledWith('ep:metrics:delta:story-a', 'plays', 1)
    expect(hincrby).toHaveBeenCalledWith('ep:metrics:delta:story-b', 'hearts', 1)
    expect(exec).toHaveBeenCalledTimes(1)
  })
})

describe('LLM Prompt Prefix Caching stability in soloJudge', () => {
  it('keeps the system prompt byte-identical across turns while rotating the per-request nonce in user JSON', () => {
    const story = getSoloStory('s10-dentist-floss-lie', 'th')
    expect(story).toBeTruthy()
    if (!story) return
    const qNode = story.nodes.find((n) => n.kind === 'choice' && n.say)
    expect(qNode).toBeTruthy()
    if (!qNode) return

    const prompt = loadSoloJudgePrompt()
    const m1 = buildSoloJudgeMessages(prompt, {
      story,
      locale: 'th',
      nodeId: qNode.id,
      excuse: 'ผมใช้ไหมขัดฟันทุกวันครับ',
      before: [],
      lastChance: false,
      mustDoubt: false,
    })
    const m2 = buildSoloJudgeMessages(prompt, {
      story,
      locale: 'th',
      nodeId: qNode.id,
      excuse: 'จริงๆ เมื่อเช้าก็ใช้ครับ',
      before: [],
      lastChance: false,
      mustDoubt: false,
    })

    expect(m1.system).toBe(m2.system)
    const u1 = JSON.parse(m1.user) as { delimiterTag: string; excuse: string }
    const u2 = JSON.parse(m2.user) as { delimiterTag: string; excuse: string }
    expect(u1.delimiterTag).not.toBe(u2.delimiterTag)
    expect(u1.excuse).toContain(`<${u1.delimiterTag}>`)
  })
})
