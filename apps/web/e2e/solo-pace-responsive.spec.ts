import { expect, type Page, test } from '@playwright/test'
import { answers, next, SOLO_ID, serveSolo, setPace } from './solo-fixture.ts'

const line = (page: Page) => page.locator('[data-line]')
const unseen = (page: Page) =>
  line(page)
    .locator('.opacity-0')
    .allTextContents()
    .then((parts) => parts.join(''))

async function openStory(page: Page, pace: Parameters<typeof setPace>[1]) {
  await serveSolo(page)
  await setPace(page, pace)
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
  await expect(line(page)).toBeVisible()
}

test('a tap finishes the line and the next tap goes on', async ({ page }) => {
  await openStory(page, { textSpeed: 'slow', autoPlay: false })
  const first = await line(page).textContent()
  expect(await unseen(page)).not.toBe('')
  const { height } = (await line(page).boundingBox()) ?? { height: 0 }

  await next(page).click()
  expect(await unseen(page)).toBe('')
  await expect(line(page)).toHaveText(first ?? '')
  expect((await line(page).boundingBox())?.height).toBe(height)

  await next(page).click()
  await expect(line(page)).not.toHaveText(first ?? '')
})

test('with the sound off the story plays by itself up to the answer', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ep.sfx.muted', '1'))
  await openStory(page, { textSpeed: 'fast', autoPlay: true })
  await expect(answers(page).first()).toBeVisible({ timeout: 25_000 })
})

test('playing by itself can be stopped, skipped and read again', async ({ page }) => {
  await openStory(page, { textSpeed: 'normal', autoPlay: true })
  const first = await line(page).textContent()
  const stop = page.getByRole('button', { name: 'หยุดเล่นเอง' })
  expect((await stop.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await stop.click()
  await expect(page.getByRole('button', { name: 'เล่นเอง', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)

  await page.getByRole('button', { name: 'ข้ามบทพูด' }).click()
  await expect(answers(page).first()).toBeVisible()
  await page.getByRole('button', { name: 'บทก่อนหน้า' }).click()
  const past = page.getByRole('dialog', { name: 'บทก่อนหน้า' })
  await expect(past.getByRole('listitem').first()).toHaveText(first ?? '')
  await expect(past.getByText(first ?? '', { exact: true })).toHaveCount(1)
  await past.getByRole('button', { name: 'ขึ้นทันที' }).click()
  await page.getByRole('button', { name: 'ปิด', exact: true }).click()
  await answers(page).first().click()
  await expect(next(page)).toBeVisible()
  expect(await unseen(page)).toBe('')
})
