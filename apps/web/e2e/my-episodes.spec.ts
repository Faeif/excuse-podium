import { expect, test } from '@playwright/test'

const saved = (id: string) => ({
  id,
  episode: {
    shareSlug: id,
    status: 'published',
    backdrop: 'backdrop.game-show-stage',
    cast: [{ id: 'lead', role: 'lead', asset: 'avatar.x1-cat' }],
  },
})
const SESSION = {
  user: { id: 'u1', name: 'Mint', email: 'mint@example.com' },
  session: { id: 's', userId: 'u1' },
}
const FIRST = '11111111-1111-4111-8111-111111111111'
const SECOND = '22222222-2222-4222-8222-222222222222'

test('a signed-out visitor is sent to sign in and back', async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }))
  await page.goto('/episodes/mine')
  await page.getByRole('main').getByRole('link', { name: 'เข้าสู่ระบบ' }).click()
  await expect(page).toHaveURL(/\/login\?.*mine/)
})

test('a list that fails to load can be tried again', async ({ page }) => {
  let healthy = false
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/episodes', (route) =>
    healthy
      ? route.fulfill({ json: { episodes: [saved(FIRST)], history: [] } })
      : route.fulfill({ status: 503, json: { error: 'INTERNAL_ERROR' } }),
  )
  await page.goto('/episodes/mine')
  const retry = page.getByRole('button', { name: 'ลองอีกครั้ง' })
  await expect(retry).toBeVisible()
  healthy = true
  await retry.click()
  await expect(page.getByRole('link', { name: 'เปิดหน้าตอน' })).toBeVisible()
})

test('a creator can delete an episode, and only after confirming', async ({ page }) => {
  let deletes = 0
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/my-stories', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/episodes', (route) =>
    route.fulfill({ json: { episodes: [saved(FIRST)], history: [], endings: [] } }),
  )
  await page.route(`**/api/episodes/${FIRST}`, (route) => {
    deletes += 1
    return route.fulfill({ status: 204 })
  })
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/episodes/mine')
  await expect(page.getByRole('listitem').getByRole('heading')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('button', { name: 'ลบ', exact: true }).click()
  expect(deletes).toBe(0)
  await page.getByRole('main').getByRole('listitem').getByRole('button').last().click()
  await expect(page.getByRole('button', { name: 'ลบ', exact: true })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(0)
  expect(deletes).toBe(1)
  await expect(page.getByRole('link', { name: 'สร้างตอนแรก' })).toBeVisible()
})

test('a host sees finished games, even without any episode of their own', async ({ page }) => {
  const game = (id: string, stage_id: string) => ({
    id,
    stage_id,
    winner_name: 'Luna',
    winner_score: 742,
    created_at: '2026-01-01T05:00:00.000Z',
  })
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/episodes', (route) =>
    route.fulfill({
      json: { episodes: [], history: [game(FIRST, 'dorm-night'), game(SECOND, 'deleted-episode')] },
    }),
  )
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/episodes/mine')
  const games = page.getByRole('region', { name: 'เกมที่เคยเปิด' }).getByRole('listitem')
  await expect(games).toHaveCount(2)
  await expect(games.first()).toContainText('Luna ชนะ · 742 คะแนน')
  await expect(games.first()).not.toContainText('ตอนที่สร้างเอง')
  await expect(games.last()).toContainText('ตอนที่สร้างเอง')
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/history.png`, fullPage: true })
})
