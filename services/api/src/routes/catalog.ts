import { createHash } from 'node:crypto'
import {
  CaseList,
  CatalogListResponse,
  CatalogSeasonId,
  Locale,
  normalizeContentLocale,
  PublicCatalogEpisode,
  Slug,
} from '@ep/contracts'
import {
  CATALOG_SEASON_METADATA,
  casePosters,
  getCatalogEpisodeById,
  getUnchainedPublicEpisode,
  listCatalogSagaSummaries,
  listCatalogSummaries,
  listUnchainedCatalogSummaries,
  toPublicCatalogEpisode,
  UNCHAINED_SEASON_META,
} from '@ep/scenarios'
import type { Hono } from 'hono'
import type { Pool } from 'pg'
import { z } from 'zod'
import { type ClientIpOptions, extractClientRegion } from '../domain/clientIp.ts'
import { type FeedCandidate, rankPersonalizedFeed } from '../domain/feedRanker.ts'
import { AppError } from '../lib/errors.ts'

const ENGAGEMENT_CACHE_TTL_MS = 60_000
const ENGAGEMENT_QUERY_TIMEOUT_MS = 500
const MAX_SERIALIZED_CATALOG_KEYS = 64

const CatalogQuerySchema = z.object({
  season: CatalogSeasonId.optional(),
  q: z.string().trim().max(80).optional(),
  difficulty: z.coerce.number().int().min(1).max(5).optional(),
  mode: z.enum(['solo', 'party', 'online']).optional(),
  flagship: z
    .enum(['1', 'true'])
    .optional()
    .transform((v) => v === '1' || v === 'true'),
})

export type CatalogRouteDeps = {
  pool?: Pool | undefined
  ipOptions?: ClientIpOptions | undefined
}

async function queryTurnCounts(pool: Pool, slugs: readonly string[]): Promise<Map<string, number>> {
  if (slugs.length === 0) return new Map()
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('catalog engagement timeout')),
      ENGAGEMENT_QUERY_TIMEOUT_MS,
    )
  })
  try {
    const res = await Promise.race([
      pool.query<{ slug: string; turns: number }>(
        `SELECT slug, SUM(turns)::int AS turns FROM (
           SELECT slug, COALESCE(SUM(GREATEST(turns, 1)), 0)::int AS turns
           FROM story_plays
           WHERE slug = ANY($1::text[])
           GROUP BY slug
           UNION ALL
           SELECT story_id AS slug, COALESCE(SUM(GREATEST(frame_count, 1)), 0)::int AS turns
           FROM story_saga_sessions
           WHERE story_id = ANY($1::text[])
           GROUP BY story_id
         ) combined
         GROUP BY slug`,
        [slugs],
      ),
      timeout,
    ])
    const out = new Map<string, number>()
    for (const row of res.rows) {
      out.set(row.slug, Math.max(0, Number(row.turns ?? 0)))
    }
    return out
  } finally {
    clearTimeout(timer)
  }
}

