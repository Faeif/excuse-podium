import { expect, test } from '@playwright/test'
import {
  CATALOG_SEASON_METADATA,
  listCatalogSummaries,
} from '../../../packages/scenarios/src/catalog.ts'

const items = listCatalogSummaries()
const catalog = { total: items.length, seasons: CATALOG_SEASON_METADATA, items }

test('Home keeps an invalid code in the player form and opens Join for a normalized code', async ({
  page,
}) => {
  await page.goto('/?lang=th')
  await expect(page.getByRole('heading', { name: 'สำหรับโฮสต์' })).toBeVisible()

  const code = page.getByRole('textbox', { name: 'รหัสห้อง' })
  await code.fill('0123')
  await code.press('Enter')
  await expect(code).toBeFocused()
  await expect(code).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('alert')).toContainText('กรอกรหัสห้อง 4 ตัว')
  await expect(page).toHaveURL(/\/\?lang=th$/)

  await code.fill('  r327  ')
  await code.press('Enter')
  await expect(page).toHaveURL(/\/j\/R327$/)
})

test('Home sends hosts to sign in and lets anyone look at the episodes first', async ({ page }) => {
  await page.goto('/?lang=en')
  await page.getByRole('button', { name: 'ไทย', exact: true }).click()
  await expect(page.getByRole('link', { name: 'ดูเรื่องทั้งหมด' })).toHaveAttribute('href', '/episodes')
  await page.getByRole('link', { name: 'เปิดห้องเป็นโฮสต์' }).click()
  await expect(page).toHaveURL(/\/login\?next=%2Fepisodes$/)
  await expect(page.getByRole('heading', { name: 'เปิดโชว์คืนนี้' })).toBeVisible()
})

test('the first link leads into a story without signing in', async ({ page }) => {
  await page.route('**/api/catalog', (route) => route.fulfill({ json: catalog }))
  await page.goto('/?lang=th')
  const shelf = page.getByRole('region', { name: 'แนะนำวันนี้' })
  const first = () => shelf.getByRole('heading', { level: 3 }).first().textContent()
  await expect(shelf.getByRole('listitem')).toHaveCount(12)
  const before = await first()
  await page.getByRole('button', { name: 'สุ่มใหม่' }).click()
  await expect.poll(first).not.toBe(before)
  await page.getByRole('link', { name: 'เริ่มแถ' }).click()
  await expect(page).toHaveURL(/\/stories\/[\w-]+\/play$/)
})
