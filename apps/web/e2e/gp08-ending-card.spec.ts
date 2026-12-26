import { expect, test } from '@playwright/test'

test.describe('GP-08 EndingCard 9:16 shareable poster', () => {
  test('opens 9:16 EndingCard from ResultsStage without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/room/R327?fake=1&phase=RESULTS')
    await page.getByRole('button', { name: /การ์ดจบเกม/ }).click()

    const poster = page.getByTestId('ending-card-poster')
    await expect(poster).toBeVisible()
    const box = await poster.boundingBox()
    expect(box).not.toBeNull()
    if (box) {
      const ratio = box.width / box.height
      expect(ratio).toBeGreaterThan(0.5)
      expect(ratio).toBeLessThan(0.62)
    }

    if (process.env.SHOTS === '1') {
      await poster.screenshot({ path: 'screenshots/gp08-ending-card.png' })
    }

    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'ปิด', exact: true }).click()
    await expect(poster).toBeHidden()
  })
})
