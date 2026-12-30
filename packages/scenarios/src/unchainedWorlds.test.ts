import { describe, expect, it } from 'vitest'
import { catalogRoomEpisode } from './catalogRoom.ts'
import { listCatalogSagaSummaries } from './sagas/index.ts'
import { getSoloStory } from './soloStory.ts'
import { getUnchainedPublicEpisode, listUnchainedCatalogSummaries } from './unchainedCatalog.ts'
import { loadUnchainedWorlds } from './unchainedWorlds.ts'

describe('Unchained Worlds — 36 Handcrafted Multi-Style Games & Anti-Slop Gate', () => {
  const games = loadUnchainedWorlds()

  it('contains 36 unique handcrafted games covering all 6 play categories and a 3-part saga', () => {
    expect(games).toHaveLength(36)
    const ids = new Set(games.map((g) => g.id))
    expect(ids.size).toBe(36)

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

  it('enforces 0% duplicate ending titles and 0% duplicate choice labels across all 36 games (Anti-Slop)', () => {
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

  it('covers all 5 visual styles, all 5 interactive after modes, all 5 device kinds, minigames, and roleBriefs', () => {
    const actors = new Set(games.map((g) => g.actorKind))
    for (const expectedStyle of [
      'living-portrait',
      'portrait',
      'stickman-2d',
      'pixel-2d',
      'blocky-3d',
    ]) {
      expect(actors.has(expectedStyle), `missing actor style ${expectedStyle}`).toBe(true)
    }

    const afterKinds = new Set<string>()
    const deviceKinds = new Set<string>()
    for (const entry of games) {
      const th = entry.stories.th
      expect(th.scenes.length, `${entry.id} scenes`).toBeGreaterThanOrEqual(3)
      expect(th.endings.length, `${entry.id} endings`).toBeGreaterThanOrEqual(4)
      expect(
        new Set(th.scenes.map((s) => s.backdrop)).size,
        `${entry.id} unique backdrops`,
      ).toBeGreaterThanOrEqual(3)
      for (const s of th.scenes) {
        afterKinds.add(s.after.kind)
        for (const thing of s.things ?? []) {
          if (thing.phone) deviceKinds.add('phone')
          if (thing.device) deviceKinds.add(thing.device.kind)
        }
      }
      for (const item of th.items ?? []) {
        if (item.phone) deviceKinds.add('phone')
        if (item.device) deviceKinds.add(item.device.kind)
      }
    }

    for (const k of ['ask', 'evidence', 'input', 'slider', 'minigame']) {
      expect(afterKinds.has(k), `missing interaction mode ${k}`).toBe(true)
    }
    for (const d of ['phone', 'terminal', 'dossier', 'recorder', 'scanner']) {
      expect(deviceKinds.has(d), `missing device kind ${d}`).toBe(true)
    }
    expect(
      games.filter((g) => (g.stories.th.widgets?.length ?? 0) > 0).length,
    ).toBeGreaterThanOrEqual(14)
    expect(games.some((g) => (g.stories.th.roleBriefs?.length ?? 0) >= 6)).toBe(true)
  })

  it('surfaces all 36 games + registered sagas in Explore summaries, PublicCatalogEpisode detail, getSoloStory(), and multiplayer rooms', () => {
    const summaries = listUnchainedCatalogSummaries()
    expect(summaries).toHaveLength(36 + listCatalogSagaSummaries().length)
    for (const entry of games) {
      const th = getSoloStory(entry.id, 'th')
      const en = getSoloStory(entry.id, 'en')
      expect(th?.title.length).toBeGreaterThan(2)
      expect(en?.title.length).toBeGreaterThan(2)
      const pub = getUnchainedPublicEpisode(entry.id)
      expect(pub?.id).toBe(entry.id)
      expect(pub?.format).toBeTruthy()
      if (['coop-2p', 'duel-1v1', 'social-deduction'].includes(entry.category)) {
        const room = catalogRoomEpisode(entry.id, 'th')
        expect(room?.episode.shareSlug).toBe(entry.id)
        expect(room?.episode.roleBriefs?.length).toBeGreaterThanOrEqual(2)
      }
    }
  })
})
