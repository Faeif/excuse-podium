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
  const unfinished: CatalogSummaryItem[] = []
  const unplayed: CatalogSummaryItem[] = []
  const seasonPlays = new Map<string, number>()
  let playedCount = 0

  // Single O(N) partition and season affinity tally; avoids O(N^2) includes/filter scans.
  for (const item of items) {
    const save = saveOf(item.id)
    if (save.turn || save.endings.length > 0) {
      playedCount += 1
      seasonPlays.set(item.seasonId, (seasonPlays.get(item.seasonId) ?? 0) + 1)
      if (save.turn) unfinished.push(item)
    } else {
      unplayed.push(item)
    }
  }

  const isNewcomer = playedCount === 0
  const drawn = unplayed
    .map((item) => {
      const pull = Math.min(MAX_SEASON_PULL, seasonPlays.get(item.seasonId) ?? 0)
      const weight =
        1 + (item.flagship ? 2 : 0) + (isNewcomer && item.difficulty <= EASY ? 2 : 0) + pull
      return {
        item,
        luck: seededRandom(seed, item.episodeNumber) ** (1 / weight),
      }
    })
    .sort((a, b) => b.luck - a.luck)

  const turnOf = new Map<string, number>()
  const inTurns = drawn.map(({ item }) => {
    const turn = turnOf.get(item.seasonId) ?? 0
    turnOf.set(item.seasonId, turn + 1)
    return { item, turn }
  })
  return {
    unfinished,
    fresh: inTurns.sort((a, b) => a.turn - b.turn).map(({ item }) => item),
  }
}
