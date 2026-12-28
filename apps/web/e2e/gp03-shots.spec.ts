import { readdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import episode from '../../../packages/scenarios/stages/rooftop-mookata/th.json' with {
  type: 'json',
}

const OFFICIAL_STAGE_COUNT = readdirSync(
  new URL('../../../packages/scenarios/stages', import.meta.url),
  { withFileTypes: true },
).filter((entry) => entry.isDirectory()).length

test.skip(!process.env.SHOTS, 'capture with make shots')
test('GP-03 entry screens', async ({ page }, info) => {
  async function capture(view: string) {
    await page
      .locator('main img')
      .evaluateAll((imgs) => Promise.all(imgs.map((img) => (img as HTMLImageElement).decode())))
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `screenshots/${info.project.name}-gp03-${view}.png` })
  }
  await page.goto('/')
  await expect(page.locator('input[type=email]')).toBeVisible()
  await capture('home')
  await page.goto('/episodes')
  const cards = page.locator('a[href^="/episodes/"]:not([href="/episodes/mine"])')
  await expect(cards).toHaveCount(OFFICIAL_STAGE_COUNT)
  await capture('catalog')
  await cards.filter({ hasText: episode.title }).click()
  await expect(page.getByRole('heading', { name: episode.title })).toBeVisible()
  await capture('detail')
  await page
    .getByRole('button', { name: /เปิดห้อง|จัดปาร์ตี้|โฮสต์/ })
    .last()
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await capture('setup')
})
