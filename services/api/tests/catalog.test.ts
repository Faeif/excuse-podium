import { CatalogListResponse, PublicCatalogEpisode } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import { AppError } from '../src/lib/errors.ts'
import { registerCatalogRoutes } from '../src/routes/catalog.ts'

function makeApp() {
  const app = new Hono<{ Variables: { requestId: string } }>()
  registerCatalogRoutes(app)
  app.onError((error, c) =>
    error instanceof AppError
      ? c.json({ error: error.code }, error.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  return app
}

describe('catalog routes', () => {
  const app = makeApp()

  test('lists summaries with season metadata and filters by season', async () => {
    const all = CatalogListResponse.parse(await (await app.request('/api/catalog')).json())
    expect(all.total).toBe(all.items.length)
    expect(all.seasons).toHaveLength(10)

    const season = all.items[0]?.seasonId
    expect(season).toBeDefined()
    const filtered = CatalogListResponse.parse(
      await (await app.request(`/api/catalog?season=${season}`)).json(),
    )
    expect(filtered.items.length).toBeGreaterThan(0)
    expect(filtered.items.every((item) => item.seasonId === season)).toBe(true)
  })

  test('rejects an unknown season', async () => {
    const response = await app.request('/api/catalog?season=s99-nope')
    expect(response.status).toBe(400)
  })

  test('serves one episode without server-only director notes', async () => {
    const list = CatalogListResponse.parse(await (await app.request('/api/catalog')).json())
    const id = list.items[0]?.id
    const response = await app.request(`/api/catalog/${id}`)
    expect(response.status).toBe(200)
    const body = (await response.json()) as Record<string, unknown>
    expect('directorSecretNotes' in body).toBe(false)
    expect(PublicCatalogEpisode.safeParse(body).success).toBe(true)
  })

  test('returns 404 for an unknown episode', async () => {
    expect((await app.request('/api/catalog/not-a-real-episode')).status).toBe(404)
  })
})
