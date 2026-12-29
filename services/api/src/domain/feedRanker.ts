export type CulturalScope = 'local' | 'regional' | 'universal'

export interface FeedCandidate {
  slug: string
  originLocale: string
  originCountry: string | null
  culturalScope: CulturalScope
  genre: string | null
  creatorId: string | null
  hasViewerTranslation: boolean
  plays: number
  turns: number
  completions: number
  hearts: number
  shares: number
  bounces: number
  publishedAtMs: number
  /** Pre-computed semantic similarity in [0, 1] when vector search is active. */
  semanticSimilarity?: number | undefined
}

export interface FeedViewerContext {
  locale: string
  country: string | null
  genreWeights: Record<string, number>
  followedCreatorIds: ReadonlySet<string>
  seenSlugs: ReadonlySet<string>
  completedSlugs: ReadonlySet<string>
  nowMs?: number | undefined
}

export interface RankedFeedItem {
  candidate: FeedCandidate
  score: number
  isCrossBorder: boolean
}

export const VIRAL_GATE_MIN_TURNS = 200
export const VIRAL_GATE_MIN_COMPLETION_RATE = 0.4

/**
 * Wilson score lower bound (z = 1.96, 95% confidence) prevents 1-play lucky stories
 * and clickbait stories with high bounce rates from dominating the feed.
 */
export function wilsonLowerBound(positive: number, total: number): number {
  if (total <= 0 || positive <= 0) return 0
  const p = Math.min(1, positive / total)
  const z = 1.96
  const z2 = z * z
  const denom = 1 + z2 / total
  const center = p + z2 / (2 * total)
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)
  return Math.max(0, (center - margin) / denom)
}

/** Checks whether a UGC story earned platform-sponsored Tier 1 cross-border localization. */
export function qualifiesForViralTranslation(
  candidate: Pick<FeedCandidate, 'turns' | 'plays' | 'completions' | 'culturalScope'>,
): boolean {
  if (candidate.culturalScope === 'local') return false
  if (candidate.turns < VIRAL_GATE_MIN_TURNS) return false
  const completionRate = candidate.plays > 0 ? candidate.completions / candidate.plays : 0
  return completionRate >= VIRAL_GATE_MIN_COMPLETION_RATE
}

export function computeCultureFit(candidate: FeedCandidate, viewer: FeedViewerContext): number {
  const sameLocale = candidate.originLocale.toLowerCase() === viewer.locale.toLowerCase()
  const sameCountry =
    Boolean(viewer.country && candidate.originCountry) &&
    candidate.originCountry?.toUpperCase() === viewer.country?.toUpperCase()

  if (sameLocale && sameCountry) return 1.0
  if (sameLocale) return 0.92
  if (candidate.culturalScope === 'local') return 0.05
  if (!candidate.hasViewerTranslation) return 0.15
  return candidate.culturalScope === 'regional' ? 0.72 : 0.62
}

export function scoreFeedCandidate(candidate: FeedCandidate, viewer: FeedViewerContext): number {
  const nowMs = viewer.nowMs ?? Date.now()
  const effectivePlays = Math.max(1, candidate.plays)
  const avgTurns = candidate.turns / effectivePlays
  const depthFactor = Math.min(1, avgTurns / 8)
  const positiveSignals =
    candidate.completions +
    candidate.hearts * 1.5 +
    candidate.shares * 2.0 +
    depthFactor * effectivePlays * 0.5
  const totalSignals = effectivePlays * 2 + candidate.bounces * 1.5
  const quality = wilsonLowerBound(positiveSignals, totalSignals)

  const genreAffinity = candidate.genre
    ? Math.max(0, Math.min(1, viewer.genreWeights[candidate.genre] ?? 0.3))
    : 0.3
  const followBoost =
    candidate.creatorId && viewer.followedCreatorIds.has(candidate.creatorId) ? 0.35 : 0
  const semantic = Math.max(0, Math.min(1, candidate.semanticSimilarity ?? 0))
  const affinity = Math.min(1, genreAffinity * 0.55 + semantic * 0.45 + followBoost)

  const cultureFit = computeCultureFit(candidate, viewer)
  const ageHours = Math.max(0, (nowMs - candidate.publishedAtMs) / 3_600_000)
  const freshness = 1 / (1 + ageHours / 48)

  // Cold-start exploration bonus (TikTok 200-view style) for fresh low-impression local stories.
  const isFreshLocal = ageHours <= 48 && candidate.plays < 25 && cultureFit >= 0.9
  const exploreBonus = isFreshLocal ? 0.18 : 0

  return Number(
    (
      quality * 0.38 +
      affinity * 0.24 +
      cultureFit * 0.22 +
      freshness * 0.16 +
      exploreBonus
    ).toFixed(6),
  )
}

/**
 * Full Stage 2–4 ranking pipeline:
 * filters seen/completed items, scores multi-objectively, and enforces genre & creator diversity
 * so no two adjacent cards share the same genre or creator when alternatives exist.
 */
export function rankPersonalizedFeed(
  candidates: readonly FeedCandidate[],
  viewer: FeedViewerContext,
  limit = 20,
): RankedFeedItem[] {
  const scored: RankedFeedItem[] = []
  for (const candidate of candidates) {
    if (viewer.seenSlugs.has(candidate.slug) || viewer.completedSlugs.has(candidate.slug)) {
      continue
    }
    const isCrossBorder = candidate.originLocale.toLowerCase() !== viewer.locale.toLowerCase()
    const score = scoreFeedCandidate(candidate, viewer)
    scored.push({ candidate, score, isCrossBorder })
  }

  scored.sort((a, b) => b.score - a.score || a.candidate.slug.localeCompare(b.candidate.slug))

  const pool = [...scored]
  const output: RankedFeedItem[] = []
  let crossBorderCount = 0
  const maxCrossBorder = Math.max(2, Math.floor(limit * 0.25))

  while (output.length < limit && pool.length > 0) {
    const prev = output.at(-1)?.candidate
    let pickIdx = pool.findIndex((item) => {
      if (item.isCrossBorder && crossBorderCount >= maxCrossBorder) return false
      if (prev?.genre && item.candidate.genre && prev.genre === item.candidate.genre) return false
      if (
        prev?.creatorId &&
        item.candidate.creatorId &&
        prev.creatorId === item.candidate.creatorId
      ) {
        return false
      }
      return true
    })
    if (pickIdx === -1) pickIdx = 0
    const [picked] = pool.splice(pickIdx, 1)
    if (!picked) break
    if (picked.isCrossBorder) crossBorderCount += 1
    output.push(picked)
  }

  return output
}
