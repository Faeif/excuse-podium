import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CATALOG_SEASONS, playMinutes, STORY_MOODS } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import {
  CATALOG_SEASON_METADATA,
  loadAllCatalogEpisodes,
  toPublicCatalogEpisode,
} from './catalog.ts'
import { getSoloStory } from './soloStory.ts'

const ASSETS_MANIFEST_PATH = fileURLToPath(new URL('../../assets/manifest.json', import.meta.url))
const AUDIO_MANIFEST_PATH = fileURLToPath(
  new URL('../../assets/audio-manifest.json', import.meta.url),
)

describe('100-Episode Universe Catalog integrity & anti-slop validation', () => {
  const assetManifest = JSON.parse(readFileSync(ASSETS_MANIFEST_PATH, 'utf8')) as Record<
    string,
    { kind: string }
  >
  const audioManifest = JSON.parse(readFileSync(AUDIO_MANIFEST_PATH, 'utf8')) as Record<
    string,
    unknown
  >
  const allBackdropIds = Object.entries(assetManifest)
    .filter(([, meta]) => meta.kind === 'backdrop')
    .map(([id]) => id)

  test('says how long each story really takes, and there is some of every mood', () => {
    const episodes = loadAllCatalogEpisodes()
    for (const { id, minutes } of episodes) {
      const story = getSoloStory(id, 'th')
      expect(story && playMinutes(story), id).toBe(minutes)
    }
    expect(new Set(episodes.map(({ mood }) => mood))).toEqual(new Set(STORY_MOODS))
  })

  test('contains exactly 100 unique episodes across 10 seasons (10 per season)', () => {
    const episodes = loadAllCatalogEpisodes()
    expect(episodes).toHaveLength(100)
    expect(CATALOG_SEASON_METADATA).toHaveLength(10)

    const counts = new Map<string, number>()
    const ids = new Set<string>()
    const numbers = new Set<number>()
    const titlesTh = new Set<string>()
    const titlesEn = new Set<string>()
    const hooksTh = new Set<string>()

    for (const ep of episodes) {
      counts.set(ep.seasonId, (counts.get(ep.seasonId) ?? 0) + 1)
      ids.add(ep.id)
      numbers.add(ep.episodeNumber)
      titlesTh.add(ep.titleTh)
      titlesEn.add(ep.titleEn)
      hooksTh.add(ep.hookTh)
    }

    for (const season of CATALOG_SEASONS) {
      expect(counts.get(season)).toBe(10)
    }
    expect(ids.size).toBe(100)
    expect(numbers.size).toBe(100)
    expect(titlesTh.size).toBe(100)
    expect(titlesEn.size).toBe(100)
    expect(hooksTh.size).toBe(100)
  })

  test('validates every assetId, backdrop coverage (all 60), cast roles, DAG reachability, endings, and secret stripping', () => {
    const episodes = loadAllCatalogEpisodes()
    const usedBackdrops = new Set<string>()
    let flagshipCount = 0

    for (const ep of episodes) {
      if (ep.flagship) flagshipCount++
      expect(assetManifest[ep.primaryBackdropId], `${ep.id} primaryBackdropId`).toBeDefined()
      expect(assetManifest[ep.secondaryBackdropId], `${ep.id} secondaryBackdropId`).toBeDefined()
      expect(audioManifest[ep.bgmId], `${ep.id} bgmId`).toBeDefined()
      usedBackdrops.add(ep.primaryBackdropId)
      usedBackdrops.add(ep.secondaryBackdropId)

      // Exact 3 cast roles: lead, ally, gossip
      expect(ep.cast.map((c) => c.role)).toEqual(['lead', 'ally', 'gossip'])
      for (const member of ep.cast) {
        expect(assetManifest[member.assetId], `${ep.id} cast ${member.id}`).toBeDefined()
      }

      // Valid chapter DAG with no broken references or dead-ends
      const chapterIds = new Set(ep.chapters.map((c) => c.id))
      expect(chapterIds.size).toBe(ep.chapters.length)
      for (const ch of ep.chapters) {
        expect(assetManifest[ch.backdropId], `${ep.id}/${ch.id} backdrop`).toBeDefined()
        for (const nextId of ch.nextChapterIds) {
          expect(chapterIds.has(nextId), `${ep.id}/${ch.id} next ${nextId}`).toBe(true)
        }
        for (const opt of ch.choices) {
          expect(chapterIds.has(opt.nextChapterId), `${ep.id}/${ch.id} choice ${opt.id}`).toBe(true)
        }
      }

      // Endings: exactly 4 with 1 secret ending
      expect(ep.endings.filter((e) => e.secret)).toHaveLength(1)
      expect(new Set(ep.endings.map((e) => e.kind))).toEqual(
        new Set(['true_save', 'chaotic_save', 'busted', 'secret']),
      )

      // Server-only directorSecretNotes must be stripped in public DTO
      const pub = toPublicCatalogEpisode(ep)
      expect('directorSecretNotes' in pub).toBe(false)
    }

    expect(flagshipCount).toBeGreaterThanOrEqual(10)
    // Every single one of the 60 repo backdrops is actively used across the 100 episodes
    const missingBackdrops = allBackdropIds.filter((id) => !usedBackdrops.has(id))
    expect(missingBackdrops).toEqual([])
  })
})
