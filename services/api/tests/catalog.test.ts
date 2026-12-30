import { CatalogListResponse, PublicCatalogEpisode, SharedEpisode } from '@ep/contracts'
import { Hono } from 'hono'
import type { Pool } from 'pg'
import { describe, expect, test, vi } from 'vitest'
import { AppError } from '../src/lib/errors.ts'
import { registerCatalogRoutes } from '../src/routes/catalog.ts'
import { registerEpisodeRoutes } from '../src/routes/episodes.ts'

function makeApp() {
  const app = new Hono<{ Variables: { requestId: string } }>()
  registerCatalogRoutes(app)
  registerEpisodeRoutes(app, { createEnabled: false })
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
    expect(all.seasons).toHaveLength(11)
    expect(all.seasons.some((s) => s.id === 's11-unchained-worlds')).toBe(true)
    expect(all.items.some((i) => i.id === 'uw-01-donut-heist')).toBe(true)

    const season = all.items[0]?.seasonId
    expect(season).toBeDefined()
    const filtered = CatalogListResponse.parse(
      await (await app.request(`/api/catalog?season=${season}`)).json(),
    )
    expect(filtered.items.length).toBeGreaterThan(0)
    expect(filtered.items.every((item) => item.seasonId === season)).toBe(true)
  })

  test('a browser that has the list only asks whether it changed', async () => {
    const first = await app.request('/api/catalog')
    const tag = first.headers.get('etag') ?? ''
    expect(first.headers.get('cache-control')).toContain('max-age')
    // The web server in front compresses, which marks the tag as weak.
    const again = await app.request('/api/catalog', { headers: { 'if-none-match': `W/${tag}` } })
    expect(again.status).toBe(304)
    expect(await again.text()).toBe('')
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

  test('hands a story to the room setup page in the language asked for', async () => {
    const load = async (locale: string) =>
      SharedEpisode.parse(
        await (
          await app.request(`/api/shared-episodes/s01-summoned-rider-hero?locale=${locale}`)
        ).json(),
      )
    expect((await load('en')).text.cast['king-rachan']?.name).toBe('King Rachan XIII')
    expect((await load('xx')).text.locale).toBe('th')
  })

  test('returns 404 for an unknown episode', async () => {
    expect((await app.request('/api/catalog/not-a-real-episode')).status).toBe(404)
  })

  test('attaches real turn counts from story_plays and caches across requests', async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [{ slug: 's10-dentist-floss-lie', turns: 148 }],
    })
    const pooledApp = new Hono<{ Variables: { requestId: string } }>()
    registerCatalogRoutes(pooledApp, { pool: { query } as unknown as Pool })

    const first = CatalogListResponse.parse(await (await pooledApp.request('/api/catalog')).json())
    const second = CatalogListResponse.parse(await (await pooledApp.request('/api/catalog')).json())

    expect(first.items.find((i) => i.id === 's10-dentist-floss-lie')?.turns).toBe(148)
    expect(second.items.find((i) => i.id === 's10-dentist-floss-lie')?.turns).toBe(148)
    expect(query).toHaveBeenCalledTimes(1)
  })
})
