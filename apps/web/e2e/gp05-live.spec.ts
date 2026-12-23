import { randomUUID } from 'node:crypto'
import { JoinRoomResponse, RoomCode, type RoomPhase, RoomSnapshot } from '@ep/contracts'
import { expect, test } from '@playwright/test'
import { getRoomTokenStorageKey } from '../src/features/phone-join/PhoneJoinView.tsx'

test('live jurors retain one runoff ballot and see the winner after reconnect', async ({
  browser,
  page,
  baseURL,
}) => {
  const redisUrl = process.env.GP05_REDIS_URL
  test.skip(!redisUrl, 'requires isolated local API, PostgreSQL and Redis')
  if (
    !baseURL ||
    !redisUrl ||
    ![baseURL, redisUrl].every((url) => ['127.0.0.1', 'localhost'].includes(new URL(url).hostname))
  )
    throw new Error('Local services required')
  const { createRedisClient } = await import('../../../services/api/src/adapters/redis.ts')
  const redis = createRedisClient(redisUrl)
  const headers = { origin: baseURL }
  const host = page.request
  const auth = await host.post('/api/auth/sign-up/email', {
    headers,
    data: { name: 'Host', email: `${randomUUID()}@example.test`, password: randomUUID() },
  })
  expect(auth.ok()).toBeTruthy()
  const created = await host.post('/api/rooms', { headers, data: { stageId: 'classroom-r301' } })
  const code = RoomCode.parse((await created.json()).roomCode)
  const key = `ep:room:${code}`
  const join = async (displayName: string, preferredRole: string) => {
    const r = await host.post(`/api/rooms/${code}/join`, {
      headers,
      data: { displayName, preferredRole },
    })
    return JoinRoomResponse.parse(await r.json())
  }
  const phones = await Promise.all([
    browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext({ viewport: { width: 390, height: 844 } }),
  ])
  try {
    const defendants = [await join('บอส', 'defendant'), await join('มายด์', 'defendant')]
    const scores = defendants.map(({ player }, index) => ({
      playerId: player.id,
      aiScore: 700 - index,
      crowdScore: 700,
      totalScore: 700 - index,
      mysteryHidden: false,
      titles: [],
    }))
    const jurors = await Promise.all(
      phones.map(async (ctx, index) => {
        const { playerToken } = await join(`Jury ${index}`, 'jury')
        await ctx.addInitScript(({ key, token }) => sessionStorage.setItem(key, token), {
          key: getRoomTokenStorageKey(code),
          token: playerToken,
        })
        return ctx.newPage()
      }),
    )
    // Drive the clock and score inputs only. Votes, reconnects and SSE run through the API.
    async function phase(phase: RoomPhase) {
      const raw = await redis.get(`${key}:state`)
      if (!raw) throw new Error('Room expired')
      const seq = await redis.incr(`${key}:seq`)
      const serverNow = Date.now()
      const snapshot = RoomSnapshot.parse({
        ...JSON.parse(raw),
        phase,
        seq,
        serverNow,
        phaseEndsAt: serverNow + 60000,
        sabotageRound: 1,
        scores,
        activeDefendantSeat: phase === 'SHOWTIME' ? defendants[0].player.seat : null,
      })
      await redis.set(`${key}:state`, JSON.stringify(snapshot), 'KEEPTTL')
      await redis.publish(
        `${key}:events`,
        JSON.stringify({ type: 'room.snapshot', roomCode: code, seq, serverNow, snapshot }),
      )
    }
    await phase('SABOTAGE')
    await page.goto(`/room/${code}`)
    for (const phone of jurors) {
      await phone.goto(`/j/${code}`)
      const card = phone.waitForResponse(
        (r) => r.request().method() === 'POST' && r.url().includes('/sabotage'),
      )
      await phone.getByRole('button', { name: 'โยนการ์ด' }).click()
      expect((await card).ok()).toBeTruthy()
    }
    await phase('PREP')
    for (const phone of jurors) {
      await phone.getByRole('button', { name: /มายด์/ }).click()
      await phone.getByRole('button', { name: /ยืนยันคำทาย/ }).click()
      await expect(phone.getByText(/ทายแล้ว:/)).toBeVisible()
    }
    await phase('SHOWTIME')
    for (const phone of jurors) {
      await phone.getByRole('button', { name: /CAP!.*แถไม่เนียน/ }).click()
      await expect(phone.getByText(/คุณโหวต CAP!/)).toBeVisible()
    }
    await jurors[0].getByRole('button', { name: 'เดือด!' }).click()
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '49')
    await phase('RUNOFF')
    for (const phone of jurors) {
      await phone.getByRole('button', { name: /เชียร์ มายด์/ }).click()
      await expect(phone.getByText(/โหวตชี้ขาดให้ มายด์ แล้ว/)).toBeVisible()
    }
    await jurors[0].reload()
    await expect(jurors[0].getByText(/โหวตชี้ขาดให้ มายด์ แล้ว/)).toBeVisible()
    await phase('RESULTS')
    for (const phone of jurors) await expect(phone.getByText(/โบนัสรวม \+600/)).toBeVisible()
  } finally {
    await Promise.all(phones.map((ctx) => ctx.close()))
    await redis.quit()
  }
})
