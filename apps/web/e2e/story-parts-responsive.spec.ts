import { CreatedStory, SoloTurnRequest } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import {
  CATALOG_SEASON_METADATA,
  getCatalogEpisodeById,
  toCatalogSummary,
  toPublicCatalogEpisode,
} from '../../../packages/scenarios/src/catalog.ts'
import { createdSoloStory, loadSoloRules } from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'
import { answers, SOLO_ID as ID, readUntilAnswer, serveSolo } from './solo-fixture.ts'
import written from './solo-story.json' with { type: 'json' }

const BEFORE = 's01-friendship-power-mookata'
const TITLE = 'หมูกระทะคืนแรก'
const SAID = 'แมวข้างบ้านเอาไปซ่อน'
const second = CreatedStory.parse({
  ...written,
  follows: {
    story: BEFORE,
    title: TITLE,
    part: 2,
    openings: [
      { ending: 'paid', lines: [{ say: 'เช้านี้มีคนโอนเงินคืนครบทุกบาท' }] },
      { lines: [{ say: 'เช้านี้เงียบผิดปกติ' }] },
    ],
  },
})

/** The second of two parts, for somebody who ended the first one by paying. */
async function servePart(page: Page) {
  await serveSolo(page)
  const episode = getCatalogEpisodeById(ID)
  const before = getCatalogEpisodeById(BEFORE)
  if (!episode || !before) throw new Error('missing story')
  const part = { number: 2, after: BEFORE, titleTh: TITLE, titleEn: TITLE }
  const items = [toCatalogSummary(before), { ...toCatalogSummary(episode), part }]
  await page.route('**/api/catalog', (route) =>
    route.fulfill({
      json: { total: items.length, seasons: [...CATALOG_SEASON_METADATA], items },
    }),
  )
  await page.route('**/api/catalog/*', (route) => {
    const isSecond = route.request().url().endsWith(ID)
    const shown = toPublicCatalogEpisode(isSecond ? episode : before)
    return route.fulfill({ json: isSecond ? { ...shown, part } : shown })
  })
  const came = {
    ending: 'e-paid',
    title: 'จ่ายครบทุกบาท',
    told: { who: 'elf', ask: 'ใครจ่าย', said: SAID },
  }
  await page.route('**/api/solo/*', async (route) => {
    const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
    const story = createdSoloStory(second)
    const json = await playSoloTurn(story, move, loadSoloRules(), async () => null, came)
    return route.fulfill({ json })
  })
}

const finishBefore = (page: Page) =>
  page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ endings: ['e-paid'] })),
    `ep.solo.v1.${BEFORE}`,
  )

test('a later part is closed until the one before is finished', async ({ page }) => {
  await servePart(page)
  await page.goto(`/stories/${ID}?lang=th`)
  await expect(page.getByText(`จบ "${TITLE}" ก่อน`)).toBeVisible()
  await expect(page.getByRole('link', { name: 'เล่นคนเดียว' })).toHaveCount(0)
  const parts = page.getByRole('navigation', { name: 'ทุกตอนของเรื่องนี้' }).getByRole('link')
  await expect(parts).toHaveCount(2)
  await expect(parts.nth(1)).toContainText('ยังไม่เปิด')
  await page.getByRole('link', { name: 'ไปเล่นตอนก่อนหน้า' }).click()
  await expect(page).toHaveURL(new RegExp(`/stories/${BEFORE}$`))
  await expect(page.getByRole('link', { name: 'เล่นคนเดียว' })).toBeVisible()
})

test('a closed part sends whoever opens it directly to its page', async ({ page }) => {
  await servePart(page)
  await page.route('**/api/solo/*', (route) =>
    route.fulfill({ status: 403, json: { error: 'PART_LOCKED' } }),
  )
  await page.goto(`/stories/${ID}/play?lang=th`)
  await page.getByRole('link', { name: 'ดูตอนก่อนหน้า' }).click()
  await expect(page.getByText(`จบ "${TITLE}" ก่อน`)).toBeVisible()
})

test('the next part tells what they did, and opens the way they ended', async ({ page }) => {
  await finishBefore(page)
  await servePart(page)
  await page.goto(`/stories/${ID}?lang=th`)
  await page.getByRole('link', { name: 'เล่นคนเดียว' }).click()
  await expect(page.getByRole('heading', { name: TITLE })).toBeVisible()
  await expect(page.getByText('จ่ายครบทุกบาท')).toBeVisible()
  await expect(page.getByText(SAID)).toBeVisible()
  const begin = page.getByRole('button', { name: 'เริ่มตอนที่ 2' })
  await expect(begin).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await expect(page.locator('blockquote')).toHaveCSS('opacity', '1')
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/recap-${test.info().project.name}.png`,
    })
  await begin.click()
  await expect(page.locator('[data-line]')).toContainText('เช้านี้มีคนโอนเงินคืนครบทุกบาท')
  await page.reload()
  await expect(begin).toHaveCount(0)
})

test('whoever cannot think of a word gets the first half of a sentence', async ({ page }) => {
  await serveSolo(page)
  await page.goto(`/stories/${ID}/play?lang=th`)
  await readUntilAnswer(page)
  await expect(answers(page).first()).toBeVisible()
  const box = page.getByRole('textbox')
  const way = page.getByRole('button', { name: 'เล่าเป็นเรื่อง' })
  await page.getByRole('button', { name: 'คิดไม่ออก เริ่มแบบนี้ก็ได้' }).click()
  await way.click()
  await expect(box).toHaveValue('เรื่องมันเริ่มจาก')
  const send = page.getByRole('button', { name: 'แถเลย', exact: true })
  await expect(send.and(page.locator(':enabled'))).toHaveCount(0)
  await way.click()
  await expect(box).toHaveValue('เชื่อไหมว่าเมื่อกี้')
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/starters-${test.info().project.name}.png`,
    })
  await box.pressSequentially('แมวพูดได้')
  await expect(send).toBeEnabled()
  await expect(way).toHaveCount(0)
  const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  expect(await overflow()).toBe(0)
})
