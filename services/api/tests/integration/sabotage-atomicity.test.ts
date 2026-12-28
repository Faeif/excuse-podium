import { generateKeyPairSync } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createConnection } from 'node:net'
import { fileURLToPath } from 'node:url'
import { GameRules, RoomSnapshot, TurnRequest } from '@ep/contracts'
import { Hono } from 'hono'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import {
  DEADLINES_WAKE_KEY,
  DEADLINES_ZSET_KEY,
  RedisRoomStore,
  RoomPubSubHub,
  roomEventsChannel,
  roomKickedKey,
  roomSeqKey,
  roomStateKey,
} from '../../src/adapters/pubsub.ts'
import { RecordingUploadStorage } from '../../src/adapters/recordingUpload.ts'
import { createRedisClient, createRedisSubscriberClient } from '../../src/adapters/redis.ts'
import { createApp } from '../../src/app.ts'
import { signPlayerToken } from '../../src/domain/roomToken.ts'
import { parseApiEnv } from '../../src/lib/env.ts'
import { AppError } from '../../src/lib/errors.ts'
import { createLogger } from '../../src/lib/logger.ts'
import { registerRecordingRoutes } from '../../src/routes/recording.ts'

const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379'
const ROOM_TOKEN_SECRET = 't'.repeat(32)
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function randomRoomCode(): string {
  return Array.from(
    { length: 4 },
    () => ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)],
  ).join('')
}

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
const rulesPath = fileURLToPath(
  new URL('../../../../packages/scenarios/rules.json', import.meta.url),
)
const rules = GameRules.parse(JSON.parse(readFileSync(rulesPath, 'utf8')))

function makeSabotageSnapshot(code: string): RoomSnapshot {
  return RoomSnapshot.parse({
    code,
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase: 'SABOTAGE',
    seq: 1,
    serverNow: Date.now(),
    phaseEndsAt: Date.now() + rules.seconds.sabotage * 1000,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'Host', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'D1', connected: true },
      { id: 'jury-1', seat: 2, role: 'jury', displayName: 'J1', connected: true },
    ],
    activeDefendantSeat: 1,
    readyPlayerIds: [],
    believabilityPole: 0,
    sabotageCards: [],
    scores: [],
    episodeRun: null,
    rules,
  })
}

