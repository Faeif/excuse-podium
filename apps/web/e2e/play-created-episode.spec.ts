import { expect, type Page, test } from '@playwright/test'
import created from '../../../packages/contracts/fixtures/room-snapshot-created.valid.json' with {
  type: 'json',
}
import events from '../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}

const slug = created.stageId

async function shot(page: Page, name: string) {
  if (!process.env.SHOT_DIR) return
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` })
}

test('a shared episode opens room setup with that episode chosen', async ({ page }) => {
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: {
        auth: { emailPassword: true, google: false },
        flags: { playModes: ['party'], liveMode: 'off', createMode: 'off' },
      },
    }),
  )
  await page.route('**/api/shared-episodes/**', (route) =>
    route.fulfill({ json: created.customEpisode }),
  )
  let sent: { stageId?: string } = {}
  await page.route('**/api/rooms', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 401, json: { error: 'UNAUTHORIZED' } })
  })
  await page.goto(`/shared/${slug}?lang=th`)
  await page.getByRole('link', { name: 'เล่นกับเพื่อน' }).click()
  await expect(page.getByRole('button', { name: 'ใครกินเค้ก' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await shot(page, 'created-setup')
  await page.getByRole('button', { name: 'เปิดห้อง แล้วโชว์ QR →' }).click()
  await expect.poll(() => sent.stageId).toBe(slug)
})

test('the big screen plays the created cast and situation', async ({ page }) => {
  const first = events[0]
  const scored = events.find((event) => event.type === 'turn.scored')
  if (!scored || !('result' in scored)) throw new Error('missing fixture')
  let phase = 'SHOWTIME'
  await page.route('**/api/rooms/R327/stream**', (route) => {
    const snapshot = {
      ...first,
      snapshot: { ...created, phase, recordingWindow: null, activeDefendantSeat: 1 },
    }
    const [lead, side] = scored.result?.replies ?? []
    const result = {
      ...scored.result,
      transcript: '',
      matchedMustWords: [],
      hitBannedWords: [],
      replies: [
        { ...lead, castId: 'cast-1' },
        { ...side, castId: 'cast-2' },
      ],
    }
    const verdict = { ...scored, seq: first.seq + 1, result }
    return route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(snapshot)}\n\nevent: turn.scored\ndata: ${JSON.stringify(verdict)}\n\n`,
    })
  })
  await page.goto('/room/R327?lang=th')
  const stage = page.getByLabel('Showtime Stage')
  await expect(stage).toBeVisible()
  await expect(stage.getByText('ใครกินเค้ก')).toBeVisible()
  await expect(stage.getByText('ป้าศรี').first()).toBeVisible()
  await expect(stage.getByText('ไมค์ไม่ได้ยินเสียงเลย')).toBeVisible()
  await expect(stage.locator('[data-front="true"] img')).toBeVisible()
  await shot(page, 'created-showtime')

  phase = 'PREP'
  await page.reload()
  await expect(page.getByText('คุณยืนอยู่หน้าเค้กที่หายไปครึ่งก้อน').first()).toBeVisible()
  await shot(page, 'created-prep')
})
