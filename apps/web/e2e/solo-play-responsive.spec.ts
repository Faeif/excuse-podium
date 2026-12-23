import { SoloTurnRequest } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import {
  getCatalogEpisodeById,
  toPublicCatalogEpisode,
} from '../../../packages/scenarios/src/catalog.ts'
import { catalogRoomEpisode } from '../../../packages/scenarios/src/catalogRoom.ts'
import { getSoloStory, loadSoloRules } from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'

const ID = 's01-summoned-rider-hero'

/** Answers with the real game rules, so only the network is replaced. */
async function serveSolo(page: Page) {
  const episode = getCatalogEpisodeById(ID)
  const story = getSoloStory(ID, 'th')
  if (!episode || !story) throw new Error('missing story')
  await page.route('**/api/catalog/*', (route) =>
    route.fulfill({ json: toPublicCatalogEpisode(episode) }),
  )
  await page.route('**/api/solo/*', async (route) => {
    const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
    const json = await playSoloTurn(story, move, loadSoloRules(), async () => null)
    return route.fulfill({ json })
  })
}

function getCatalogRoom() {
  const room = catalogRoomEpisode(ID, 'th')
  if (!room) throw new Error('missing story')
  return room
}

const next = (page: Page) => page.getByRole('button', { name: 'ต่อไป', exact: true })
const answers = (page: Page) => page.locator('main section ul button')
const ending = (page: Page) => page.getByRole('button', { name: 'เล่นอีกครั้ง' })

async function readUntilAnswer(page: Page) {
  const decision = answers(page).first().or(ending(page))
  await next(page).or(decision).first().waitFor()
  while (await next(page).isVisible()) {
    await next(page).click()
    await next(page).or(decision).first().waitFor()
  }
}

async function answerFirst(page: Page) {
  await answers(page).first().click()
  await expect(next(page)).toBeVisible()
  await readUntilAnswer(page)
}

test('a story can be left, resumed and played alone to an ending', async ({ page }) => {
  await serveSolo(page)
  await page.goto(`/stories/${ID}?lang=th`)
  const start = page.getByRole('link', { name: 'เล่นคนเดียว' })
  await start.waitFor()
  await expect(page.getByText('เจอฉากจบแล้ว 0/4')).toBeVisible()
  await start.click()
  await readUntilAnswer(page)
  await answerFirst(page)
  await expect(page.getByText('ฉาก 2/5')).toBeVisible()

  await page.getByRole('link', { name: 'ออก' }).click()
  await page.getByRole('link', { name: 'เล่นต่อจากที่ค้างไว้' }).click()
  await expect(page.getByText('ฉาก 2/5')).toBeVisible()

  for (let turn = 0; turn < 12 && !(await ending(page).isVisible()); turn++) {
    await answerFirst(page)
  }
  await expect(page.getByText('ฉากจบใหม่!')).toBeVisible()
  await page.getByRole('link', { name: 'ดูฉากจบทั้งหมด' }).click()
  await expect(page.getByText('เจอฉากจบแล้ว 1/4')).toBeVisible()
})

test('own words are judged and the character is never covered', async ({ page }) => {
  await serveSolo(page)
  await page.goto(`/stories/${ID}/play?lang=th`)
  await readUntilAnswer(page)
  await page.getByRole('button', { name: /^แถเอง/ }).click()

  const face = await page.locator('[data-front="true"] img').boundingBox()
  const bubble = await page.locator('main [aria-live]').boundingBox()
  expect((bubble?.y ?? 0) - (face?.y ?? 0)).toBeGreaterThan(90)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)

  await page.getByRole('textbox').fill('ไม่รู้')
  await page.getByRole('button', { name: 'แถเลย', exact: true }).click()
  await expect(page.getByText(/^ไม่เชื่อ!/)).toBeVisible()
})

test('an answer that fails to send can be sent again', async ({ page }) => {
  await serveSolo(page)
  await page.goto(`/stories/${ID}/play?lang=th`)
  await readUntilAnswer(page)
  await page.route('**/api/solo/*', (route) => route.abort(), { times: 1 })
  await answers(page).first().click()
  await expect(page.getByRole('alert')).toContainText('ส่งคำตอบไม่สำเร็จ')
  await answers(page).first().click()
  await expect(page.getByText('ฉาก 2/5')).toBeVisible()
})

test('the next button holds still while the pointer rests elsewhere', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await serveSolo(page)
  await page.goto(`/stories/${ID}/play?lang=th`)
  await expect(next(page)).toBeVisible()
  await page.mouse.move(20, 300)
  // A trial click only passes once the button has stopped moving.
  await next(page).click({ trial: true, timeout: 10_000 })
})

test('a story can be opened as a room for friends', async ({ page }) => {
  await serveSolo(page)
  const room = getCatalogRoom()
  await page.route('**/api/shared-episodes/*', (route) => route.fulfill({ json: room.episode }))
  await page.goto(`/stories/${ID}?lang=th`)
  const friends = page.getByRole('link', { name: 'เล่นกับเพื่อน' })
  expect((await friends.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await friends.click()
  await expect(page).toHaveURL(new RegExp(`/room/new/setup\\?stage=${ID}`))
  await expect(page.getByText(room.episode.text.title).first()).toBeVisible()
})
