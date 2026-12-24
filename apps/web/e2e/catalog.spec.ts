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

  const season = CATALOG_SEASON_METADATA.find((s) => s.id === first?.seasonId)
  await page
    .getByRole('navigation', { name: 'หมวดเรื่อง' })
    .getByRole('link', { name: season?.titleTh })
    .click()
  await expect(page).toHaveURL(/genre=/)
  const grid = page.getByRole('region', { name: season?.titleTh })
  await expect(grid.getByRole('link')).toHaveCount(
    items.filter((item) => item.seasonId === first?.seasonId).length,
  )

  await page.getByRole('searchbox').fill('zzzz-no-match')
  await expect(page.getByText('ไม่เจอเรื่องที่ตรงกับคำค้น')).toBeVisible()
  await page.getByRole('searchbox').fill(first?.titleTh ?? '')
  await page.getByRole('main').getByRole('link', { name: first?.titleTh }).click()

  await expect(page).toHaveURL(new RegExp(`/stories/${first?.id}`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(first?.titleTh ?? '')
  await expect(page.getByText('??? ฉากจบลับ')).toBeVisible()
})

test('more stories come while scrolling, and going back finds the same place', async ({ page }) => {
  await serveCatalog(page)
  await page.goto('/episodes?lang=th')
  const all = page.getByRole('region', { name: 'ทุกเรื่อง' })
  const cards = all.getByRole('link')
  const toEnd = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(async () => {
    await toEnd()
    expect(await cards.count()).toBeGreaterThanOrEqual(72)
  }).toPass()
  // From here on somebody has to ask, so the end of the page can be reached.
  await toEnd()
  await expect(cards).toHaveCount(72)
  await all.getByRole('button', { name: 'ดูอีก 28 เรื่อง' }).click()
  await expect(async () => {
    await toEnd()
    expect(await cards.count()).toBe(items.length)
  }).toPass()
  const names = await cards.evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  expect(new Set(names).size).toBe(items.length)

  await cards.nth(60).click()
  await expect(page).toHaveURL(/\/stories\//)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goBack()
  await expect(cards.nth(60)).toBeInViewport()
})

test('the catalogue can be asked for again when it does not come', async ({ page }) => {
  await serveCatalog(page)
  let isDown = true
  await page.route('**/api/catalog', (route) =>
    isDown ? route.fulfill({ status: 503, json: {} }) : route.fallback(),
  )
  await page.goto('/episodes?lang=th')
  const again = page.getByRole('alert').getByRole('button')
  await expect(again).toBeVisible()
  isDown = false
  await again.click()
  await expect(page.getByRole('region', { name: 'สำหรับคุณ' })).toBeVisible()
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
