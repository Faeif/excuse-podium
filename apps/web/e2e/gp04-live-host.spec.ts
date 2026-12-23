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
  await expect(page.getByRole('heading', { name: 'กรรมการกำลังปรึกษากัน…' })).toBeVisible()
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
  await expect(stage.locator('mark')).toHaveText('Wi-Fi')
  await expect(stage.getByText('ไม่เชื่อ!')).toHaveCount(0)
  await expect(stage.getByText(/600/)).toHaveCount(0)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/beat-excuse.png` })

  await expect(stage.getByText('ไม่เชื่อ!')).toBeVisible()
  await expect(stage.getByText('600 / 1000')).toBeVisible()
  if (process.env.SHOT_DIR) {
    await page.waitForTimeout(2500)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/beat-verdict.png` })
  }
  const speaker = await stage.locator('[data-front="true"] img').boundingBox()
  expect(speaker?.height).toBeGreaterThan((page.viewportSize()?.height ?? 0) * 0.6)
})
