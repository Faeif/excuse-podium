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
const me = person('me', 1, 'defendant', 'บีม')
const juror = person('juror', 4, 'jury', 'ปาล์ม')
const score = (playerId: string, totalScore: number) => ({
  playerId,
  aiScore: totalScore,
  crowdScore: 0,
  totalScore,
  mysteryHidden: false,
  titles: [],
})

async function openPhone(page: Page, overrides: object, player = me) {
  const now = Date.now()
  const snapshot = {
    ...first.snapshot,
    serverNow: now,
    phaseEndsAt: now + 15_000,
    recordingWindow: null,
    recordingSeats: [],
    players: [person('host', 0, 'host', 'Host'), me, person('rival', 2, 'defendant', 'ฟ้า'), juror],
    sabotageCards: [
      { id: 'c1', kind: 'must', word: 'หมูกระทะ', targetSeat: 1, thrownByPlayerId: 'juror' },
      { id: 'c2', kind: 'banned', word: 'รถติด', targetSeat: 2, thrownByPlayerId: 'juror' },
    ],
    challengeSelections: [{ seat: 1, challengeId: 'c01', autoPicked: false }],
    ...overrides,
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/rooms/R327/join', (route) =>
    route.fulfill({
      status: 200,
      json: { roomCode: 'R327', player, playerToken: 'fixture.player.token.of.phone', snapshot },
    }),
  )
  await page.route('**/api/rooms/R327/stream**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify({ ...first, serverNow: Date.now(), snapshot })}\n\n`,
    }),
  )
  await page.goto('/j/R327?lang=th&token=a.b.c')
}

async function shot(page: Page, name: string) {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` })
}

const connecting = 'กำลังเชื่อมต่อกับหน้าจอหลัก'

test('a speaker can plan around their own cards before the clock starts', async ({ page }) => {
  await openPhone(page, { phase: 'PREP' })
  await expect(page.getByText('หมูกระทะ')).toBeVisible()
  await expect(page.getByText('อวยตัวเองไม่หยุด')).toBeVisible()
  await expect(page.getByText('รถติด')).toHaveCount(0)
  await shot(page, 'speaker-prep')
})

test('the microphone is asked for before the player is marked ready', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        Object.assign(window, { askedForMic: true })
        return new MediaStream()
      },
    })
  })
  let askedFirst: unknown
  await page.route('**/api/rooms/R327/ready', async (route) => {
    askedFirst = await page.evaluate(() => 'askedForMic' in window)
    await route.fulfill({ status: 200, json: {} })
  })
  await openPhone(page, { phase: 'PREP' })
  await page.getByRole('button', { name: 'พร้อมแล้ว' }).click()
  await expect.poll(() => askedFirst).toBe(true)
})

test('a slow microphone does not leave the phone clock behind the room', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        await new Promise((resolve) => setTimeout(resolve, 4000))
        return new AudioContext().createMediaStreamDestination().stream
      },
    })
  })
  const captureEndsAt = Date.now() + 15_000
  await openPhone(page, {
    phase: 'SHOWTIME',
    activeDefendantSeat: 1,
    phaseEndsAt: captureEndsAt,
    recordingWindow: { id: 1, stage: 'capturing', captureEndsAt },
    recordingSeats: [{ seat: 1, status: 'recording' }],
  })
  const clock = page.getByText('เวลาที่เหลือ').locator('xpath=following-sibling::*')
  await expect(clock).toBeVisible({ timeout: 10_000 })
  const shown = Number(await clock.textContent())
  expect(Math.abs(shown - (captureEndsAt - Date.now()) / 1000)).toBeLessThan(1.5)
})

test('a speaker sees their own result and jurors are not ranked against them', async ({ page }) => {
  await openPhone(page, { phase: 'RESULTS', scores: [score('rival', 700), score('me', 550)] })
  await expect(page.getByRole('heading', { name: 'อันดับ 2' })).toBeVisible()
  await expect(page.getByText('550').first()).toBeVisible()
  await expect(page.getByText(connecting)).toHaveCount(0)
  await shot(page, 'speaker-result')

  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/room/R327?lang=th')
  await expect(page.getByRole('heading', { name: 'ฟ้า' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'ปาล์ม' })).toHaveCount(0)
})

for (const [phase, player, text] of [
  ['EYECATCH', me, 'อ่านโจทย์บนจอใหญ่'],
  ['CHALLENGE', juror, 'จำเลยกำลังเลือกชาเลนจ์'],
  ['RUNOFF', me, 'ลูกขุนกำลังโหวตชี้ขาด'],
  ['CLOSED', me, 'ห้องนี้ปิดแล้ว'],
] as const) {
  test(`${phase} tells a ${player.role} what is happening`, async ({ page }) => {
    await openPhone(page, { phase }, player)
    await expect(page.getByText(text)).toBeVisible()
    await expect(page.getByText(connecting)).toHaveCount(0)
  })
}
