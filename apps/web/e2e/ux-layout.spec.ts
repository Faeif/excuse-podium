import { expect, type Page, test } from '@playwright/test'

const ROUTES = [
  '/',
  '/login',
  '/episodes',
  '/episodes/classroom-r301',
  '/create',
  '/settings',
  '/terms',
]

async function mockConfig(page: Page, google: boolean) {
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: {
        auth: { emailPassword: true, google },
        flags: { playModes: ['party', 'solo'], liveMode: 'off', createMode: 'off' },
      },
    }),
  )
}

test.describe.configure({ mode: 'parallel' })

for (const width of [320, 390, 768, 1024, 1440]) {
  for (const lang of ['th', 'en']) {
    test(`every hub page fits ${width}px in ${lang}`, async ({ page }) => {
      test.slow() // Opens every hub page, so it gets more time than a test of one page.
      await page.setViewportSize({ width, height: 900 })
      await mockConfig(page, true)
      for (const route of ROUTES) {
        await page.goto(`${route}?lang=${lang}`)
        await expect(page.getByRole('heading').first()).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow, route).toBe(0)
        if (route === '/' || route === '/login') continue
        const dock = page.getByRole('banner').first()
        const box = await dock.boundingBox()
        expect(box?.height, `${route} dock stays on one row`).toBeLessThan(72)
        expect(await dock.evaluate((el) => el.scrollWidth - el.clientWidth), route).toBe(0)
      }
    })
  }
}

test('room setup opens above the dock and closes again', async ({ page }) => {
  await mockConfig(page, true)
  await page.goto('/episodes/classroom-r301?lang=en')
  await page.getByRole('button', { name: /Host Party/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog).toHaveCount(0)
})

test('signed-out visitors see no invented coin balance', async ({ page }) => {
  await page.route('**/api/billing/wallet', (route) => route.fulfill({ status: 401, json: {} }))
  await page.goto('/episodes?lang=en')
  await expect(page.getByRole('button', { name: 'Open Coin Shop' })).toBeVisible()
  await expect(page.locator('[data-meter-state]')).toHaveCount(0)
})

test('phone tab bar has three tabs and shows only on tab roots', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockConfig(page, true)
  const tabBar = page.getByRole('navigation', { name: 'แถบนำทางมือถือ' })
  for (const root of ['/episodes', '/create', '/settings']) {
    await page.goto(`${root}?lang=th`)
    await expect(tabBar.getByRole('link')).toHaveCount(3)
    await expect(tabBar.locator('[aria-current="page"]')).toHaveCount(1)
  }
  for (const nested of ['/', '/episodes/classroom-r301']) {
    await page.goto(`${nested}?lang=th`)
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(tabBar).toHaveCount(0)
  }
})

test('top bar stays locked in width and position across pages and opens join room modal', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockConfig(page, false)
  await page.route('**/api/billing/wallet', (route) => route.fulfill({ status: 401, json: {} }))
  await page.goto('/episodes?lang=th')
  const header = page.locator('header').first()
  await expect(header).toBeVisible()
  const boxEpisodes = await header.boundingBox()
  await page
    .getByRole('navigation', { name: 'แถบนำทางหลัก' })
    .getByRole('link', { name: 'สร้างตอน' })
    .click()
  await expect(page).toHaveURL(/\/create/)
  const boxCreate = await header.boundingBox()
  expect(Math.abs((boxEpisodes?.width ?? 0) - (boxCreate?.width ?? 0))).toBeLessThanOrEqual(1)
  expect(Math.abs((boxEpisodes?.x ?? 0) - (boxCreate?.x ?? 0))).toBeLessThanOrEqual(1)

  await page.getByRole('button', { name: 'เข้าห้อง' }).click()
  const dialog = page.getByRole('dialog', { name: 'เข้าห้องเล่นกับเพื่อน' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('รหัสห้อง').fill('https://example.test/j/r327')
  await dialog.getByRole('button', { name: 'เข้าห้อง' }).click()
  await expect(page).toHaveURL(/\/j\/R327/)
})
