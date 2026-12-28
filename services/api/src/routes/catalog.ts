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
  listCatalogSummaries,
  toPublicCatalogEpisode,
} from '@ep/scenarios'
import type { Hono } from 'hono'
import { etag } from 'hono/etag'
import type { Pool } from 'pg'
import { z } from 'zod'
import { AppError } from '../lib/errors.ts'

const ENGAGEMENT_CACHE_TTL_MS = 60_000
const ENGAGEMENT_QUERY_TIMEOUT_MS = 500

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
  const allCatalogSlugs = listCatalogSummaries({}).map((item) => item.id)
  let cachedTurns = new Map<string, number>()
  let cacheExpiresAt = 0
  let inFlight: Promise<Map<string, number>> | null = null

  async function readCatalogTurns(): Promise<Map<string, number>> {
    if (!deps.pool) return cachedTurns
    const now = Date.now()
    if (now < cacheExpiresAt) return cachedTurns
    if (!inFlight) {
      inFlight = queryTurnCounts(deps.pool, allCatalogSlugs)
        .then((fresh) => {
          cachedTurns = fresh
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

  // Kept for a minute, then only asked whether it changed: the whole list is 180 kB.
  app.get('/api/catalog', etag(), async (c) => {
    c.header('Cache-Control', 'public, max-age=60')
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
    const baseItems = listCatalogSummaries({
      seasonId: parsed.data.season,
      q: parsed.data.q,
      difficulty: parsed.data.difficulty,
      mode: parsed.data.mode,
      flagshipOnly: parsed.data.flagship,
    })
    const turnsBySlug = await readCatalogTurns()
    const items = baseItems.map((item) => ({
      ...item,
      turns: turnsBySlug.get(item.id) ?? 0,
    }))
    return c.json(
      CatalogListResponse.parse({
        total: items.length,
        seasons: [...CATALOG_SEASON_METADATA],
        items,
      }),
    )
  })

  app.get('/api/cases', (c) =>
    c.json(CaseList.parse({ cases: casePosters(Locale.catch('th').parse(c.req.query('locale'))) })),
  )

  app.get('/api/catalog/:id', (c) => {
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(404, 'NOT_FOUND')
    const episode = getCatalogEpisodeById(idParsed.data)
    if (!episode) throw new AppError(404, 'NOT_FOUND')
    return c.json(PublicCatalogEpisode.parse(toPublicCatalogEpisode(episode)))
  })
}
