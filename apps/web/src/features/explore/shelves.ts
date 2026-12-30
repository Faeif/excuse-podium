import type { CatalogListResponse, CatalogSummaryItem } from '@ep/contracts'
import { stockShelf } from '../catalog/recommend.ts'
import type { SoloSave } from '../solo/soloSave.ts'

const ON_SHELF = 12
const EASY = 2

type Season = CatalogListResponse['seasons'][number]

export interface Shelves {
  /** The one story to start with today. */
  pick: CatalogSummaryItem | undefined
  unfinished: CatalogSummaryItem[]
  forYou: CatalogSummaryItem[]
  /** More of the genre somebody has played most. */
  because: { like: CatalogSummaryItem; items: CatalogSummaryItem[] } | null
  easy: CatalogSummaryItem[]
  /** Genres that have been played come first. */
  genres: { season: Season; items: CatalogSummaryItem[] }[]
  /** Everything once: what is new to the player, then what they have finished. */
  all: CatalogSummaryItem[]
}

export function shelvesOf(
  { items, seasons }: CatalogListResponse,
  saveOf: (id: string) => SoloSave,
  seed: number,
  seenIds?: ReadonlySet<string>,
): Shelves {
  const { unfinished, fresh } = stockShelf(items, saveOf, seed, seenIds)
  const known = new Set([...unfinished, ...fresh])
  const finished = items.filter((item) => !known.has(item))
  const isOpen = (item: CatalogSummaryItem) =>
    !item.part || saveOf(item.part.after).endings.length > 0
  const pick =
    fresh.find((item) => isOpen(item) && item.speaksFirst !== false) ??
    fresh.find(isOpen) ??
    fresh[0]
  const rest = pick ? fresh.filter((item) => item !== pick) : fresh
  const forYou = rest.slice(0, ON_SHELF)
  const all = [...unfinished, ...fresh, ...finished]

  // Single O(N) grouping by season keeps genre sorting O(S log S) instead of O(S log S * N).
  const playedBySeason = new Map<string, CatalogSummaryItem[]>()
  for (const item of finished) {
    const list = playedBySeason.get(item.seasonId)
    if (list) list.push(item)
    else playedBySeason.set(item.seasonId, [item])
  }
  for (const item of unfinished) {
    const list = playedBySeason.get(item.seasonId)
    if (list) list.push(item)
    else playedBySeason.set(item.seasonId, [item])
  }

  const allBySeason = new Map<string, CatalogSummaryItem[]>()
  for (const item of all) {
    const list = allBySeason.get(item.seasonId)
    if (list) list.push(item)
    else allBySeason.set(item.seasonId, [item])
  }

  const byPlayed = seasons.toSorted(
    (a, b) => (playedBySeason.get(b.id)?.length ?? 0) - (playedBySeason.get(a.id)?.length ?? 0),
  )
  const [like] = byPlayed[0] ? (playedBySeason.get(byPlayed[0].id) ?? []) : []
  return {
    pick,
    unfinished,
    forYou,
    because: like
      ? { like, items: fresh.filter(({ seasonId }) => seasonId === like.seasonId) }
      : null,
    easy: rest
      .slice(ON_SHELF)
      .filter(({ difficulty }) => difficulty <= EASY)
      .slice(0, ON_SHELF),
    genres: byPlayed.map((season) => ({ season, items: allBySeason.get(season.id) ?? [] })),
    all,
  }
}
