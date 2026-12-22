import { expect, test } from '@playwright/test'
import events from '../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}

test('live host waits for a real result instead of showing preview verdict', async ({ page }) => {
  const first = events[0]
  if (first.type !== 'room.snapshot' || !('snapshot' in first)) throw new Error('missing fixture')
  const snapshot = {
    ...first,
    snapshot: { ...first.snapshot, phase: 'SHOWTIME', recordingWindow: null },
  }
  await page.route('**/api/rooms/R327/stream', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`,
    }),
  )
  await page.goto('/room/R327')
  await expect(page.getByRole('heading', { name: 'กำลังรอผลการแสดง' })).toBeVisible()
  await expect(page.getByLabel('Showtime Stage')).toHaveCount(0)
})

test('live host renders ShowtimeStage when a real turn.scored SSE event arrives', async ({
  page,
}) => {
  const first = events[0]
  const scored = events.find((ev) => ev.type === 'turn.scored')
  if (first.type !== 'room.snapshot' || !('snapshot' in first) || !scored) {
    throw new Error('missing fixture')
  }
  const snapshot = {
    ...first,
    snapshot: {
      ...first.snapshot,
      phase: 'SHOWTIME',
      recordingWindow: null,
      activeDefendantSeat: 1,
    },
  }
  await page.route('**/api/rooms/R327/stream', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(snapshot)}\n\nevent: turn.scored\ndata: ${JSON.stringify({ ...scored, seq: snapshot.seq + 1 })}\n\n`,
    }),
  )
  await page.goto('/room/R327')
  const stage = page.getByLabel('Showtime Stage')
  await expect(stage).toBeVisible()
  await expect(stage.locator('[data-front="true"]')).toHaveCount(1)
  const speaker = await stage.locator('[data-front="true"] img').boundingBox()
  expect(speaker?.height).toBeGreaterThan((page.viewportSize()?.height ?? 0) * 0.6)
})
