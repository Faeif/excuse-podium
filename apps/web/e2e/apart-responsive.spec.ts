import type { Player, RoomSnapshot } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import events from '../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}

const first = events[0]
if (first?.type !== 'room.snapshot' || !('snapshot' in first)) throw new Error('missing fixture')
const scored = events.find(({ type }) => type === 'turn.scored')
if (!scored || !('result' in scored)) throw new Error('missing fixture')
const [BASE, RESULT] = [first.snapshot, scored.result]

const CODE = 'R327'
const STAGE = 'classroom-r301'
const HOST_ID = 'host-user'
const person = (id: string, seat: number, name: string, role: Player['role'] = 'defendant') =>
  ({ id, seat, role, displayName: name, connected: true, avatarId: 'avatar.x1-cat' }) as Player
const ME = person('p-me', 1, 'ปาล์ม')
const PLAYERS = [
  person(HOST_ID, 0, 'Host', 'host'),
  ME,
  person('p-bee', 2, 'บี'),
  person('p-ton', 3, 'ต้น'),
]

const shot = async (page: Page, name: string) => {
  const dir = process.env.SHOT_DIR
  if (!dir) return
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${dir}/apart-${name}-${test.info().project.name}.png` })
}

function room(phase: RoomSnapshot['phase'], over: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    ...BASE,
    phase,
    phaseEndsAt: phase === 'LOBBY' || phase === 'RESULTS' ? null : Date.now() + 40_000,
    serverNow: Date.now(),
    mode: 'online',
    players: PLAYERS,
    recordingWindow: null,
    recordingSeats: [],
    scores: [],
    door: { maxPeople: 6, isListed: false, isLocked: false },
    ...over,
  } as RoomSnapshot
}

async function enter(
  page: Page,
  snapshot: RoomSnapshot,
  { me = ME, isHost = false, later = '' } = {},
) {
  if (isHost) {
    await page.route('**/api/auth/get-session**', (route) =>
      route.fulfill({
        json: {
          session: { id: 's', userId: HOST_ID, expiresAt: '2099-01-01T00:00:00.000Z' },
          user: { id: HOST_ID, name: 'Host', email: 'host@example.com' },
        },
      }),
    )
  }
  await page.route(`**/api/rooms/${CODE}/join`, (route) =>
    route.fulfill({
      json: { roomCode: CODE, player: me, playerToken: 'fixture.player.token.of.phone', snapshot },
    }),
  )
  const opening = {
    type: 'room.snapshot',
    roomCode: CODE,
    seq: snapshot.seq,
    serverNow: Date.now(),
    snapshot,
  }
  await page.route(`**/api/rooms/${CODE}/stream**`, (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(opening)}\n\n${later}`,
    }),
  )
  await page.goto(`/j/${CODE}?lang=th&token=a.b.c`)
}

const isWide = () => ['host', 'projector'].includes(test.info().project.name)
const stage = (page: Page) => page.locator('[data-own-stage]')
const noSideways = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true)

