import { expect, test } from '@playwright/test'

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
  await expect(page.getByRole('link', { name: 'ดูตอนทั้งหมดก่อน' })).toHaveAttribute(
    'href',
    '/episodes',
  )
  await page.getByRole('link', { name: 'เปิดห้องเป็นโฮสต์' }).click()
  await expect(page).toHaveURL(/\/login\?next=%2Fepisodes$/)
  await expect(page.getByRole('heading', { name: 'เปิดโชว์คืนนี้' })).toBeVisible()
})
