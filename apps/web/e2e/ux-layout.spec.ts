import { expect, type Page, test } from '@playwright/test'

const ROUTES = ['/', '/episodes', '/episodes/classroom-r301', '/create', '/settings']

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
        if (route === '/') continue
        const dock = page.getByRole('banner').first()
        const box = await dock.boundingBox()
        expect(box?.height, `${route} dock stays on one row`).toBeLessThan(72)
        expect(await dock.evaluate((el) => el.scrollWidth - el.clientWidth), route).toBe(0)
      }
    })
  }
}

test('Google leads host sign-in and the email form opens on demand', async ({ page }) => {
  await mockConfig(page, true)
  await page.goto('/?lang=en')
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
  const email = page.getByLabel('Email', { exact: true })
  await expect(email).toBeHidden()
  await page.getByRole('button', { name: 'Use email and password' }).click()
  await expect(email).toBeVisible()
})

test('solo launch opens room setup with solo already chosen, above the dock', async ({ page }) => {
  await mockConfig(page, true)
  await page.goto('/episodes/classroom-r301?lang=en')
  await page.getByRole('button', { name: 'Play Solo Live' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: /Solo/ })).toHaveAttribute('aria-pressed', 'true')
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
