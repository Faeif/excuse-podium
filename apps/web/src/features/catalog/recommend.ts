import type { CatalogSummaryItem } from '@ep/contracts'
import type { SoloSave } from '../solo/soloSave.ts'

const EASY = 2
const MAX_SEASON_PULL = 3

/** The same seed always gives the same numbers, so a page reload does not shuffle the shelf. */
function seededRandom(seed: number, item: number): number {
  let hash = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(item + 1, 0xc2b2ae35)
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d)
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39)
  return ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32
}

export interface Shelf {
  /** Stories stopped halfway. */
  unfinished: CatalogSummaryItem[]
  /** Stories never finished before, best guess first. */
  fresh: CatalogSummaryItem[]
}

/**
 * A weighted draw: flagship stories and seasons the player keeps coming back to are likelier,
 * and a first-time player gets easy ones. Seasons take turns so the shelf never looks the same.
 */
export function stockShelf(
  items: readonly CatalogSummaryItem[],
  saveOf: (id: string) => SoloSave,
  seed: number,
): Shelf {
  const shelf = items.map((item) => ({ item, save: saveOf(item.id) }))
  const played = shelf.filter(({ save }) => save.turn || save.endings.length > 0)
  const pull = (season: string) =>
    Math.min(MAX_SEASON_PULL, played.filter(({ item }) => item.seasonId === season).length)
  const weight = (item: CatalogSummaryItem) =>
    1 +
    (item.flagship ? 2 : 0) +
    (played.length === 0 && item.difficulty <= EASY ? 2 : 0) +
    pull(item.seasonId)

  const drawn = shelf
    .filter((entry) => !played.includes(entry))
    .map(({ item }) => ({
      item,
      luck: seededRandom(seed, item.episodeNumber) ** (1 / weight(item)),
    }))
    .sort((a, b) => b.luck - a.luck)
    .map(({ item }) => item)

  const turnOf = new Map<string, number>()
  const inTurns = drawn.map((item) => {
    const turn = turnOf.get(item.seasonId) ?? 0
    turnOf.set(item.seasonId, turn + 1)
    return { item, turn }
  })
  return {
    unfinished: played.filter(({ save }) => save.turn).map(({ item }) => item),
    fresh: inTurns.sort((a, b) => a.turn - b.turn).map(({ item }) => item),
  }
}
