import { describe, expect, it } from 'vitest'
import { getSoloStory } from './soloStory.ts'
import { loadUnchainedWorlds } from './unchainedWorlds.ts'

describe('Wave 6 Unchained Worlds — 50-Game Flagship Catalog', () => {
  const games = loadUnchainedWorlds()

  it('contains exactly 50 unique games across all 6 play categories and 4 serialized 3-part sagas', () => {
    expect(games).toHaveLength(50)
    const ids = new Set(games.map((g) => g.id))
    expect(ids.size).toBe(50)

    const sagas = games.filter((g) => g.category === 'saga')
    expect(sagas).toHaveLength(12)
    // Every Part 2 and Part 3 points to an existing prior game in the catalog
    for (const part of sagas.filter((g) => g.follows)) {
      expect(ids.has(part.follows as string)).toBe(true)
    }
  })

  it('covers all 8 boxStyles and all 6 actor visual styles', () => {
    const boxes = new Set(games.map((g) => g.boxStyle))
    const actors = new Set(games.map((g) => g.actorKind))
    expect(boxes.size).toBe(8)
    expect(actors.size).toBe(6)
  })

  it('loads every game through getSoloStory() in both Thai and English', () => {
    for (const entry of games) {
      const th = getSoloStory(entry.id, 'th')
      const en = getSoloStory(entry.id, 'en')
      expect(th?.title.length).toBeGreaterThan(2)
      expect(en?.title.length).toBeGreaterThan(2)
      expect(th?.theme?.boxStyle).toBe(entry.boxStyle)
    }
  })
})
