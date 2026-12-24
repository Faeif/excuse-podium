import { expect, test } from '@playwright/test'

test('a share link to a removed episode shows the lost page', async ({ page }) => {
  await page.route('**/api/shared-episodes/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'NOT_FOUND' } }),
  )
  await page.goto('/shared/gone?lang=th')
  await expect(page.getByRole('heading', { name: 'สายสืบสมจี๊ดหาหน้านี้ไม่เจอ' })).toBeVisible()
})

test('links to the old group creator open the one creator', async ({ page }) => {
  await page.goto('/create/party?lang=th')
  await expect(page).toHaveURL(/\/create$/)
  await expect(page.getByRole('link', { name: /เริ่มจากหน้าเปล่า/ })).toBeVisible()
})
