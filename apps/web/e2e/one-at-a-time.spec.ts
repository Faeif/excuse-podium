import { expect, type Page, test } from '@playwright/test'
import events from '../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}

const first = events[0]
if (first.type !== 'room.snapshot' || !('snapshot' in first)) throw new Error('missing fixture')

const speaker = (seat: number, displayName: string, avatarId: string) => ({
  id: `def-${seat}`,
  seat,
  role: 'defendant',
  displayName,
  avatarId,
  connected: true,
})
const now = Date.now()
const room = {
  ...first,
  serverNow: now,
  snapshot: {
    ...first.snapshot,
    phase: 'SHOWTIME',
    situationId: 's1',
    serverNow: now,
    phaseEndsAt: now + 14_000,
    rules: { ...first.snapshot?.rules, turnOrder: 'oneByOne' },
    players: [
      { id: 'host', seat: 0, role: 'host', displayName: 'Host', connected: true },
      speaker(1, 'บีม', 'avatar.m2-street'),
      speaker(2, 'ฟ้า', 'avatar.f1-creator'),
      speaker(3, 'มิน', 'avatar.x1-cat'),
    ],
    activeDefendantSeat: 1,
    recordingWindow: { id: 4, stage: 'capturing', captureEndsAt: now + 14_000 },
    recordingSeats: [{ seat: 1, status: 'recording', levels: [20, 55, 80, 95, 60, 35, 70, 40] }],
    sabotageCards: [
      { id: 'c1', kind: 'must', word: 'แฟลชไดรฟ์', targetSeat: 1, thrownByPlayerId: 'def-2' },
      { id: 'c2', kind: 'banned', word: 'ลืม', targetSeat: 1, thrownByPlayerId: 'def-3' },
    ],
  },
}

async function openStage(page: Page) {
  await page.route('**/api/rooms/R327/stream**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(room)}\n\n`,
    }),
  )
  await page.goto('/room/R327?lang=th')
  await expect(page.getByRole('heading', { name: 'บีม กำลังแก้ตัว' })).toBeVisible()
}

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
] as const) {
  test(`the speaker owns the big screen at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openStage(page)
    await expect(page.getByText('คิวถัดไป')).toBeVisible()
    await expect(page.getByText('ฟ้า', { exact: true })).toBeInViewport()
    await expect(page.getByText('“แฟลชไดรฟ์”')).toBeVisible()
    if (process.env.SHOT_DIR) {
      await page.waitForTimeout(800)
      await page.screenshot({ path: `${process.env.SHOT_DIR}/spotlight${width}.png` })
    }
  })
}

test('a waiting player sees whose turn it is and how long until theirs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/rooms/R327/join', (route) =>
    route.fulfill({
      status: 200,
      json: {
        roomCode: 'R327',
        player: room.snapshot.players[3],
        playerToken: 'fixture.player.token.for.the.waiting.phone',
        snapshot: room.snapshot,
      },
    }),
  )
  await page.route('**/api/rooms/R327/stream?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(room)}\n\n`,
    }),
  )
  await page.goto('/j/R327?lang=th&token=a.b.c')
  await expect(page.getByRole('heading', { name: 'อีก 1 คนจะถึงตาคุณ' })).toBeVisible()
})
