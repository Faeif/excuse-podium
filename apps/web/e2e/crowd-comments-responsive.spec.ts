import { expect, type Page, test } from '@playwright/test'
import events from '../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}

const first = events[0]
if (first.type !== 'room.snapshot' || !('snapshot' in first)) throw new Error('missing fixture')

const person = (id: string, seat: number, role: string, displayName: string) => ({
  id,
  seat,
  role,
  displayName,
  connected: true,
})
const viewer = person('viewer', 4, 'jury', 'ปาล์ม')
const speaker = person('speaker', 1, 'defendant', 'บีม')
const sse = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`

function room(overrides: object = {}) {
  return {
    ...first,
    serverNow: Date.now(),
    snapshot: {
      ...first.snapshot,
      serverNow: Date.now(),
      phase: 'PREP',
      phaseEndsAt: Date.now() + 40_000,
      recordingWindow: null,
      recordingSeats: [],
      players: [person('host', 0, 'host', 'Host'), speaker, viewer],
      ...overrides,
    },
  }
}

async function openPhone(page: Page, player: typeof viewer) {
  const snapshot = room()
  await page.route('**/api/rooms/R327/join', (route) =>
    route.fulfill({
      status: 200,
      json: {
        roomCode: 'R327',
        player,
        playerToken: 'fixture.player.token.of.phone',
        snapshot: snapshot.snapshot,
      },
    }),
  )
  await page.route('**/api/rooms/R327/stream**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: sse('room.snapshot', snapshot),
    }),
  )
  await page.goto('/j/R327?lang=th&token=a.b.c')
}

test('the crowd talks on the big screen and the host can hide it', async ({ page }) => {
  const start = room()
  const lines = ['โคตรแถ!', '555555', 'ขออีก!'].map((text, index) =>
    sse('comment.posted', {
      type: 'comment.posted',
      roomCode: 'R327',
      seq: start.seq + index + 1,
      serverNow: Date.now(),
      displayName: 'ปาล์ม',
      text,
    }),
  )
  // The page may connect more than once, and only the last connection counts.
  await page.route('**/api/rooms/R327/stream', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: sse('room.snapshot', start) + lines.join(''),
    }),
  )
  await page.goto('/room/R327')
  const feed = page.getByRole('list', { name: 'คอมเมนต์จากคนดู' })
  await expect(feed.getByRole('listitem')).toHaveCount(3)
  await expect(feed).toContainText('โคตรแถ!')
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/comments-${page.viewportSize()?.width}.png`,
    })
  await page.keyboard.press('c')
  await expect(feed).toHaveCount(0)
})

test('a viewer sends a line with one tap, then waits before the next', async ({ page }) => {
  const sent: unknown[] = []
  await page.route('**/api/rooms/R327/comments', (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: { text: 'โคตรแถ!', cooldownSeconds: 2 } })
  })
  await openPhone(page, viewer)
  const bar = page.getByRole('region', { name: 'แซวขึ้นจอใหญ่' })
  const shout = bar.getByRole('button', { name: 'โคตรแถ!' })
  await shout.click()
  await expect(bar.getByText('ขึ้นจอแล้ว!')).toBeVisible()
  await expect(shout).toBeDisabled()
  expect(sent).toEqual([{ text: 'โคตรแถ!' }])
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/comment-bar-${page.viewportSize()?.width}.png`,
    })
  await expect(shout).toBeEnabled()
  expect((await shout.boundingBox())?.height).toBeGreaterThanOrEqual(44)
})

test('a blocked line stays in the box so the viewer can change it', async ({ page }) => {
  await page.route('**/api/rooms/R327/comments', (route) =>
    route.fulfill({ status: 422, json: { error: 'BAD_REQUEST' } }),
  )
  await openPhone(page, viewer)
  const box = page.getByRole('textbox', { name: 'แซวขึ้นจอใหญ่' })
  await box.fill('คำไม่ดี')
  await box.press('Enter')
  await expect(page.getByText('คำนี้ขึ้นจอไม่ได้ ลองเปลี่ยนดู')).toBeVisible()
  await expect(box).toHaveValue('คำไม่ดี')
})

test('the speaker getting ready is not asked to comment', async ({ page }) => {
  await openPhone(page, speaker)
  await expect(page.getByRole('heading', { name: 'เตรียมตัวก่อนอัด' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'แซวขึ้นจอใหญ่' })).toHaveCount(0)
})
