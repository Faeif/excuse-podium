import { randomUUID } from 'node:crypto'
import { createConnection } from 'node:net'
import { setTimeout } from 'node:timers/promises'
import { JoinRoomResponse, OpenRooms, RoomCode, type RoomSnapshot } from '@ep/contracts'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { OpenRoomIndex } from '../../src/adapters/openRooms.ts'
import { RedisRoomStore, RoomPubSubHub } from '../../src/adapters/pubsub.ts'
import { createRedisClient, createRedisSubscriberClient } from '../../src/adapters/redis.ts'
import { createApp } from '../../src/app.ts'
import { parseApiEnv } from '../../src/lib/env.ts'
import { createLogger } from '../../src/lib/logger.ts'

const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379'
const ROOM_TOKEN_SECRET = 't'.repeat(32)

function canReachRedis(): Promise<boolean> {
  const url = new URL(REDIS_URL)
  return new Promise((resolve) => {
    const socket = createConnection({
      host: url.hostname,
      port: Number(url.port || 6379),
      timeout: 300,
    })
    const finish = (reachable: boolean) => {
      socket.destroy()
      resolve(reachable)
    }
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

const shouldRun = process.env.REQUIRE_REDIS === '1' || (await canReachRedis())
const PRESENCE_SECONDS = 1

describe.runIf(shouldRun)('rooms for people apart', () => {
  const logger = createLogger('silent')
  const pub = createRedisClient(REDIS_URL, logger)
  const sub = createRedisSubscriberClient(REDIS_URL, logger)
  const store = new RedisRoomStore(pub, logger)
  const hub = new RoomPubSubHub(pub, sub, logger)
  const app = createApp({
    env: parseApiEnv({
      NODE_ENV: 'test',
      APP_ORIGIN: 'http://localhost:5173',
      BETTER_AUTH_URL: 'http://localhost:5173',
      BETTER_AUTH_SECRET: 'a'.repeat(32),
      ROOM_TOKEN_SECRET,
      DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
      REDIS_URL,
      LLM_MODE: 'mock',
      VOICE_MODE: 'mock',
    }),
    logger,
    checkPostgres: async () => ({ ok: true, rttMs: 1 }),
    checkRedis: async () => ({ ok: true, rttMs: 1 }),
    authHandler: () => new Response('ok'),
    roomRealtime: {
      store,
      hub,
      openRooms: new OpenRoomIndex(pub, PRESENCE_SECONDS),
      pingIntervalMs: 300,
      roomTokenSecret: ROOM_TOKEN_SECRET,
      getHostSession: async (req) => {
        const userId = req.headers.get('x-test-user')
        return userId ? { userId } : null
      },
    },
  })

  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  const asHost = { 'x-test-user': 'host-1' }
  const asPlayer = (token: string) => ({ authorization: `Bearer ${token}` })
  const openRoom = async (over: Record<string, unknown> = {}) => {
    const res = await post(
      '/api/rooms',
      { stageId: 'classroom-r301', mode: 'online', isListed: true, ...over },
      asHost,
    )
    expect(res.status).toBe(201)
    return ((await res.json()) as { snapshot: RoomSnapshot }).snapshot
  }
  const join = (code: string, displayName: string, deviceId: string = randomUUID()) =>
    post(`/api/rooms/${code}/join`, { displayName, preferredRole: 'defendant', deviceId })
  const joined = async (code: string, name: string, deviceId?: string) =>
    JoinRoomResponse.parse(await (await join(code, name, deviceId)).json())
  const listed = async (code: string) => {
    const res = await app.request('/api/open-rooms')
    return OpenRooms.parse(await res.json()).rooms.find((room) => room.code === code)
  }
  const errorOf = async (res: Response) => ((await res.json()) as { error: string }).error
  const lease = () => setTimeout(PRESENCE_SECONDS * 1000 + 100)
  const roomNow = async (code: string) => (await store.getSnapshot(code)) as RoomSnapshot

  beforeAll(async () => {
    await Promise.all(
      [pub, sub].map((redis) =>
        redis.status === 'ready' ? null : new Promise((ready) => redis.once('ready', ready)),
      ),
    )
  })
  afterAll(async () => {
    await Promise.all([pub.quit(), sub.quit()])
  })

  test('people apart all speak at once, up to six of them', async () => {
    const { rules, door } = await openRoom()
    expect(rules).toMatchObject({ turnOrder: 'together', defendantsPerRound: 6 })
    expect(door).toEqual({ maxPeople: 6, isListed: true, isLocked: false })
    expect((await openRoom({ maxPeople: 4 })).rules.defendantsPerRound).toBe(4)
  })

  test('strangers find a room until it is full, locked or taken off the list', async () => {
    const { code } = await openRoom({ maxPeople: 2 })
    expect(await listed(code)).toMatchObject({ people: 0, maxPeople: 2, isPlaying: false })
    await joined(code, 'Ann')
    const { playerToken } = await joined(code, 'Bob')
    expect(await listed(code)).toBeUndefined()
    expect(await errorOf(await join(code, 'Cat'))).toBe('ROOM_FULL')

    expect((await post(`/api/rooms/${code}/leave`, {}, asPlayer(playerToken))).status).toBe(204)
    expect(await listed(code)).toMatchObject({ people: 1 })
    expect((await post(`/api/rooms/${code}/door`, { isLocked: true }, asHost)).status).toBe(200)
    expect(await listed(code)).toBeUndefined()
    expect(await errorOf(await join(code, 'Cat'))).toBe('ROOM_LOCKED')

    await post(`/api/rooms/${code}/door`, { isLocked: false, isListed: false }, asHost)
    expect(await listed(code)).toBeUndefined()
    expect((await join(code, 'Cat')).status).toBe(201)
  })

  test('only the host may change the door', async () => {
    const { code } = await openRoom()
    const { playerToken } = await joined(code, 'Ann')
    const door = `/api/rooms/${code}/door`
    expect((await post(door, { isLocked: true })).status).toBe(401)
    expect((await post(door, { isLocked: true }, asPlayer(playerToken))).status).toBe(401)
    expect((await post(door, { isLocked: true }, { 'x-test-user': 'host-2' })).status).toBe(403)
    expect((await post(door, { maxPeople: 1 }, asHost)).status).toBe(400)
  })

  test('somebody sent away frees the chair and cannot come back from the same device', async () => {
    const { code } = await openRoom({ maxPeople: 2 })
    const deviceId = randomUUID()
    const { player, playerToken } = await joined(code, 'Rude', deviceId)
    const page = await app.request(`/api/rooms/${code}/stream`, { headers: asPlayer(playerToken) })
    const kick = await post(`/api/rooms/${code}/kick`, { playerId: player.id }, asHost)
    expect(kick.status).toBe(200)
    expect(await page.text()).toContain(`"playerId":"${player.id}","reason":"kicked"`)
    expect((await roomNow(code)).players.map(({ role }) => role)).toEqual(['host'])
    expect(await errorOf(await join(code, 'Nice now', deviceId))).toBe('ROOM_KICKED')
    const back = await post(`/api/rooms/${code}/join`, {}, asPlayer(playerToken))
    expect(await errorOf(back)).toBe('ROOM_KICKED')
    expect((await joined(code, 'New')).player).toMatchObject({
      role: 'defendant',
      seat: player.seat,
    })
  })

  test('kicking works while other people are coming in', async () => {
    const { code } = await openRoom()
    const { player } = await joined(code, 'Rude')
    const [kick, ...joins] = await Promise.all([
      post(`/api/rooms/${code}/kick`, { playerId: player.id }, asHost),
      ...['Ann', 'Bob', 'Cat'].map((name) => join(code, name)),
    ])
    expect(kick?.status).toBe(200)
    expect(joins.map(({ status }) => status)).toEqual([201, 201, 201])
    expect((await roomNow(code)).players.some(({ id }) => id === player.id)).toBe(false)
  })

  test('whoever stops saying they are here is gone, and a speaker can then start for the host', async () => {
    const { code } = await openRoom()
    const { player, playerToken } = await joined(code, 'Ann')
    const start = () => post(`/api/rooms/${code}/phase`, { kind: 'advance' }, asPlayer(playerToken))
    expect((await start()).status).toBe(403)

    const say = async (headers: Record<string, string>, streamId = randomUUID()) =>
      expect((await post(`/api/rooms/${code}/here`, { streamId }, headers)).status).toBe(204)
    const present = async () => (await roomNow(code)).players.map(({ connected }) => connected)
    await say(asHost)
    await say(asPlayer(playerToken))
    expect(await present()).toEqual([true, true])

    await lease()
    await say(asPlayer(playerToken))
    expect(await present()).toEqual([false, true])
    expect(await listed(code)).toBeUndefined()
    const close = await post(`/api/rooms/${code}/phase`, { kind: 'close' }, asPlayer(playerToken))
    expect(close.status).toBe(403)
    expect((await start()).status).toBe(200)

    await say(asHost)
    expect(await present()).toEqual([true, true])
    await lease()
    await say(asHost)
    expect(await present()).toEqual([true, false])
    await say(asPlayer(playerToken))
    expect((await roomNow(code)).players.find(({ id }) => id === player.id)?.connected).toBe(true)
    expect((await post(`/api/rooms/${code}/here`, { streamId: randomUUID() })).status).toBe(401)
  }, 20_000)

  test('a stream ends when its page stops reading it, whatever the hosting says', async () => {
    const { code } = await openRoom()
    const { playerToken } = await joined(code, 'Ann')
    const streamId = randomUUID()
    const page = await app.request(`/api/rooms/${code}/stream?stream=${streamId}`, {
      headers: asPlayer(playerToken),
    })
    let isOpen = true
    const reading = page.text().then(() => {
      isOpen = false
    })
    await post(`/api/rooms/${code}/here`, { streamId }, asPlayer(playerToken))
    await setTimeout(PRESENCE_SECONDS * 900)
    await post(`/api/rooms/${code}/here`, { streamId }, asPlayer(playerToken))
    await setTimeout(PRESENCE_SECONDS * 600)
    expect(isOpen).toBe(true)
    await reading
  }, 10_000)

  test('a room code from the list is a real code', async () => {
    const { code } = await openRoom()
    expect(RoomCode.parse((await listed(code))?.code)).toBe(code)
  })
})
