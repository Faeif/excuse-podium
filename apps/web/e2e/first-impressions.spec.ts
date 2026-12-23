import { expect, test } from '@playwright/test'

test('an unknown address says so and offers a way home', async ({ page }) => {
  await page.goto('/no-such-page?lang=th')
  await expect(page.getByRole('heading', { name: 'สายสืบสมจี๊ดหาหน้านี้ไม่เจอ' })).toBeVisible()
  const excuse = page.locator('[aria-live="polite"]').first()
  const before = await excuse.innerText()
  await page.getByRole('button', { name: 'ขอข้ออ้างใหม่' }).click()
  await expect(excuse).not.toHaveText(before)
  if (process.env.SHOT_DIR) await page.waitForTimeout(600)
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/lost.png` })
  await page.getByRole('link', { name: 'กลับหน้าแรก' }).click()
  await expect(page.getByLabel('รหัสห้อง')).toBeVisible()
})

test('a small phone can type a room code and join without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/?lang=th')
  if (process.env.SHOT_DIR) await page.waitForTimeout(1200)
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/home360.png` })
  await expect(page.locator('form').first().getByRole('button')).toBeInViewport({ ratio: 1 })
})
