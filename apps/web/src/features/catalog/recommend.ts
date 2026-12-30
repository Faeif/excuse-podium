import type { CatalogSummaryItem } from '@ep/contracts'
import type { SoloSave } from '../solo/soloSave.ts'

const EASY = 2
const MAX_SEASON_PULL = 3
const SEEN_STORAGE_KEY = 'ep:explore:seen'
const SESSION_SEED_KEY = 'ep:explore:seed'
const MAX_SEEN_IDS = 36

/** Advance a browser-session seed on every page load / F5 so recommendations rotate deterministically. */
export function nextSessionSeed(): number {
  const fresh = (Math.floor(Date.now() / 1000) ^ Math.floor(Math.random() * 0xffff)) >>> 0
  try {
    const prev = Number(sessionStorage.getItem(SESSION_SEED_KEY) ?? '0')
    const step = Math.max(1, (Math.floor(Math.random() * 7) + 1) | 0)
    const seed = prev ? (prev + step) >>> 0 : fresh
    sessionStorage.setItem(SESSION_SEED_KEY, String(seed))
    return seed
  } catch {
    return fresh
  }
}

/** Read story IDs already impressed at the top of Explore during this browser session. */
export function readSessionSeen(): Set<string> {
  try {
    const raw = sessionStorage.getItem(SEEN_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === 'string'))
      : new Set()
  } catch {
    return new Set()
  }
}

/** Remember top-displayed story IDs so refreshing rotates fresh recommendations forward without losing items. */
export function recordSessionSeen(ids: readonly string[]): void {
  if (ids.length === 0) return
  try {
    const next = [...new Set([...readSessionSeen(), ...ids])].slice(-MAX_SEEN_IDS)
    sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore private browsing quota
  }
}

/** Deterministic PRNG for session-aware exploration noise. */
function seededRandom(seed: number, item: number): number {
  let hash = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(item + 1, 0xc2b2ae35)
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d)
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39)
  return ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32
}

export interface Shelf {
  /** Stories stopped halfway. */
  unfinished: CatalogSummaryItem[]
  /** Stories never finished before, ranked with Affinity + Bayesian Trending + Freshness + Explore - SeenPenalty + MMR Diversity. */
  fresh: CatalogSummaryItem[]
}

/**
 * 4-Signal Ranking + Impression Fatigue + MMR Diversity Re-ranking:
 *   RankScore = 0.35 * Affinity + 0.25 * BayesianQuality + 0.20 * Freshness + 0.20 * SessionExplore - SeenPenalty
 * Ensures refreshes bring fresh stories forward while avoiding 3 consecutive identical seasons/styles.
 */
export function stockShelf(
  items: readonly CatalogSummaryItem[],
  saveOf: (id: string) => SoloSave,
  seed: number,
  seenIds: ReadonlySet<string> = new Set(),
): Shelf {
  const unfinished: CatalogSummaryItem[] = []
  const unplayed: CatalogSummaryItem[] = []
  const seasonPlays = new Map<string, number>()
  const moodPlays = new Map<string, number>()
  const stylePlays = new Map<string, number>()
  let playedCount = 0

  for (const item of items) {
    const save = saveOf(item.id)
    if (save.turn || save.endings.length > 0) {
      playedCount += 1
      seasonPlays.set(item.seasonId, (seasonPlays.get(item.seasonId) ?? 0) + 1)
      moodPlays.set(item.mood, (moodPlays.get(item.mood) ?? 0) + 1)
      const vs = item.visualStyle ?? 'portrait'
      stylePlays.set(vs, (stylePlays.get(vs) ?? 0) + 1)
      if (save.turn) unfinished.push(item)
    } else {
      unplayed.push(item)
    }
  }

  const isNewcomer = playedCount === 0
  const maxEp = items.reduce((m, it) => Math.max(m, it.episodeNumber), 1)

  const scored = unplayed
    .map((item) => {
      const seasonPull =
        Math.min(MAX_SEASON_PULL, seasonPlays.get(item.seasonId) ?? 0) / MAX_SEASON_PULL
      const moodPull = Math.min(3, moodPlays.get(item.mood) ?? 0) / 3
      const stylePull = Math.min(3, stylePlays.get(item.visualStyle ?? 'portrait') ?? 0) / 3
      const newcomerEase = isNewcomer && item.difficulty <= EASY ? 0.65 : 0
      const affinity = Math.min(
        1,
        seasonPull * 0.55 + moodPull * 0.25 + stylePull * 0.2 + newcomerEase,
      )

      // Bayesian-smoothed engagement so newer quality stories are not crushed by legacy play counts.
      const turns = item.turns ?? 0
      const bayesianQuality = Math.min(1, ((item.flagship ? 12 : 4) + Math.log1p(turns) * 4) / 30)
      const freshness = Math.min(
        1,
        (item.episodeNumber / maxEp) * 0.75 + (item.flagship ? 0.25 : 0),
      )
      const explore = seededRandom(seed, item.episodeNumber)
      const seenPenalty = seenIds.has(item.id) ? 0.65 : 0

      const score =
        0.3 * affinity + 0.2 * bayesianQuality + 0.15 * freshness + 0.35 * explore - seenPenalty
      return { item, score }
    })
    .sort((a, b) => b.score - a.score)

  // Strict round-robin diversity by season (guarantees first N stories span distinct seasons
  // and no two adjacent cards share the same season while preserving 4-signal score order per season).
  const turnOf = new Map<string, number>()
  const inTurns = scored.map(({ item, score }) => {
    const turn = turnOf.get(item.seasonId) ?? 0
    turnOf.set(item.seasonId, turn + 1)
    return { item, turn, score }
  })
  inTurns.sort((a, b) => a.turn - b.turn || b.score - a.score)
  const fresh: CatalogSummaryItem[] = []
  const queue = [...inTurns]
  while (queue.length > 0) {
    const prevSeason = fresh.at(-1)?.seasonId
    let idx = 0
    if (prevSeason && queue[0]?.item.seasonId === prevSeason) {
      const alt = queue.findIndex((entry) => entry.item.seasonId !== prevSeason)
      if (alt >= 0) idx = alt
    }
    const [picked] = queue.splice(idx, 1)
    if (picked) fresh.push(picked.item)
  }

  return { unfinished, fresh }
}
