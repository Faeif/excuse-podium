import { expect, test } from '@playwright/test'

test('the cast have every expression ready before anyone is judged', async ({ page }) => {
  const loaded = new Set<string>()
  page.on('requestfinished', (request) => {
    const pose = /cast\/dorm-night\.(.+)@\d+\.webp/.exec(request.url())?.[1]
    if (pose) loaded.add(pose)
  })
  await page.goto('/room/R327?fake=1&phase=LOBBY&stage=dorm-night')
  await expect.poll(() => loaded.size, { timeout: 15_000 }).toBe(12)
})

for (const stage of ['dorm-night', 'fantasy-throne', 'office-meeting', 'rooftop-mookata']) {
  test(`${stage} reacts to the verdict with its own expressions`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/room/R327?fake=1&phase=SHOWTIME&stage=${stage}`)
    const reacting = page.locator('[data-pose="roast-laugh"] img').first()
    await expect(reacting).toHaveAttribute('src', new RegExp(`${stage}\\..+\\.roast-laugh@`), {
      timeout: 15_000,
    })
    if (process.env.SHOT_DIR) {
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `${process.env.SHOT_DIR}/react-${stage}.png` })
    }
  })
}
