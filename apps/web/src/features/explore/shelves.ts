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
): Shelves {
  const { unfinished, fresh } = stockShelf(items, saveOf, seed)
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
  const playedOf = (id: string) =>
    [...finished, ...unfinished].filter(({ seasonId }) => seasonId === id)
  const byPlayed = seasons.toSorted((a, b) => playedOf(b.id).length - playedOf(a.id).length)
  const [like] = byPlayed[0] ? playedOf(byPlayed[0].id) : []
  const inGenre = (id: string) =>
    [...unfinished, ...fresh, ...finished].filter((item) => item.seasonId === id)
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
    genres: byPlayed.map((season) => ({ season, items: inGenre(season.id) })),
    all: [...unfinished, ...fresh, ...finished],
  }
}
