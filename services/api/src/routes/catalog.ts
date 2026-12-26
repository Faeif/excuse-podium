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
import { z } from 'zod'
import { AppError } from '../lib/errors.ts'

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

export function registerCatalogRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
): void {
  // Kept for a minute, then only asked whether it changed: the whole list is 180 kB.
  app.get('/api/catalog', etag(), (c) => {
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
    const items = listCatalogSummaries({
      seasonId: parsed.data.season,
      q: parsed.data.q,
      difficulty: parsed.data.difficulty,
      mode: parsed.data.mode,
      flagshipOnly: parsed.data.flagship,
    })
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
