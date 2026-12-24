import { expect, test } from '@playwright/test'
import rulesJson from '../../../packages/scenarios/rules.json' with { type: 'json' }

test('online mode shows the live stage card on jury phones while party mode hides it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })

  await page.goto('/j/R327?fake=1&phase=SHOWTIME&role=jury&lang=th')
  await expect(page.getByText('เชื่อหรือไม่เชื่อ?')).toBeVisible()
  await expect(page.getByText('เวทีสด · โหมดออนไลน์')).toHaveCount(0)

  await page.goto('/j/R327?fake=1&mode=online&phase=SHOWTIME&role=jury&lang=th')
  await expect(page.getByText('เวทีสด · โหมดออนไลน์')).toBeVisible()
  await expect(page.getByText(/แฟลชไดรฟ์มันกระเด็นเข้าพุ่มไม้/)).toBeVisible()
  await expect(page.getByText('กรรมการ 742')).toBeVisible()
  await expect(page.getByText('พูดครบ: แฟลชไดรฟ์')).toBeVisible()
  await expect(page.getByText('เชื่อหรือไม่เชื่อ?')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  if (process.env.SHOT_DIR) {
    await page.screenshot({ path: `${process.env.SHOT_DIR}/online-stage.png`, fullPage: true })
  }
})

test('online mode phone streams live turn.scored and crowd comments over SSE', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const now = Date.now()
  const juror = { id: 'jury-1', seat: 4, role: 'jury', displayName: 'ปาล์ม', connected: true }
  const snapshot = {
    code: 'R428',
    mode: 'online',
    locale: 'th',
    stageId: 'classroom-r301',
    situationId: 's1',
    phase: 'SHOWTIME',
    seq: 1,
    serverNow: now,
    phaseEndsAt: now + 20_000,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บอส', connected: true },
      juror,
    ],
    activeDefendantSeat: 1,
    readyPlayerIds: [],
    sabotageRound: 1,
    challengeRound: 1,
    challengeSelections: [],
    recordingSeats: [],
    recordingWindow: null,
    believabilityPole: 10,
    sabotageCards: [],
    scores: [],
    episodeRun: null,
    rules: rulesJson,
  }
  const turn = {
    turnId: 'turn-live-1',
    roomCode: 'R428',
    seat: 1,
    transcript: 'เน็ตบ้านดับพอดีเลยครับอาจารย์!',
    replies: [
      {
        castId: 'ajarn-pae',
        line: 'ดับพอดีตอนส่งงานอีกแล้วนะ!',
        score: 7.0,
        scoreDelta: 5,
        pose: 'roast-laugh',
        provider: 'mock',
        fallback: false,
      },
    ],
    leadTtsAudioKey: null,
    detScore: 0,
    inputMultiplier: 1,
    aiScore: 710,
    stamp: 'cap',
    injectionDetected: false,
    matchedMustWords: [],
    hitBannedWords: ['ดับ'],
    snipedHits: [],
    challengeBonus: null,
  }

  await page.route('**/api/rooms/R428', (route) => route.fulfill({ status: 204 }))
  await page.route('**/api/rooms/R428/join', (route) =>
    route.fulfill({
      status: 200,
      json: {
        roomCode: 'R428',
        player: juror,
        playerToken: 'mock-player-token-for-online-e2e',
        snapshot,
      },
    }),
  )
  await page.route('**/api/rooms/R428/votes', (route) =>
    route.fulfill({
      status: 200,
      json: {
        phase: 'SHOWTIME',
        myPredictionSeat: null,
        myVoteBySeat: {},
        tallies: {},
        mySnipes: [],
        juryStandings: [],
        runoff: { needed: false, finalistSeats: [] },
      },
    }),
  )
  await page.route('**/api/rooms/R428/stream*', (route) => {
    const sse = [
      `event: room.snapshot\ndata: ${JSON.stringify({ type: 'room.snapshot', roomCode: 'R428', seq: 1, serverNow: now, snapshot })}\n\n`,
      `event: turn.scored\ndata: ${JSON.stringify({ type: 'turn.scored', roomCode: 'R428', seq: 2, serverNow: now + 50, result: turn })}\n\n`,
      `event: comment.posted\ndata: ${JSON.stringify({ type: 'comment.posted', roomCode: 'R428', seq: 3, serverNow: now + 80, displayName: 'มายด์', text: 'ข้ออ้างคลาสสิกมาก!' })}\n\n`,
    ].join('')
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
      body: sse,
    })
  })

  await page.goto('/j/R428?token=mock-player-token-for-online-e2e&lang=th')
  await expect(page.getByText('เวทีสด · โหมดออนไลน์')).toBeVisible()
  await expect(page.getByText('“เน็ตบ้านดับพอดีเลยครับอาจารย์!”')).toBeVisible()
  await expect(page.getByText('ดับพอดีตอนส่งงานอีกแล้วนะ!')).toBeVisible()
  await expect(page.getByText('หลุดคำต้องห้าม: ดับ')).toBeVisible()
  await expect(page.getByText('ข้ออ้างคลาสสิกมาก!')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
