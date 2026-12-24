import { expect, type Page, test } from '@playwright/test'
import {
  CATALOG_SEASON_METADATA,
  getCatalogEpisodeById,
  listCatalogSummaries,
  toPublicCatalogEpisode,
} from '../../../packages/scenarios/src/catalog.ts'

const items = listCatalogSummaries({})
const story = items[0]?.id ?? ''
const user = { id: 'u1', name: 'Mild', email: 'mild@example.test', emailVerified: true }

/** Everything answers, but only once `open` is called. */
async function slowSite(page: Page) {
  let open = () => {}
  const isOpen = new Promise<void>((done) => {
    open = done
  })
  const answers: [string, unknown][] = [
    ['**/api/catalog', { total: items.length, seasons: [...CATALOG_SEASON_METADATA], items }],
    ['**/api/listed-stories**', { stories: [], next: null }],
    ['**/api/my-stories', []],
    ['**/api/library', { pictures: [], clips: [], used: 0, limit: 20, styles: 0 }],
  ]
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({
      json: { user, session: { id: 's1', userId: 'u1', expiresAt: '2099-01-01T00:00:00Z' } },
    }),
  )
  for (const [url, json] of answers)
    await page.route(url, async (route) => {
      await isOpen
      await route.fulfill({ json })
    })
  await page.route('**/api/catalog/*', async (route) => {
    await isOpen
    const episode = getCatalogEpisodeById(story)
    await route.fulfill(episode ? { json: toPublicCatalogEpisode(episode) } : { status: 404 })
  })
  return () => open()
}

const heightOf = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight)
const shot = (page: Page, name: string) =>
  process.env.SHOT_DIR &&
  page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${test.info().project.name}.png` })

for (const [name, path] of [
  ['episodes', '/episodes'],
  ['story', `/stories/${story}`],
  ['mine', '/episodes/mine'],
  ['community', '/community'],
  ['library', '/library'],
] as const) {
  test(`${name} shows the shape of what is coming while it waits`, async ({ page }) => {
    const open = await slowSite(page)
    await page.goto(`${path}?lang=th`)
    const bones = page.locator('[data-bones]').first()
    await expect(bones).toBeVisible()
    await expect(bones).toHaveAttribute('role', 'status')
    await expect(bones).toContainText('กำลัง')
    await page.waitForTimeout(700)
    await shot(page, `wait-${name}`)
    open()
    await expect(page.locator('[data-bones]')).toHaveCount(0)
  })
}

test('a story page keeps its height when the story comes in', async ({ page }) => {
  const open = await slowSite(page)
  await page.goto(`/stories/${story}?lang=th`)
  await expect(page.locator('[data-bones]')).toBeVisible()
  const before = await heightOf(page)
  open()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(before).toBeGreaterThan((await heightOf(page)) * 0.45)
})
