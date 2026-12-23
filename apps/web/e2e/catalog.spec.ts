import { expect, type Page, test } from '@playwright/test'
import {
  CATALOG_SEASON_METADATA,
  getCatalogEpisodeById,
  listCatalogSummaries,
  toPublicCatalogEpisode,
} from '../../../packages/scenarios/src/catalog.ts'

const items = listCatalogSummaries({})
const first = items[0]

async function serveCatalog(page: Page) {
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: {
        auth: { emailPassword: true, google: false },
        flags: { playModes: ['party', 'solo'], liveMode: 'off', createMode: 'off' },
      },
    }),
  )
  await page.route('**/api/catalog', (route) =>
    route.fulfill({
      json: { total: items.length, seasons: [...CATALOG_SEASON_METADATA], items },
    }),
  )
  await page.route('**/api/catalog/*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').pop() ?? ''
    const episode = getCatalogEpisodeById(id)
    return episode
      ? route.fulfill({ json: toPublicCatalogEpisode(episode) })
      : route.fulfill({ status: 404, json: { error: 'NOT_FOUND' } })
  })
}

test('catalog lists stories, filters by season and search, and opens a story', async ({ page }) => {
  test.skip(!first, 'catalog has no episodes')
  await serveCatalog(page)
  await page.goto('/episodes?lang=th')

  const grid = page.getByRole('region', { name: /คืนนี้เล่นเรื่องไหนดี/ })
  await expect(grid.getByRole('link')).toHaveCount(12)
  const showMore = grid.getByRole('button', { name: /^ดูอีก/ })
  await expect(showMore).toHaveText(`ดูอีก ${items.length - 12} เรื่อง`)
  while (await showMore.isVisible()) await showMore.click()
  await expect(grid.getByRole('link')).toHaveCount(items.length)

  const season = CATALOG_SEASON_METADATA.find((s) => s.id === first?.seasonId)
  await grid.getByRole('button', { name: season?.titleTh }).click()
  await expect(grid.getByRole('link')).toHaveCount(
    Math.min(10, items.filter((item) => item.seasonId === first?.seasonId).length),
  )

  await grid.getByRole('searchbox').fill('zzzz-no-match')
  await expect(grid.getByRole('link')).toHaveCount(0)
  await grid.getByRole('searchbox').fill(first?.titleTh ?? '')
  await grid.getByRole('link', { name: first?.titleTh }).click()

  await expect(page).toHaveURL(new RegExp(`/stories/${first?.id}`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(first?.titleTh ?? '')
  await expect(page.getByText('??? ฉากจบลับ')).toBeVisible()
})

test('unknown story shows not-found instead of crashing', async ({ page }) => {
  await serveCatalog(page)
  await page.goto('/stories/not-a-real-story?lang=th')
  await expect(page.getByText('ไม่พบเรื่องนี้ในคลัง')).toBeVisible()
})

for (const width of [390, 1440]) {
  test(`catalog fits ${width}px without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await serveCatalog(page)
    for (const route of ['/episodes', `/stories/${first?.id ?? 'x'}`]) {
      await page.goto(`${route}?lang=th`)
      await expect(page.getByRole('heading').first()).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, route).toBe(0)
    }
  })
}

test('a page whose code fails to download is fetched again', async ({ page }) => {
  await serveCatalog(page)
  let failures = 0
  await page.route('**/pages/EpisodesPage.tsx*', (route) => {
    failures += 1
    return failures === 1 ? route.abort() : route.continue()
  })
  await page.goto('/episodes?lang=th')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(failures).toBeGreaterThan(1)
})
