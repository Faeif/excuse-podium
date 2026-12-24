import { expect, type Page, test } from '@playwright/test'
import sample from '../../../packages/contracts/fixtures/room-snapshot-story.valid.json' with {
  type: 'json',
}

const shot = async (page: Page, name: string) => {
  if (!process.env.SHOT_DIR) return
  await page.waitForTimeout(1500)
  await page.screenshot({
    path: `${process.env.SHOT_DIR}/room-story-${name}-${test.info().project.name}.png`,
  })
}

const opening = { ...sample.story.turn, meters: [], beats: [] as object[] }
opening.beats = [
  { say: 'เช้าวันเกิดแม่ เค้กหายไปทั้งก้อน', place: sample.story.turn.beats[0]?.place },
  {
    who: 'mum',
    say: 'ใครกินเค้กของแม่',
    pose: 'shocked-rage',
    place: sample.story.turn.beats[0]?.place,
  },
]

/** A room in the lobby, and the steps its host asks for. */
async function openRoom(page: Page, story: object) {
  const steps: unknown[] = []
  const { code: roomCode, seq, serverNow } = sample
  const event = { type: 'room.snapshot', roomCode, seq, serverNow, snapshot: { ...sample, story } }
  await page.route('**/api/rooms/R327/stream**', (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(event)}\n\n`,
    }),
  )
  await page.route('**/api/rooms/R327/phase', (route) => {
    steps.push(route.request().postDataJSON())
    return route.fulfill({ json: {} })
  })
  await page.goto('/room/R327?lang=th')
  return steps
}

test('the room watches the opening before its first round', async ({ page }) => {
  const steps = await openRoom(page, { version: 2, round: 0, turn: opening })
  await expect(page.getByTestId('lobby-room-code')).toHaveText('R327')
  await shot(page, 'lobby')
  await page.getByTestId('lobby-start-btn').click()
  await expect(page.locator('[data-line]')).toContainText('เช้าวันเกิดแม่')
  expect(steps).toEqual([])
  const begin = page.getByRole('button', { name: 'เริ่มรอบแรก →' })
  // The lines also go on by themselves, and then there is nothing left to skip.
  await expect(async () => {
    if (!(await begin.isVisible()))
      await page.getByRole('button', { name: 'ข้ามบทพูด' }).click({ timeout: 500 })
    await expect(begin).toBeVisible({ timeout: 1000 })
  }).toPass()
  await begin.click()
  await expect.poll(() => steps).toEqual([{ kind: 'advance' }])
})

test('between rounds the big screen shows where the best excuse took the story', async ({
  page,
}) => {
  const steps = await openRoom(page, sample.story)
  const stamp = page.getByText('บีม แถสำเร็จ · 640 คะแนน')
  await expect(stamp).toBeVisible()
  // The stamp lands with a bounce, so its place is asked for again until it rests.
  await expect(async () => {
    const seal = await stamp.boundingBox()
    const back = await page.getByRole('button', { name: 'บทก่อนหน้า' }).boundingBox()
    expect((seal?.y ?? 0) + (seal?.height ?? 0)).toBeLessThanOrEqual(back?.y ?? 0)
  }).toPass({ timeout: 4000 })
  await expect(page.getByRole('heading', { name: 'จะเอาเค้กที่ไหนมาแทน' })).toBeVisible()
  await shot(page, 'between')
  await page.getByRole('button', { name: 'ไปรอบต่อไป →' }).click()
  await expect(page.getByTestId('lobby-room-code')).toBeVisible()
  await page.getByTestId('lobby-start-btn').click()
  await expect.poll(() => steps).toEqual([{ kind: 'advance' }])
})

test('news about the room does not start the scene over', async ({ page }) => {
  await openRoom(page, sample.story)
  const effect = page.locator('[data-stage="front"] > *').first()
  await effect.waitFor({ state: 'attached' })
  await effect.evaluate((el) => el.setAttribute('data-first', ''))
  await page.waitForResponse('**/api/rooms/R327/stream**')
  await page.waitForResponse('**/api/rooms/R327/stream**')
  await expect(page.locator('[data-first]')).toBeAttached()
})

test('an ending closes the story, and the next game begins with the opening', async ({ page }) => {
  const { turn, ...told } = sample.story
  const next = {
    kind: 'ending',
    id: 'dishes',
    title: 'ล้างจานทั้งเดือน',
    text: 'แม่ไม่เชื่อสักคำ',
    tone: 'bad',
  }
  await openRoom(page, {
    ...told,
    believed: false,
    champion: { name: 'บีม', points: 120 },
    turn: { ...turn, next },
    again: opening,
  })
  await expect(page.getByText('บีม แถไม่รอด · ได้แค่ 120 คะแนน')).toBeVisible()
  const ending = page.getByRole('heading', { name: 'ล้างจานทั้งเดือน' })
  // One tap finishes the line, the next one goes on, and then there is nothing left to tap.
  await expect(async () => {
    if (await ending.isVisible()) return
    await page.getByRole('button', { name: 'ต่อไป', exact: true }).click({ timeout: 500 })
    await expect(ending).toBeVisible({ timeout: 500 })
  }).toPass()
  await shot(page, 'ending')
  await page.getByRole('button', { name: 'เล่นใหม่ตั้งแต่ต้น' }).click()
  await page.getByTestId('lobby-start-btn').click()
  await expect(page.locator('[data-line]')).toContainText('เช้าวันเกิดแม่')
})
