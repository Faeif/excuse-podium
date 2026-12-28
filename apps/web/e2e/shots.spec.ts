import { readdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const OFFICIAL_STAGE_COUNT = readdirSync(
  new URL('../../../packages/scenarios/stages', import.meta.url),
  { withFileTypes: true },
).filter((entry) => entry.isDirectory()).length

// Screenshots for PR descriptions: `make shots`, then drag files from apps/web/screenshots/ into the PR.
test.skip(!process.env.SHOTS, 'only with SHOTS=1')

test('capture every stage', async ({ page }, info) => {
  await page.goto('/preview')
  for (let i = 0; i < OFFICIAL_STAGE_COUNT; i++) {
    const images = page.locator('figure img')
    await expect(images).toHaveCount(3)
    for (const img of await images.all()) {
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
        .toBe(true)
    }
    await page.screenshot({ path: `screenshots/${info.project.name}-stage-${i + 1}.png` })
    await page.keyboard.press('ArrowRight')
  }
})
