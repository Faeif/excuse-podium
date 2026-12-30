import { describe, expect, it } from 'vitest'
import { catalogRoomEpisode } from './catalogRoom.ts'
import { getSoloStory } from './soloStory.ts'
import { getUnchainedPublicEpisode, listUnchainedCatalogSummaries } from './unchainedCatalog.ts'
import { loadUnchainedWorlds } from './unchainedWorlds.ts'

describe('Unchained Worlds — 12 Handcrafted Viral Flagship Games & Anti-Slop Gate', () => {
  const games = loadUnchainedWorlds()

  it('contains 12 unique handcrafted flagship games covering all 6 play categories and a 3-part saga', () => {
    expect(games).toHaveLength(12)
    const ids = new Set(games.map((g) => g.id))
    expect(ids.size).toBe(12)

    const categories = new Set(games.map((g) => g.category))
    expect(categories).toEqual(
      new Set(['solo-micro', 'solo-deep', 'saga', 'coop-2p', 'duel-1v1', 'social-deduction']),
    )

    const sagas = games.filter((g) => g.category === 'saga')
    expect(sagas).toHaveLength(3)
    for (const part of sagas.filter((g) => g.follows)) {
      expect(ids.has(part.follows as string)).toBe(true)
    }
  })

  it('enforces 0% duplicate ending titles and 0% duplicate choice labels across games (Anti-Slop)', () => {
    const endingTitles = new Set<string>()
    const choiceLabels = new Set<string>()
    for (const entry of games) {
      for (const locale of ['th', 'en'] as const) {
        const story = entry.stories[locale]
        for (const ending of story.endings) {
          const key = `${locale}:${ending.title.trim().toLowerCase()}`
          expect(endingTitles.has(key), `duplicate ending ${key}`).toBe(false)
          endingTitles.add(key)
        }
        for (const scene of story.scenes) {
          if (scene.after.kind === 'ask') {
            for (const opt of scene.after.options) {
              const key = `${locale}:${opt.label.trim().toLowerCase()}`
              expect(choiceLabels.has(key), `duplicate choice ${key}`).toBe(false)
              choiceLabels.add(key)
            }
          }
        }
      }
    }
  })

  it('covers AAA living-portrait & custom-2d rigs, multi-location backdrops, minigames, devices, and roleBriefs', () => {
    const actors = new Set(games.map((g) => g.actorKind))
    expect(actors.has('living-portrait')).toBe(true)
    expect(actors.has('custom-2d')).toBe(true)
    for (const entry of games) {
      const th = entry.stories.th
      expect(th.scenes.length, `${entry.id} scenes`).toBeGreaterThanOrEqual(3)
      expect(th.endings.length, `${entry.id} endings`).toBeGreaterThanOrEqual(4)
      expect(
        new Set(th.scenes.map((s) => s.backdrop)).size,
        `${entry.id} unique backdrops`,
      ).toBeGreaterThanOrEqual(3)
    }
    expect(games.some((g) => (g.stories.th.widgets?.length ?? 0) > 0)).toBe(true)
    expect(games.some((g) => (g.stories.th.rigs?.length ?? 0) > 0)).toBe(true)
    expect(games.some((g) => (g.stories.th.roleBriefs?.length ?? 0) >= 6)).toBe(true)
  })

  it('surfaces every game in Explore summaries, PublicCatalogEpisode detail, getSoloStory(), and multiplayer rooms', () => {
    const summaries = listUnchainedCatalogSummaries()
    expect(summaries).toHaveLength(12)
    for (const entry of games) {
      const th = getSoloStory(entry.id, 'th')
      const en = getSoloStory(entry.id, 'en')
      expect(th?.title.length).toBeGreaterThan(2)
      expect(en?.title.length).toBeGreaterThan(2)
      expect(getUnchainedPublicEpisode(entry.id)?.id).toBe(entry.id)
      if (['coop-2p', 'duel-1v1', 'social-deduction'].includes(entry.category)) {
        const room = catalogRoomEpisode(entry.id, 'th')
        expect(room?.episode.shareSlug).toBe(entry.id)
        expect(room?.episode.roleBriefs?.length).toBeGreaterThanOrEqual(2)
      }
    }
  })
})
