import { readdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const OFFICIAL_STAGE_COUNT = readdirSync(
  new URL('../../../packages/scenarios/stages', import.meta.url),
  { withFileTypes: true },
).filter((entry) => entry.isDirectory()).length

test('cycles every stage by button and keyboard, wrapping around', async ({ page }) => {
  await page.goto('/preview')
  const title = page.getByRole('heading', { level: 1 })
  const first = await title.textContent()
  const seen = new Set([first])
  let previous = first
  for (let i = 0; i < OFFICIAL_STAGE_COUNT - 1; i++) {
    await page.getByRole('button', { name: 'ฉากถัดไป' }).click()
    await expect(title).not.toHaveText(previous ?? '')
    previous = await title.textContent()
    seen.add(previous)
  }
  expect(seen.size).toBe(OFFICIAL_STAGE_COUNT)
  await page.keyboard.press('ArrowRight')
  await expect(title).toHaveText(first ?? '')
  await page.keyboard.press('ArrowLeft')
  await expect(title).not.toHaveText(first ?? '')
})

test('every stage shows three cast images that load', async ({ page }) => {
  await page.goto('/preview')
  const title = page.getByRole('heading', { level: 1 })
  for (let i = 0; i < OFFICIAL_STAGE_COUNT; i++) {
    const current = (await title.textContent()) ?? ''
    const images = page.locator('figure img')
    await expect
      .poll(() =>
        images.evaluateAll(
          (els) =>
            els.length === 3 &&
            els.every((el) => {
              const img = el as HTMLImageElement
              return img.complete && img.naturalWidth > 0
            }),
        ),
      )
      .toBe(true)
    if (i < OFFICIAL_STAGE_COUNT - 1) {
      await page.keyboard.press('ArrowRight')
      await expect(title).not.toHaveText(current)
    }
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
