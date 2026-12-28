import { expect, type Page, test } from '@playwright/test'
import { catalogRoomEpisode } from '../../../packages/scenarios/src/catalogRoom.ts'
import {
  answers,
  ending,
  SOLO_ID as ID,
  next,
  readUntilAnswer,
  SECOND_SCENE_ANSWER,
  serveSolo,
  skipToEnding,
} from './solo-fixture.ts'

function getCatalogRoom() {
  const room = catalogRoomEpisode(ID, 'th')
  if (!room) throw new Error('missing story')
  return room
}

const inSecondScene = (page: Page) => answers(page).filter({ hasText: SECOND_SCENE_ANSWER })

async function answerFirst(page: Page) {
  const answer = await answers(page).first().elementHandle()
  await answer?.click()
  await answer?.waitForElementState('hidden')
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
  await expect(inSecondScene(page)).toBeVisible()

  await expect(page.getByRole('link', { name: 'ออก' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('link', { name: 'ออก' }).click()
  await page.getByRole('link', { name: 'เล่นต่อจากที่ค้างไว้' }).click()
  await expect(inSecondScene(page)).toBeVisible()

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

  // Polled, because the character has no height until the picture has loaded.
  const faceAboveBubble = async () => {
    const face = await page.locator('[data-front="true"] img').boundingBox()
    const bubble = await page.locator('[data-line]').boundingBox()
    return (bubble?.y ?? 0) - (face?.y ?? 0)
  }
  await expect.poll(faceAboveBubble).toBeGreaterThan(90)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)

  await page.getByRole('textbox').fill('ไม่รู้')
  await page.getByRole('button', { name: 'แถเลย', exact: true }).click()
  await expect(page.getByText(/^ไม่เชื่อ!/)).toBeVisible()
})

test('the cut waist of a character is hidden behind the words', async ({ page }) => {
  // Seen on a tall phone while a line is read, when the panel below is short.
  await page.setViewportSize({ width: 390, height: 844 })
  await serveSolo(page, 'classroom-r301')
  await page.goto('/stories/classroom-r301/play?lang=th')
  const speaker = page.locator('[data-front="true"] img')
  // What somebody says back is read on its own, without the answers below it.
  await readUntilAnswer(page)
  await answers(page).first().click()
  await next(page).waitFor()
  await speaker.waitFor()

  let hidden = Number.NaN
  // They walk in from below, so it only counts once they stand still.
  const isStill = async () => {
    const before = hidden
    const body = await speaker.boundingBox()
    const words = await page.locator('[data-line]').boundingBox()
    hidden = (body?.y ?? 0) + (body?.height ?? 0) - (words?.y ?? 0)
    return Math.abs(hidden - before) < 0.5
  }
  await expect.poll(isStill, { intervals: [400] }).toBe(true)
  expect(hidden).toBeGreaterThan(0)
})

test('an answer that fails to send can be sent again', async ({ page }) => {
  await serveSolo(page)
  await page.goto(`/stories/${ID}/play?lang=th`)
  await readUntilAnswer(page)
  await page.route('**/api/solo/*', (route) => route.abort(), { times: 1 })
  await answers(page).first().click()
  await expect(page.getByRole('alert')).toContainText('ส่งคำตอบไม่สำเร็จ')
  await answerFirst(page)
  await expect(inSecondScene(page)).toBeVisible()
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

test('a main stage is played alone without opening a room', async ({ page }) => {
  await serveSolo(page, 'classroom-r301')
  const rooms: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/rooms')) rooms.push(request.url())
  })
  await page.goto('/episodes/classroom-r301?lang=th')
  await page.getByRole('link', { name: 'เล่นคนเดียว' }).click()
  await skipToEnding(page)
  await page.getByRole('link', { name: 'ดูฉากจบทั้งหมด' }).click()
  await expect(page).toHaveURL(/\/episodes\/classroom-r301/)
  await expect(page.getByText('เจอฉากจบแล้ว 1/4')).toBeVisible()
  expect(rooms).toEqual([])
})

test('opening a room never offers to play alone', async ({ page }) => {
  await serveSolo(page, 'classroom-r301')
  await page.goto('/room/new/setup?stage=classroom-r301&lang=th')
  await expect(page.getByRole('button', { name: 'เปิดห้อง' }).last()).toBeVisible()
  await expect(page.getByText('เล่นคนเดียว')).toHaveCount(0)
})
