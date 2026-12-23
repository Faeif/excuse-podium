import { expect, test } from '@playwright/test'

test('a wrong room code is caught before the player fills anything in', async ({ page }) => {
  await page.route('**/api/rooms/ZZZZ', (route) =>
    route.fulfill({ status: 404, json: { error: 'ROOM_NOT_FOUND' } }),
  )
  await page.goto('/j/ZZZZ?lang=th')
  await expect(page.getByRole('alert')).toContainText('ไม่พบห้องนี้')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await page.getByRole('link', { name: 'เปลี่ยนรหัสห้อง' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('an open room, or one we cannot check, still shows the form', async ({ page }) => {
  await page.route('**/api/rooms/R327', (route) => route.abort())
  await page.goto('/j/R327?lang=th')
  await expect(page.getByTestId('phone-nickname-input')).toBeVisible()
})