test('the host sees who came, decides who else may, and starts from the same device', async ({
  page,
}) => {
  const asked: string[] = []
  for (const path of ['door', 'kick', 'phase']) {
    await page.route(`**/api/rooms/${CODE}/${path}`, (route) => {
      asked.push(`${path} ${route.request().postData()}`)
      return route.fulfill({ json: {} })
    })
  }
  await enter(page, room('LOBBY'), { isHost: true })
  await expect(page.getByRole('heading', { name: 'มาแล้ว 3 จาก 6 คน' })).toBeVisible()
  await expect(page.getByRole('img', { name: `QR Code สำหรับเข้าห้อง ${CODE}` })).toBeVisible()
  await expect(page.getByRole('list', { name: 'คนในห้อง' }).getByRole('listitem')).toHaveCount(3)
  await shot(page, 'lobby-host')
  await page.getByRole('button', { name: 'ใครก็ได้' }).click()
  await page.getByRole('button', { name: 'ล็อกห้อง ไม่รับคนเพิ่ม' }).click()
  await expect(page.getByRole('button', { name: '2', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'ให้ออก' }).first().click()
  await page.getByRole('button', { name: 'เริ่มเลย' }).click()
  await expect
    .poll(() => asked)
    .toEqual([
      'door {"isListed":true}',
      'door {"isLocked":true}',
      'kick {"playerId":"p-bee"}',
      'phase {"kind":"advance"}',
    ])
  await noSideways(page)
})

test('a guest waits for the host, and takes over when the host is gone', async ({ page }) => {
  await enter(page, room('LOBBY'))
  await expect(page.getByText('รอเจ้าของห้องกดเริ่ม')).toBeVisible()
  await expect(page.getByRole('button', { name: 'ให้ออก' })).toHaveCount(0)
  await page.unrouteAll()
  const players = PLAYERS.map((player) =>
    player.role === 'host' ? { ...player, connected: false } : player,
  )
  await enter(page, room('LOBBY', { players }))
  await expect(page.getByRole('button', { name: 'เริ่มเลย' })).toBeVisible()
})

test('the stage steps aside when there is something to do', async ({ page }) => {
  await enter(page, room('PREP'))
  await expect(page.locator('[data-goal]')).toBeVisible()
  if (isWide()) await expect(stage(page)).toBeVisible()
  else await expect(stage(page)).toBeHidden()
  await shot(page, 'prep')
  await page.locator('[data-goal]').click()
  await expect(page.locator('[data-goal]')).toHaveAttribute('aria-expanded', 'true')
  await shot(page, 'goal')
  await noSideways(page)
})

for (const phase of ['EYECATCH', 'TWIST', 'SABOTAGE', 'CHALLENGE'] as const) {
  test(`${phase} fits on one's own screen`, async ({ page }) => {
    await enter(page, room(phase))
    if (phase === 'EYECATCH' || phase === 'TWIST') {
      await expect(stage(page)).toBeVisible()
      await expect(page.getByRole('button', { name: 'ข้าม' })).toHaveCount(0)
    }
    await shot(page, phase.toLowerCase())
    await noSideways(page)
  })
}

test('everybody hears and sees the verdict on their own device', async ({ page }) => {
  const turn = { ...RESULT, roomCode: CODE, seat: 2 }
  const snapshot = room('SHOWTIME', { activeDefendantSeat: 2 })
  const verdict = {
    type: 'turn.scored',
    roomCode: CODE,
    seq: snapshot.seq + 1,
    serverNow: Date.now(),
    result: turn,
  }
  await enter(page, snapshot, {
    later: `event: turn.scored\ndata: ${JSON.stringify(verdict)}\n\n`,
  })
  await expect(stage(page)).toContainText('บี')
  await shot(page, 'verdict')
  await noSideways(page)
})

test('the results give every secret goal away', async ({ page }) => {
  const scores = PLAYERS.slice(1).map(({ id }, index) => ({
    playerId: id,
    aiScore: 500 + index * 120,
    crowdScore: 0,
    totalScore: 500 + index * 120,
    mysteryHidden: false,
    titles: [],
  }))
  await enter(page, room('RESULTS', { scores } as Partial<RoomSnapshot>), { isHost: true })
  const reveal = page.getByRole('region', { name: 'ภารกิจลับของทุกคน' })
  await expect(reveal.getByRole('listitem')).toHaveCount(3)
  await shot(page, 'results')
  await noSideways(page)
})

test('strangers find a room, the fullest first, or are told how to open one', async ({ page }) => {
  let rooms = [
    { code: 'NEAR', stageId: STAGE, locale: 'th', isPlaying: false, people: 5, maxPeople: 6 },
    { code: 'BUSY', stageId: 'dorm-night', locale: 'th', isPlaying: true, people: 3, maxPeople: 6 },
  ]
  await page.route('**/api/open-rooms', (route) => route.fulfill({ json: { rooms } }))
  await page.goto('/rooms?lang=th')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(2)
  await shot(page, 'open-rooms')
  await noSideways(page)
  await page.getByRole('button', { name: 'เล่นเลย' }).click()
  await expect(page).toHaveURL(/\/j\/NEAR/)
  rooms = []
  await page.goto('/rooms?lang=th')
  await expect(page.getByRole('heading', { name: 'ตอนนี้ยังไม่มีห้องว่าง' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'เลือกเรื่องแล้วเปิดห้อง' })).toBeVisible()
})

for (const phase of ['LOBBY', 'SHOWTIME'] as const) {
  test(`whoever is sent away in ${phase} is told so, and can look for another room`, async ({
    page,
  }) => {
    const gone = {
      type: 'player.left',
      roomCode: CODE,
      seq: BASE.seq + 1,
      serverNow: Date.now(),
      playerId: ME.id,
      reason: 'kicked',
    }
    await enter(page, room(phase), {
      later: `event: player.left\ndata: ${JSON.stringify(gone)}\n\n`,
    })
    await expect(page.getByRole('alert')).toHaveText('คุณถูกเชิญออกจากห้องนี้แล้ว')
    await expect(page.getByRole('link', { name: 'หาห้องเล่นกับคนอื่น' })).toHaveAttribute(
      'href',
      '/rooms',
    )
    await shot(page, `sent-away-${phase}`)
  })
}

test('why one cannot come in stands above the button, not on top of it', async ({ page }) => {
  await page.route(`**/api/rooms/${CODE}`, (route) => route.fulfill({ status: 204 }))
  await page.route(`**/api/rooms/${CODE}/join`, (route) =>
    route.fulfill({ status: 403, json: { error: 'ROOM_LOCKED' } }),
  )
  await page.goto(`/j/${CODE}?lang=th`)
  await page.getByLabel('ชื่อเล่นบนเวที').fill('มาสาย')
  const join = page.getByRole('button', { name: 'เข้าห้อง →' })
  await join.click()
  await expect(page.getByRole('alert')).toHaveText('เจ้าของห้องล็อกห้องไว้ ไม่รับคนเพิ่ม')
  await shot(page, 'locked-out')
  await join.click({ timeout: 3000 })
})