export function registerCatalogRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: CatalogRouteDeps = {},
): void {
  const allCatalogSlugs = [
    ...new Set([
      ...listCatalogSummaries({}).map((item) => item.id),
      ...listUnchainedCatalogSummaries({}).map((item) => item.id),
      ...listCatalogSagaSummaries().map((item) => item.id),
    ]),
  ]
  let cachedTurns = new Map<string, number>()
  let cacheExpiresAt = 0
  let cacheVersion = 0
  let inFlight: Promise<Map<string, number>> | null = null
  const serializedCache = new Map<string, { version: number; json: string; etag: string }>()

  async function readCatalogTurns(): Promise<Map<string, number>> {
    if (!deps.pool) return cachedTurns
    const now = Date.now()
    if (now < cacheExpiresAt) return cachedTurns
    if (!inFlight) {
      inFlight = queryTurnCounts(deps.pool, allCatalogSlugs)
        .then((fresh) => {
          cachedTurns = fresh
          cacheVersion += 1
          serializedCache.clear()
          cacheExpiresAt = Date.now() + ENGAGEMENT_CACHE_TTL_MS
          return fresh
        })
        .catch(() => {
          // Back off briefly on transient DB errors while serving last-known counts.
          cacheExpiresAt = Date.now() + 10_000
          return cachedTurns
        })
        .finally(() => {
          inFlight = null
        })
    }
    return inFlight
  }

  // O(1) pre-serialized JSON + ETag cache: validates 180 KB payload with Zod once per 60s TTL
  // instead of blocking the 1-vCPU Node event loop on every concurrent request.
  app.get('/api/catalog', async (c) => {
    const parsed = CatalogQuerySchema.safeParse({
      season: c.req.query('season') || undefined,
      q: c.req.query('q') || undefined,
      difficulty: c.req.query('difficulty') || undefined,
      mode: c.req.query('mode') || undefined,
      flagship: c.req.query('flagship') || undefined,
    })
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const turnsBySlug = await readCatalogTurns()
    const cacheKey = JSON.stringify([
      parsed.data.season ?? '',
      parsed.data.q ?? '',
      parsed.data.difficulty ?? '',
      parsed.data.mode ?? '',
      parsed.data.flagship ? '1' : '0',
    ])
    let entry = serializedCache.get(cacheKey)
    if (!entry || entry.version !== cacheVersion) {
      const baseItems = [
        ...listCatalogSummaries({
          seasonId: parsed.data.season,
          q: parsed.data.q,
          difficulty: parsed.data.difficulty,
          mode: parsed.data.mode,
          flagshipOnly: parsed.data.flagship,
        }),
        ...listUnchainedCatalogSummaries({
          seasonId: parsed.data.season,
          q: parsed.data.q,
          difficulty: parsed.data.difficulty,
          mode: parsed.data.mode,
          flagshipOnly: parsed.data.flagship,
        }),
      ]
      const items = baseItems.map((item) => ({
        ...item,
        turns: turnsBySlug.get(item.id) ?? 0,
      }))
      const validated = CatalogListResponse.parse({
        total: items.length,
        seasons: [UNCHAINED_SEASON_META, ...CATALOG_SEASON_METADATA],
        items,
      })
      const json = JSON.stringify(validated)
      const tag = `"${createHash('sha256').update(json).digest('base64url').slice(0, 16)}"`
      entry = { version: cacheVersion, json, etag: tag }
      if (serializedCache.size >= MAX_SERIALIZED_CATALOG_KEYS) {
        const oldest = serializedCache.keys().next().value
        if (oldest !== undefined) serializedCache.delete(oldest)
      }
      serializedCache.set(cacheKey, entry)
    }
    c.header('Cache-Control', 'public, max-age=60')
    c.header('ETag', entry.etag)
    const ifNoneMatch = c.req.header('if-none-match')
    if (ifNoneMatch) {
      const stripWeak = (t: string) => t.trim().replace(/^W\//i, '')
      const target = stripWeak(entry.etag)
      const matched = ifNoneMatch
        .split(',')
        .some((candidate) => candidate.trim() === '*' || stripWeak(candidate) === target)
      if (matched) return c.body(null, 304)
    }
    return c.body(entry.json, 200, { 'Content-Type': 'application/json; charset=UTF-8' })
  })

  // Regionalized 75% Local / 25% Cross-Border Viral Explore Feed powered by feedRanker.ts
  app.get('/api/catalog/ranked', async (c) => {
    const rawLocale = c.req.query('locale') ?? c.req.header('accept-language')?.split(',')[0]
    const viewerLocale = normalizeContentLocale(rawLocale) ?? 'th'
    const country = deps.ipOptions
      ? extractClientRegion(c.req.raw, deps.ipOptions)
      : c.req.header('cf-ipcountry')?.toUpperCase() || null
    const rawLimit = Number(c.req.query('limit') ?? '24')
    const limit = Number.isFinite(rawLimit) ? Math.min(60, Math.max(4, Math.floor(rawLimit))) : 24
    const seenRaw = c.req.query('seen') ?? ''
    const seenSlugs = new Set(
      seenRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 120),
    )

    const turnsBySlug = await readCatalogTurns()
    const allItems = [
      ...listCatalogSagaSummaries(),
      ...listUnchainedCatalogSummaries(),
      ...listCatalogSummaries(),
    ]
    const seenIds = new Set<string>()
    const deduped = allItems.filter((item) => {
      if (seenIds.has(item.id)) return false
      seenIds.add(item.id)
      return true
    })

    const candidates: FeedCandidate[] = deduped.map((item) => {
      const turns = turnsBySlug.get(item.id) ?? 0
      const isFlagship = item.id.startsWith('saga-')
      const hasEn = Boolean(item.titleEn?.trim())
      const hasViewerTranslation =
        viewerLocale === 'th' || (viewerLocale === 'en' && hasEn) || isFlagship
      const genre =
        item.romanceSubGenre ?? item.tags?.[0] ?? (item.seasonId ? String(item.seasonId) : null)
      return {
        slug: item.id,
        originLocale: 'th',
        originCountry: 'TH',
        culturalScope: isFlagship ? 'universal' : 'regional',
        genre,
        creatorId: item.seasonId ?? null,
        hasViewerTranslation,
        plays: Math.max(isFlagship ? 30 : 5, Math.ceil(turns / 4)),
        turns: Math.max(isFlagship ? 240 : 12, turns),
        completions: isFlagship ? 14 : Math.max(1, Math.floor(turns / 20)),
        hearts: isFlagship ? 40 : 4,
        shares: isFlagship ? 12 : 1,
        bounces: 1,
        publishedAtMs: Date.now() - (item.episodeNumber ?? 1) * 3_600_000,
      }
    })

    const ranked = rankPersonalizedFeed(
      candidates,
      {
        locale: viewerLocale,
        country,
        genreWeights: {},
        followedCreatorIds: new Set(),
        seenSlugs,
        completedSlugs: new Set(),
      },
      limit,
    )

    const byId = new Map(deduped.map((item) => [item.id, item]))
    c.header('Cache-Control', 'private, max-age=30')
    return c.json({
      viewerLocale,
      country,
      localCount: ranked.filter((r) => !r.isCrossBorder).length,
      globalCount: ranked.filter((r) => r.isCrossBorder).length,
      items: ranked
        .map((r) => {
          const item = byId.get(r.candidate.slug)
          if (!item) return null
          return {
            ...item,
            turns: turnsBySlug.get(item.id) ?? 0,
            score: r.score,
            isCrossBorder: r.isCrossBorder,
          }
        })
        .filter(Boolean),
    })
  })

  app.get('/api/cases', (c) =>
    c.json(CaseList.parse({ cases: casePosters(Locale.catch('th').parse(c.req.query('locale'))) })),
  )

  app.get('/api/catalog/:id', (c) => {
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(404, 'NOT_FOUND')
    const episode = getCatalogEpisodeById(idParsed.data)
    if (episode) return c.json(PublicCatalogEpisode.parse(toPublicCatalogEpisode(episode)))
    const unchained = getUnchainedPublicEpisode(idParsed.data)
    if (!unchained) throw new AppError(404, 'NOT_FOUND')
    return c.json(unchained)
  })
}
