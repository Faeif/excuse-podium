import { createHash } from 'node:crypto'
import {
  CaseList,
  CatalogListResponse,
  CatalogSeasonId,
  Locale,
  PublicCatalogEpisode,
  Slug,
} from '@ep/contracts'
import {
  CATALOG_SEASON_METADATA,
  casePosters,
  getCatalogEpisodeById,
  getUnchainedPublicEpisode,
  listCatalogSummaries,
  listUnchainedCatalogSummaries,
  toPublicCatalogEpisode,
  UNCHAINED_SEASON_META,
} from '@ep/scenarios'
import type { Hono } from 'hono'
import type { Pool } from 'pg'
import { z } from 'zod'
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
        `SELECT slug, COALESCE(SUM(GREATEST(turns, 1)), 0)::int AS turns
         FROM story_plays
         WHERE slug = ANY($1::text[])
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
    ...listCatalogSummaries({}).map((item) => item.id),
    ...listUnchainedCatalogSummaries({}).map((item) => item.id),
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
