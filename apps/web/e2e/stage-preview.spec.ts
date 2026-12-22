import { expect, test } from '@playwright/test'

test('cycles every stage by button and keyboard, wrapping around', async ({ page }) => {
  await page.goto('/preview')
  const title = page.getByRole('heading', { level: 1 })
  const first = await title.textContent()
  const seen = new Set([first])
  let previous = first
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'ฉากถัดไป' }).click()
    await expect(title).not.toHaveText(previous ?? '')
    previous = await title.textContent()
    seen.add(previous)
  }
  expect(seen.size).toBe(5)
  await page.keyboard.press('ArrowRight')
  await expect(title).toHaveText(first ?? '')
  await page.keyboard.press('ArrowLeft')
  await expect(title).not.toHaveText(first ?? '')
})

test('every stage shows three cast images that load', async ({ page }) => {
  await page.goto('/preview')
  for (let i = 0; i < 5; i++) {
    const images = page.locator('figure img')
    await expect(images).toHaveCount(3)
    for (const img of await images.all())
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
        .toBe(true)
    await page.keyboard.press('ArrowRight')
  }
})

test('mute toggle persists across reloads', async ({ page }) => {
  await page.goto('/preview')
  await page.getByRole('button', { name: 'ปิดเสียง' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'เปิดเสียง' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})
