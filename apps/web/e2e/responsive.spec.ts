import { expect, test } from '@playwright/test'

test('stage fits the viewport with no scrolling and every control on screen', async ({ page }) => {
  await page.goto('/preview')
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - window.innerWidth,
    y: document.documentElement.scrollHeight - window.innerHeight,
  }))
  expect(overflow).toEqual({ x: 0, y: 0 })
  for (const name of ['ฉากถัดไป', 'ฉากก่อนหน้า', 'ปิดเสียง']) {
    const btn = page.getByRole('button', { name })
    await expect(btn).toBeInViewport()
    const box = await btn.boundingBox()
    expect(box).not.toBeNull()
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
  }
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()
})

test('controls work by touch-sized tap', async ({ page }) => {
  await page.goto('/preview')
  const title = page.getByRole('heading', { level: 1 })
  const before = await title.textContent()
  await page.getByRole('button', { name: 'ฉากถัดไป' }).click()
  await expect(title).not.toHaveText(before ?? '')
})