describe.runIf(shouldRun)('Sabotage Redis atomicity', () => {
  const roomCode = randomRoomCode()
  const logger = createLogger('silent')
  const pub = createRedisClient(REDIS_URL, logger)
  const sub = createRedisSubscriberClient(REDIS_URL, logger)
  const store = new RedisRoomStore(pub, logger)
  const hub = new RoomPubSubHub(pub, sub, logger)
  const env = parseApiEnv({
    NODE_ENV: 'test',
    APP_ORIGIN: 'http://localhost:5173',
    BETTER_AUTH_URL: 'http://localhost:5173',
    BETTER_AUTH_SECRET: 'a'.repeat(32),
    ROOM_TOKEN_SECRET,
    DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
    REDIS_URL,
    LLM_MODE: 'mock',
    VOICE_MODE: 'mock',
  })
  const app = createApp({
    env,
    logger,
    checkPostgres: async () => ({ ok: true, rttMs: 1 }),
    checkRedis: async () => ({ ok: true, rttMs: 1 }),
    authHandler: () => new Response('ok'),
    roomRealtime: {
      store,
      hub,
      roomTokenSecret: ROOM_TOKEN_SECRET,
      getHostSession: async () => null,
    },
  })

  beforeAll(async () => {
    await Promise.all([
      new Promise<void>((resolve, reject) => {
        if (pub.status === 'ready') return resolve()
        pub.once('ready', resolve)
        pub.once('error', reject)
      }),
      new Promise<void>((resolve, reject) => {
        if (sub.status === 'ready') return resolve()
        sub.once('ready', resolve)
        sub.once('error', reject)
      }),
    ])
  })
  afterAll(async () => {
    let cursor = '0'
    do {
      const [next, keys] = await pub.scan(
        cursor,
        'MATCH',
        `ep:room:${roomCode}:sab:*`,
        'COUNT',
        100,
      )
      cursor = next
      if (keys.length) await pub.del(...keys)
    } while (cursor !== '0')
    await pub.del(roomStateKey(roomCode), roomSeqKey(roomCode))
    await hub.close()
    await pub.quit()
  })

  test('accepts exactly the room rule under 20 parallel API posts', async () => {
    await pub.set(roomStateKey(roomCode), JSON.stringify(makeSabotageSnapshot(roomCode)), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'jury-1',
        seat: 2,
        role: 'jury',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        app.request(`/api/rooms/${roomCode}/sabotage`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-idempotency-key': `parallel-${index}`,
          },
          body: JSON.stringify({ kind: 'must', word: 'หมูกระทะ', targetSeat: 1 }),
        }),
      ),
    )

    expect(responses.filter((response) => response.status === 200)).toHaveLength(
      rules.limits.sabotagePerJuror,
    )
    for (const response of responses.filter((item) => item.status === 200)) {
      const body = await response.json()
      expect(RoomSnapshot.safeParse(body.snapshot).success).toBe(true)
      expect(body.snapshot.challengeSelections).toEqual([])
      expect(body.snapshot.recordingSeats).toEqual([])
    }
    expect(responses.filter((response) => response.status === 409)).toHaveLength(
      20 - rules.limits.sabotagePerJuror,
    )
    const saved = await store.getSnapshot(roomCode)
    expect(saved?.sabotageCards).toHaveLength(rules.limits.sabotagePerJuror)
    expect(new Set(saved?.sabotageCards.map((card) => card.id)).size).toBe(
      rules.limits.sabotagePerJuror,
    )
    expect(saved?.seq).toBe(1 + rules.limits.sabotagePerJuror)
  })

  test('throwing a card leaves the rest of the stored room untouched', async () => {
    const room = makeSabotageSnapshot(roomCode)
    await pub.set(roomStateKey(roomCode), JSON.stringify(room), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)

    const { snapshot } = await store.throwSabotage({
      roomCode,
      playerId: 'jury-1',
      actorSeat: 2,
      idempotencyKey: 'untouched',
      cardId: 'card-1',
      kind: 'must',
      word: '100% จริง',
      targetSeat: 1,
    })

    expect(snapshot?.sabotageCards.map(({ word }) => word)).toEqual(['100% จริง'])
    const stored = String(await pub.get(roomStateKey(roomCode)))
    const rest = (json: string) =>
      json.replace(/"(seq|serverNow)":\d+/g, '').replace(/"sabotageCards":\[.*?\]/, '')
    expect(rest(stored)).toBe(rest(JSON.stringify(room)))
  })

  test('the round moves on as soon as nobody can throw another card', async () => {
    const room = makeSabotageSnapshot(roomCode)
    const idle = { id: 'jury-2', seat: 3, role: 'jury' as const, displayName: 'J2' }
    const throwCard = async (cardId: string, idleConnected: boolean) => {
      const players = [...room.players, { ...idle, connected: idleConnected }]
      const sabotageCards = (await store.getSnapshot(roomCode))?.sabotageCards ?? []
      const state = { ...room, players, sabotageCards }
      await pub.set(roomStateKey(roomCode), JSON.stringify(state), 'EX', 300)
      const { snapshot } = await store.throwSabotage({
        roomCode,
        playerId: 'jury-1',
        actorSeat: 2,
        idempotencyKey: `last-card-${cardId}`,
        cardId,
        kind: 'must',
        word: 'หมูกระทะ',
        targetSeat: 1,
      })
      return snapshot?.phaseEndsAt ?? 0
    }
    room.rules.limits.sabotagePerDefendant = 3
    await pub.set(roomStateKey(roomCode), JSON.stringify(room), 'EX', 300)
    await pub.zrem(DEADLINES_ZSET_KEY, roomCode)
    await pub.del(DEADLINES_WAKE_KEY)

    expect(await throwCard('one', false)).toBe(room.phaseEndsAt)
    expect(await pub.zscore(DEADLINES_ZSET_KEY, roomCode)).toBeNull()
    expect(await pub.llen(DEADLINES_WAKE_KEY)).toBe(0)

    const endedAt = await throwCard('two', false)
    // Redis TIME in a local container can lead host Date.now() by a few ms; ensure deadline collapsed to now.
    expect(endedAt).toBeLessThan(room.phaseEndsAt ?? Number.POSITIVE_INFINITY)
    expect(Math.abs(endedAt - Date.now())).toBeLessThan(1000)
    expect(Number(await pub.zscore(DEADLINES_ZSET_KEY, roomCode))).toBe(endedAt)
    expect(await pub.llen(DEADLINES_WAKE_KEY)).toBe(1)

    room.sabotageRound += 1
    await pub.set(roomStateKey(roomCode), JSON.stringify(room), 'EX', 300)
    await throwCard('three', true)
    expect(await throwCard('four', true)).toBe(room.phaseEndsAt)
    await pub.zrem(DEADLINES_ZSET_KEY, roomCode)
  })

  test('uses room limits and rejects a paused phase', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.rules.limits.sabotagePerJuror = 1
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'jury-1',
        seat: 2,
        role: 'jury',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    const send = (key: string) =>
      app.request(`/api/rooms/${roomCode}/sabotage`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': key,
        },
        body: JSON.stringify({ kind: 'must', word: 'หมูกระทะ', targetSeat: 1 }),
      })
    expect((await send('room-limit-one')).status).toBe(200)
    expect((await send('room-limit-two')).status).toBe(409)
    const paused = makeSabotageSnapshot(roomCode)
    paused.phaseEndsAt = null
    await pub.set(roomStateKey(roomCode), JSON.stringify(paused), 'EX', 300)
    expect((await send('paused')).status).toBe(409)
    const expired = makeSabotageSnapshot(roomCode)
    expired.phaseEndsAt = Date.now() - 5000
    await pub.set(roomStateKey(roomCode), JSON.stringify(expired), 'EX', 300)
    expect((await send('expired')).status).toBe(409)
    expect((await store.getSnapshot(roomCode))?.sabotageCards).toHaveLength(0)
  })

  test('reassigns a full target to the next available defendant', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.players.push({
      id: 'def-2',
      seat: 3,
      role: 'defendant',
      displayName: 'D2',
      connected: true,
    })
    snapshot.rules.limits.sabotagePerDefendant = 1
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'jury-1',
        seat: 2,
        role: 'jury',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    const send = (key: string) =>
      app.request(`/api/rooms/${roomCode}/sabotage`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': key,
        },
        body: JSON.stringify({ kind: 'must', word: 'หมูกระทะ', targetSeat: 1 }),
      })
    expect((await send('reassign-one')).status).toBe(200)
    const response = await send('reassign-two')
    expect(response.status).toBe(200)
    const result = await response.json()
    expect(result.card.targetSeat).toBe(3)
    expect(result.reassigned).toBe(true)
  })

  test('speakers sabotage each other only when there is no audience', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    const speaker = (seat: number) => ({
      id: `def-${seat}`,
      seat,
      role: 'defendant' as const,
      displayName: `D${seat}`,
      connected: true,
    })
    const throwAt = async (targetSeat: number, audienceConnected: boolean) => {
      const jury = { ...speaker(3), id: 'jury-1', role: 'jury' as const }
      const players = [speaker(1), speaker(2), { ...jury, connected: audienceConnected }]
      await pub.set(roomStateKey(roomCode), JSON.stringify({ ...snapshot, players }), 'EX', 300)
      const exp = Math.floor(Date.now() / 1000) + 60
      const token = signPlayerToken(
        { roomCode, playerId: 'def-1', seat: 1, role: 'defendant', exp },
        ROOM_TOKEN_SECRET,
      )
      return app.request(`/api/rooms/${roomCode}/sabotage`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': `speaker-${targetSeat}-${audienceConnected}`,
        },
        body: JSON.stringify({ kind: 'must', word: 'หมูกระทะ', targetSeat }),
      })
    }

    expect((await throwAt(2, true)).status).toBe(403)
    expect((await throwAt(1, false)).status).toBe(400)
    const thrown = await throwAt(2, false)
    expect(thrown.status).toBe(200)
    expect((await thrown.json()).card).toMatchObject({ targetSeat: 2, thrownByPlayerId: 'def-1' })
  })

  test('replays the same action after deadline extension and rejects changed payload', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'jury-1',
        seat: 2,
        role: 'jury',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    const send = (targetSeat: number) =>
      app.request(`/api/rooms/${roomCode}/sabotage`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'stable-retry',
        },
        body: JSON.stringify({ kind: 'must', word: 'หมูกระทะ', targetSeat }),
      })
    const first = await send(1)
    expect(first.status).toBe(200)
    const original = await first.json()
    expect(await pub.ttl(`ep:room:${roomCode}:sab:idem`)).toBeGreaterThan(0)
    const saved = await store.getSnapshot(roomCode)
    if (!saved?.phaseEndsAt) throw new Error('expected active sabotage deadline')
    await pub.set(
      roomStateKey(roomCode),
      JSON.stringify({ ...saved, phaseEndsAt: saved.phaseEndsAt + 5000 }),
      'EX',
      300,
    )
    const retry = await send(1)
    expect(retry.status).toBe(200)
    expect(await retry.json()).toEqual(original)
    expect((await send(3)).status).toBe(409)
    expect((await store.getSnapshot(roomCode))?.sabotageCards).toHaveLength(1)
    const roundOne = await store.getSnapshot(roomCode)
    if (!roundOne) throw new Error('missing round')
    await pub.set(
      roomStateKey(roomCode),
      JSON.stringify({ ...roundOne, sabotageRound: roundOne.sabotageRound + 1, sabotageCards: [] }),
      'EX',
      300,
    )
    const nextRound = await send(1)
    expect(nextRound.status).toBe(200)
    const next = await nextRound.json()
    expect(next.card.id).not.toBe(original.card.id)
    expect(next.snapshot.sabotageCards).toHaveLength(1)
  })

  test('enforces quotas and publishes monotonic events for 20 posts by multiple jurors', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.players = [
      ...snapshot.players.filter((player) => player.role !== 'jury'),
      { id: 'def-2', seat: 3, role: 'defendant', displayName: 'D2', connected: true },
      ...Array.from({ length: 10 }, (_, index) => ({
        id: `multi-jury-${index}`,
        seat: index + 4,
        role: 'jury' as const,
        displayName: `J${index}`,
        connected: true,
      })),
    ]
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const channel = roomEventsChannel(roomCode)
    const events: Array<{
      seq: number
      card: { targetSeat: number; thrownByPlayerId: string }
      reassigned: boolean
    }> = []
    const onMessage = (receivedChannel: string, body: string) => {
      if (receivedChannel === channel) events.push(JSON.parse(body))
    }
    sub.on('message', onMessage)
    await sub.subscribe(channel)
    try {
      const responses = await Promise.all(
        Array.from({ length: 20 }, (_, index) => {
          const juror = Math.floor(index / 2)
          const token = signPlayerToken(
            {
              roomCode,
              playerId: `multi-jury-${juror}`,
              seat: juror + 4,
              role: 'jury',
              exp: Math.floor(Date.now() / 1000) + 60,
            },
            ROOM_TOKEN_SECRET,
          )
          return app.request(`/api/rooms/${roomCode}/sabotage`, {
            method: 'POST',
            headers: {
              authorization: `Bearer ${token}`,
              'content-type': 'application/json',
              'x-idempotency-key': `multi-${index}`,
            },
            body: JSON.stringify({ kind: 'banned', word: 'ลืม', targetSeat: 1 }),
          })
        }),
      )
      expect(responses.filter((response) => response.status === 200)).toHaveLength(4)
      expect(responses.filter((response) => response.status === 409)).toHaveLength(16)
      await vi.waitFor(() => expect(events).toHaveLength(4))
      expect(events.map((event) => event.seq)).toEqual([2, 3, 4, 5])
      expect(events.map((event) => event.card.targetSeat)).toEqual([1, 1, 3, 3])
      expect(events.map((event) => event.reassigned)).toEqual([false, false, true, true])
      expect(events.every((event) => event.card.thrownByPlayerId.startsWith('multi-jury-'))).toBe(
        true,
      )
      const saved = await store.getSnapshot(roomCode)
      expect(saved?.sabotageCards).toHaveLength(4)
      for (const player of snapshot.players.filter((candidate) => candidate.role === 'jury')) {
        expect(
          saved?.sabotageCards.filter((card) => card.thrownByPlayerId === player.id).length,
        ).toBeLessThanOrEqual(2)
      }
    } finally {
      sub.off('message', onMessage)
      await sub.unsubscribe(channel)
    }
  })

  test('rejects a revoked juror atomically', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'jury-1',
        seat: 2,
        role: 'jury',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    try {
      const send = () =>
        app.request(`/api/rooms/${roomCode}/sabotage`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-idempotency-key': 'revoked',
          },
          body: JSON.stringify({ kind: 'must', word: 'หมูกระทะ', targetSeat: 1 }),
        })
      expect((await send()).status).toBe(200)
      await pub.sadd(roomKickedKey(roomCode), 'jury-1')
      const response = await send()
      expect(response.status).toBe(401)
      expect((await store.getSnapshot(roomCode))?.seq).toBe(2)
    } finally {
      await pub.del(roomKickedKey(roomCode))
    }
  })

  test('scopes an identical action key to each juror', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.players.push({
      id: 'jury-2',
      seat: 3,
      role: 'jury',
      displayName: 'J2',
      connected: true,
    })
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const send = (playerId: string, seat: number) => {
      const token = signPlayerToken(
        { roomCode, playerId, seat, role: 'jury', exp: Math.floor(Date.now() / 1000) + 60 },
        ROOM_TOKEN_SECRET,
      )
      return app.request(`/api/rooms/${roomCode}/sabotage`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'same-action',
        },
        body: JSON.stringify({ kind: 'must', word: 'หมูกระทะ', targetSeat: 1 }),
      })
    }
    const first = await send('jury-1', 2)
    const second = await send('jury-2', 3)
    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    const saved = await store.getSnapshot(roomCode)
    expect(saved?.sabotageCards.map((card) => card.thrownByPlayerId)).toEqual(['jury-1', 'jury-2'])
  })

  test('uses one Redis command for a warmed mutation', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'jury-1',
        seat: 2,
        role: 'jury',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    const send = (key: string) =>
      app.request(`/api/rooms/${roomCode}/sabotage`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': key,
        },
        body: JSON.stringify({ kind: 'must', word: 'หมูกระทะ', targetSeat: 1 }),
      })
    expect((await send('warm-script')).status).toBe(200)
    const commands = vi.spyOn(pub, 'sendCommand')
    try {
      expect((await send('measured-script')).status).toBe(200)
      expect(commands.mock.calls.map(([command]) => command.name)).toEqual(['evalsha'])
    } finally {
      commands.mockRestore()
    }
  })

  test('stores a typed recording privately with the room mutation', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.phase = 'SHOWTIME'
    snapshot.recordingWindow = { id: 77, stage: 'finalizing', captureEndsAt: Date.now() }
    snapshot.phaseEndsAt = Date.now() + 60_000
    snapshot.recordingSeats = [{ seat: 1, status: 'recording' }]
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'def-1',
        seat: 1,
        role: 'defendant',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    const response = await app.request(`/api/rooms/${roomCode}/recording-status`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'private-text',
      },
      body: JSON.stringify({ recordingId: 77, status: 'typed', transcript: 'คำแก้ตัวของฉัน' }),
    })
    expect(response.status).toBe(200)
    const privateKey = `ep:room:${roomCode}:recording:77:1`
    expect(JSON.parse((await pub.get(privateKey)) ?? '{}')).toEqual({ transcript: 'คำแก้ตัวของฉัน' })
    expect(await pub.ttl(privateKey)).toBeGreaterThan(0)
    expect(await pub.get(roomStateKey(roomCode))).not.toContain('คำแก้ตัวของฉัน')
    const retry = await app.request(`/api/rooms/${roomCode}/recording-status`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'private-text',
      },
      body: JSON.stringify({ recordingId: 77, status: 'typed', transcript: 'ข้อความอื่น' }),
    })
    expect(retry.status).toBe(409)
    expect(JSON.parse((await pub.get(privateKey)) ?? '{}')).toEqual({ transcript: 'คำแก้ตัวของฉัน' })
    const current = await store.getSnapshot(roomCode)
    if (!current) throw new Error('missing snapshot')
    const event = {
      type: 'recording.status' as const,
      roomCode,
      seq: current.seq + 1,
      serverNow: Date.now(),
      seat: 1,
      status: 'typed' as const,
    }
    const stale = await store.commitTransition(
      0,
      current,
      event,
      current.phaseEndsAt,
      'stale-recording',
      {
        recordingId: 78,
        seat: 1,
        playerId: 'def-1',
        transcript: 'ข้อความเก่า',
      },
    )
    expect(stale.status).toBe('conflict')
    expect(await pub.get(`ep:room:${roomCode}:recording:78:1`)).toBeNull()
    await pub.del(privateKey)
  })

  test('local recording intent accepts only the matching player, size and actual uploaded object', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.phase = 'SHOWTIME'
    snapshot.recordingWindow = { id: 91, stage: 'finalizing', captureEndsAt: Date.now() }
    snapshot.phaseEndsAt = Date.now() + 30_000
    snapshot.recordingSeats = [{ seat: 1, status: 'recording' }]
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    const uploads = new RecordingUploadStorage(pub)
    const request = {
      roomCode,
      recordingId: 91,
      playerId: 'def-1',
      seat: 1,
      contentType: 'audio/webm',
      sizeBytes: 4,
    }
    const id = await uploads.create(request, 'upload-one')
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await uploads.create(request, 'upload-one')).toBe(id)
    expect(await uploads.create({ ...request, sizeBytes: 5 }, 'upload-one')).toBe('conflict')
    expect(await uploads.verify({ ...request, objectKey: id })).toBe(false)
    expect(await uploads.put(roomCode, id, 'jury-1', 1, 'audio/webm', Buffer.from('test'))).toBe(
      'invalid',
    )
    expect(await uploads.put(roomCode, id, 'def-1', 1, 'audio/webm', Buffer.from('bad'))).toBe(
      'invalid',
    )
    expect(await uploads.put(roomCode, id, 'def-1', 1, 'audio/webm', Buffer.from('test'))).toBe(
      'ok',
    )
    expect(await uploads.verify({ ...request, objectKey: id })).toBe(true)
    expect(await uploads.put(roomCode, id, 'def-1', 1, 'audio/webm', Buffer.from('diff'))).toBe(
      'conflict',
    )
    await pub.del(
      `ep:room:${roomCode}:recording-upload:intent:${id}`,
      `ep:room:${roomCode}:recording-upload:object:${id}`,
      `ep:room:${roomCode}:recording-upload:idem:91:1:upload-one`,
    )
  })

  test('two defendants create intents, upload local clips and commit statuses', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.players.push({
      id: 'def-2',
      seat: 3,
      role: 'defendant',
      displayName: 'D2',
      connected: true,
    })
    snapshot.phase = 'SHOWTIME'
    snapshot.recordingWindow = { id: 92, stage: 'finalizing', captureEndsAt: Date.now() }
    snapshot.phaseEndsAt = Date.now() + 30_000
    snapshot.recordingSeats = [
      { seat: 1, status: 'recording' },
      { seat: 3, status: 'recording' },
    ]
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const tokens = [
      signPlayerToken(
        {
          roomCode,
          playerId: 'def-1',
          seat: 1,
          role: 'defendant',
          exp: Math.floor(Date.now() / 1000) + 60,
        },
        ROOM_TOKEN_SECRET,
      ),
      signPlayerToken(
        {
          roomCode,
          playerId: 'def-2',
          seat: 3,
          role: 'defendant',
          exp: Math.floor(Date.now() / 1000) + 60,
        },
        ROOM_TOKEN_SECRET,
      ),
    ]
    const uploads = await Promise.all(
      tokens.map(async (token, index) => {
        const plan = await app.request(`/api/rooms/${roomCode}/recording-upload`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-idempotency-key': `seat-${index}`,
          },
          body: JSON.stringify({ recordingId: 92, contentType: 'audio/webm', sizeBytes: 4 }),
        })
        expect(plan.status).toBe(200)
        const { uploadId, putUrl } = await plan.json()
        const beforePut = await app.request(`/api/rooms/${roomCode}/recording-status`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-idempotency-key': `status-${index}`,
          },
          body: JSON.stringify({ recordingId: 92, status: 'uploaded', objectKey: uploadId }),
        })
        expect(beforePut.status).toBe(409)
        const put = await app.request(putUrl, {
          method: 'PUT',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'audio/webm' },
          body: 'test',
        })
        expect(put.status).toBe(204)
        const status = await app.request(`/api/rooms/${roomCode}/recording-status`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-idempotency-key': `status-${index}`,
          },
          body: JSON.stringify({ recordingId: 92, status: 'uploaded', objectKey: uploadId }),
        })
        expect(status.status).toBe(200)
        return uploadId as string
      }),
    )
    const saved = await store.getSnapshot(roomCode)
    expect(saved?.recordingSeats.map((item) => item.status)).toEqual(['uploaded', 'uploaded'])
    for (const id of uploads) expect(JSON.stringify(saved)).not.toContain(id)
    if (!saved) throw new Error('missing recording state')
    await pub.set(
      roomStateKey(roomCode),
      JSON.stringify({ ...saved, recordingWindow: null, phaseEndsAt: Date.now() + 30_000 }),
      'EX',
      300,
    )
    const retry = await app.request(`/api/rooms/${roomCode}/recording-status`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${tokens[0]}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'status-0',
      },
      body: JSON.stringify({ recordingId: 92, status: 'uploaded', objectKey: uploads[0] }),
    })
    expect(retry.status).toBe(200)
    for (const id of uploads)
      await pub.del(
        `ep:room:${roomCode}:recording-upload:intent:${id}`,
        `ep:room:${roomCode}:recording-upload:object:${id}`,
      )
    await pub.del(
      `ep:room:${roomCode}:recording-upload:idem:92:1:seat-0`,
      `ep:room:${roomCode}:recording-upload:idem:92:3:seat-1`,
    )
  })

  test('GCS upload requires verified metadata and stores the generation privately', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.phase = 'SHOWTIME'
    snapshot.recordingWindow = { id: 93, stage: 'finalizing', captureEndsAt: Date.now() }
    snapshot.phaseEndsAt = Date.now() + 30_000
    snapshot.recordingSeats = [{ seat: 1, status: 'recording' }]
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'def-1',
        seat: 1,
        role: 'defendant',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    })
    let reportedSize = '3'
    const fetchFn = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(null, {
          status: 200,
          headers: {
            'content-length': reportedSize,
            'content-type': 'audio/webm',
            'x-goog-generation': '12345',
          },
        }),
    )
    const testApp = new Hono<{ Variables: { requestId: string } }>()
    registerRecordingRoutes(testApp, {
      store,
      roomTokenSecret: ROOM_TOKEN_SECRET,
      gcsUpload: {
        bucket: 'test-bucket',
        signerEmail: 'test@example.test',
        privateKeyPem: privateKey,
        appOrigin: 'http://localhost:5173',
        nodeEnv: 'production',
        fetchFn,
      },
    })
    testApp.onError((error, c) =>
      error instanceof AppError
        ? c.json({ error: error.code }, error.status)
        : c.json({ error: 'INTERNAL_ERROR' }, 500),
    )
    const plan = await testApp.request(`/api/rooms/${roomCode}/recording-upload`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'gcs-plan',
      },
      body: JSON.stringify({ recordingId: 93, contentType: 'audio/webm', sizeBytes: 4 }),
    })
    expect(plan.status).toBe(200)
    const payload = await plan.json()
    expect(payload.storageMode).toBe('gcs-v4')
    expect(payload.headers['x-goog-if-generation-match']).toBe('0')
    const channel = roomEventsChannel(roomCode)
    const published: string[] = []
    const listener = (topic: string, body: string) => {
      if (topic === channel) published.push(body)
    }
    sub.on('message', listener)
    await sub.subscribe(channel)
    const submit = () =>
      testApp.request(`/api/rooms/${roomCode}/recording-status`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'gcs-status',
        },
        body: JSON.stringify({ recordingId: 93, status: 'uploaded', objectKey: payload.uploadId }),
      })
    expect((await submit()).status).toBe(409)
    reportedSize = '4'
    fetchFn.mockRejectedValueOnce(new Error('provider unavailable'))
    expect((await submit()).status).toBe(409)
    expect((await submit()).status).toBe(200)
    const privateKeyName = `ep:room:${roomCode}:recording:93:1`
    const stored = JSON.parse((await pub.get(privateKeyName)) ?? '{}')
    expect(stored).toMatchObject({
      uploadId: payload.uploadId,
      provider: 'gcs',
      generation: '12345',
    })
    expect(await pub.get(roomStateKey(roomCode))).not.toContain(payload.uploadId)
    await vi.waitFor(() => expect(published).toHaveLength(1))
    expect(published[0]).not.toContain(payload.uploadId)
    expect(published[0]).not.toContain(stored.objectKey)
    sub.off('message', listener)
    await sub.unsubscribe(channel)
    const turn = TurnRequest.parse(JSON.parse((await pub.lindex('ep:turns:queue', -1)) ?? '{}'))
    expect(turn).toMatchObject({ roomCode, audioClipKey: payload.uploadId, transcript: '' })
    expect(new URL(turn.audioClipUrl ?? '').pathname).toBe(`/test-bucket/${stored.objectKey}`)
    await pub.rpop('ep:turns:queue')
    expect(fetchFn).toHaveBeenCalledTimes(3)
    expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('HEAD')
    expect(fetchFn.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal)
    expect((await submit()).status).toBe(200)
    expect(fetchFn).toHaveBeenCalledTimes(3)
    await pub.del(
      privateKeyName,
      `ep:room:${roomCode}:recording-upload:intent:${payload.uploadId}`,
      `ep:room:${roomCode}:recording-upload:proof:${payload.uploadId}`,
      `ep:room:${roomCode}:recording-upload:idem:93:1:gcs-plan`,
    )
  })

  test('recording-level streams telemetry without bumping RoomSnapshot seq or conflicting with recording-status', async () => {
    const snapshot = makeSabotageSnapshot(roomCode)
    snapshot.phase = 'SHOWTIME'
    snapshot.recordingWindow = { id: 95, stage: 'capturing', captureEndsAt: Date.now() + 20_000 }
    snapshot.phaseEndsAt = Date.now() + 20_000
    snapshot.recordingSeats = [{ seat: 1, status: 'recording' }]
    await pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'def-1',
        seat: 1,
        role: 'defendant',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    const channel = roomEventsChannel(roomCode)
    const levelEvents: Array<{ type: string; seq: number; levels: number[] }> = []
    const onMessage = (topic: string, body: string) => {
      if (topic !== channel) return
      const parsed = JSON.parse(body)
      if (parsed.type === 'recording.level') levelEvents.push(parsed)
    }
    sub.on('message', onMessage)
    await sub.subscribe(channel)
    try {
      const res1 = await app.request(`/api/rooms/${roomCode}/recording-level`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'lvl-1',
        },
        body: JSON.stringify({ recordingId: 95, level: 72 }),
      })
      expect(res1.status).toBe(204)
      await vi.waitFor(() => expect(levelEvents).toHaveLength(1))
      expect(levelEvents[0]).toMatchObject({ type: 'recording.level', seq: 2, levels: [72] })
      // RoomSnapshot.seq must remain 1 (decoupled from high-frequency level ticks!)
      expect((await store.getSnapshot(roomCode))?.seq).toBe(1)

      // Immediate second tick within cooldown is throttled (204, no duplicate publish)
      const res2 = await app.request(`/api/rooms/${roomCode}/recording-level`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'lvl-2',
        },
        body: JSON.stringify({ recordingId: 95, level: 80 }),
      })
      expect(res2.status).toBe(204)

      // Local upload with parameterized MIME (`audio/webm; codecs=opus`) succeeds cleanly
      const plan = await app.request(`/api/rooms/${roomCode}/recording-upload`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'opus-plan',
        },
        body: JSON.stringify({
          recordingId: 95,
          contentType: 'audio/webm; codecs=opus',
          sizeBytes: 4,
        }),
      })
      expect(plan.status).toBe(200)
      const { uploadId, putUrl, headers } = await plan.json()
      expect(headers).toEqual({ 'Content-Type': 'audio/webm;codecs=opus' })
      const putRes = await app.request(putUrl, {
        method: 'PUT',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'audio/webm; codecs=opus' },
        body: 'opus',
      })
      expect(putRes.status).toBe(204)
      const statusRes = await app.request(`/api/rooms/${roomCode}/recording-status`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'opus-status',
        },
        body: JSON.stringify({ recordingId: 95, status: 'uploaded', objectKey: uploadId }),
      })
      expect(statusRes.status).toBe(200)
      expect((await store.getSnapshot(roomCode))?.seq).toBe(3)

      await pub.del(
        `ep:room:${roomCode}:recording:95:1`,
        `ep:room:${roomCode}:rec-level-cd:1`,
        `ep:room:${roomCode}:rec-levels:95:1`,
        `ep:room:${roomCode}:recording-upload:intent:${uploadId}`,
        `ep:room:${roomCode}:recording-upload:object:${uploadId}`,
        `ep:room:${roomCode}:recording-upload:idem:95:1:opus-plan`,
      )
    } finally {
      sub.off('message', onMessage)
      await sub.unsubscribe(channel)
    }
  })
})
