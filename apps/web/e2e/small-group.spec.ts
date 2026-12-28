import { expect, test } from '@playwright/test'
import events from '../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}

const first = events[0]
if (first.type !== 'room.snapshot' || !('snapshot' in first)) throw new Error('missing fixture')
const now = Date.now()
const speaker = (seat: number, displayName: string) => ({
  id: `def-${seat}`,
  seat,
  role: 'defendant',
  displayName,
  connected: true,
})
const me = speaker(1, 'บีม')
const room = {
  ...first,
  serverNow: now,
  snapshot: {
    ...first.snapshot,
    phase: 'SABOTAGE',
    serverNow: now,
    phaseEndsAt: now + 14_000,
    recordingWindow: null,
    sabotageCards: [],
    players: [
      { id: 'host', seat: 0, role: 'host', displayName: 'Host', connected: true },
      me,
      speaker(2, 'ฟ้า'),
    ],
  },
}

test('a thrown word leaves the deck, so nobody gets it twice', async ({ page }) => {
  await page.route('**/api/rooms/R327/stream**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(room)}\n\n`,
    }),
  )
  await page.route('**/api/rooms/R327/join', (route) =>
    route.fulfill({
      json: {
        roomCode: 'R327',
        player: me,
        playerToken: 'fixture.player.token.for.the.small.group',
        snapshot: room.snapshot,
      },
    }),
  )
  const words: string[] = []
  await page.route('**/api/rooms/R327/sabotage', (route) => {
    const { kind, word } = route.request().postDataJSON()
    words.push(word)
    const card = { id: `c${words.length}`, kind, word, targetSeat: 2, thrownByPlayerId: me.id }
    const snapshot = { ...room.snapshot, sabotageCards: [card] }
    return route.fulfill({ json: { snapshot, card, reassigned: false } })
  })
  await page.goto('/j/R327?lang=th&token=a.b.c')
  const throwCard = page.getByRole('button', { name: 'โยนการ์ด', exact: true })
  await throwCard.click()
  await expect.poll(() => words.length).toBe(1)
  await throwCard.click()
  await expect.poll(() => words.length).toBe(2)
  expect(words[1]).not.toBe(words[0])
})

test('two friends without an audience can sabotage each other', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/rooms/R327/join', (route) =>
    route.fulfill({
      status: 200,
      json: {
        roomCode: 'R327',
        player: me,
        playerToken: 'fixture.player.token.for.the.small.group',
        snapshot: room.snapshot,
      },
    }),
  )
  await page.route('**/api/rooms/R327/stream**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(room)}\n\n`,
    }),
  )
  let thrown: unknown
  await page.route('**/api/rooms/R327/sabotage', async (route) => {
    thrown = route.request().postDataJSON()
    await route.fulfill({ status: 409, json: { error: 'INVALID_PHASE' } })
  })

  await page.goto('/j/R327?lang=th&token=a.b.c')
  await expect(page.getByRole('button', { name: /ฟ้า/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /บีม/ })).toHaveCount(0)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/small-phone.png` })
  await page.getByRole('button', { name: 'โยนการ์ด', exact: true }).click()
  await expect.poll(() => thrown).toMatchObject({ kind: 'must', targetSeat: 2 })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/room/R327?lang=th')
  await expect(page.getByText('ป่วนเพื่อนที่ต้องขึ้นเวทีด้วยกัน')).toBeVisible()
})
