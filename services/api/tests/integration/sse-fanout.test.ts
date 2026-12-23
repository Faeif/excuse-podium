import { readFileSync } from 'node:fs'
import { createConnection } from 'node:net'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GameRules, JoinRoomResponse, type RoomSnapshot, SSEEvent } from '@ep/contracts'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import {
  DEADLINES_ZSET_KEY,
  RedisRoomStore,
  RoomPubSubHub,
  roomKickedKey,
  roomSeqKey,
  roomStateKey,
} from '../../src/adapters/pubsub.ts'
import { createRedisClient, createRedisSubscriberClient } from '../../src/adapters/redis.ts'
import { createApp } from '../../src/app.ts'
import { signPlayerToken, verifyPlayerToken } from '../../src/domain/roomToken.ts'
import { parseApiEnv } from '../../src/lib/env.ts'
import { createLogger } from '../../src/lib/logger.ts'

const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379'
const ROOM_TOKEN_SECRET = 't'.repeat(32)

function canReachRedis(urlStr: string): Promise<boolean> {
  const url = new URL(urlStr)
  const port = Number(url.port || 6379)
  const host = url.hostname || '127.0.0.1'
  return new Promise((resolveProbe) => {
    const socket = createConnection({ host, port, timeout: 300 })
    const done = (ok: boolean) => {
      socket.destroy()
      resolveProbe(ok)
    }
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
  })
}

const shouldRunRedisTests = process.env.REQUIRE_REDIS === '1' || (await canReachRedis(REDIS_URL))

const rulesPath = resolve(
  fileURLToPath(new URL('../../../../packages/scenarios/rules.json', import.meta.url)),
)
const rules = GameRules.parse(JSON.parse(readFileSync(rulesPath, 'utf8')))

function makeSnapshot(code: string, overrides: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    code,
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase: 'LOBBY',
    seq: 1,
    serverNow: Date.now(),
    phaseEndsAt: null,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บีม', connected: true },
      { id: 'jury-1', seat: 2, role: 'jury', displayName: 'มิ้นท์', connected: true },
    ],
    activeDefendantSeat: null,
    readyPlayerIds: [],
    sabotageRound: 0,
    challengeRound: 0,
    challengeSelections: [],
    believabilityPole: 0,
    sabotageCards: [],
    scores: [],
    episodeRun: null,
    rules,
    ...overrides,
    recordingSeats: overrides.recordingSeats ?? [],
  }
}

function makeInstance(pingIntervalMs = 200, burstWindowMs = 60) {
  const logger = createLogger('silent')
  const pub = createRedisClient(REDIS_URL, logger)
  const sub = createRedisSubscriberClient(REDIS_URL, logger)
  const store = new RedisRoomStore(pub, logger)
  const hub = new RoomPubSubHub(pub, sub, logger, burstWindowMs)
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
    authHandler: async () => Response.json({ session: null }),
    roomRealtime: {
      store,
      hub,
      roomTokenSecret: ROOM_TOKEN_SECRET,
      pingIntervalMs,
      getHostSession: async (req) => {
        const cookie = req.headers.get('cookie') ?? ''
        if (cookie.includes('host-session=ok')) return { userId: 'host-1' }
        if (cookie.includes('host-session=attacker')) return { userId: 'attacker-99' }
        return null
      },
    },
  })
  return {
    app,
    pub,
    sub,
    hub,
    store,
    close: async () => {
      await hub.close()
      await pub.quit().catch(() => undefined)
    },
  }
}

function waitReady(client: ReturnType<typeof createRedisClient>): Promise<void> {
  if (client.status === 'ready') return Promise.resolve()
  return new Promise((resolveReady, rejectReady) => {
    const timer = setTimeout(() => rejectReady(new Error('redis ready timeout')), 3_000)
    client.once('ready', () => {
      clearTimeout(timer)
      resolveReady()
    })
    client.once('error', (err) => {
      clearTimeout(timer)
      rejectReady(err)
    })
  })
}

async function readChunksUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  predicate: (acc: string) => boolean,
  timeoutMs = 3_000,
): Promise<string> {
  const decoder = new TextDecoder()
  let acc = ''
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const remaining = Math.max(10, deadline - Date.now())
    const result = await Promise.race([
      reader.read(),
      new Promise<{ done: true; value: undefined }>((resolveTimeout) =>
        setTimeout(() => resolveTimeout({ done: true, value: undefined }), remaining),
      ),
    ])
    if (result.value) {
      acc += decoder.decode(result.value, { stream: true })
      if (predicate(acc)) return acc
    }
    if (result.done) break
  }
  return acc
}

function parseSseDataEvents(raw: string): SSEEvent[] {
  const events: SSEEvent[] = []
  for (const block of raw.split('\n\n')) {
    const dataLine = block.split('\n').find((line) => line.startsWith('data: '))
    if (!dataLine) continue
    events.push(SSEEvent.parse(JSON.parse(dataLine.slice(6))))
  }
  return events
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function randomRoomCode(): string {
  let out = ''
  for (let i = 0; i < 4; i++) {
    out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)]
  }
  return out
}

describe.runIf(shouldRunRedisTests)('2-instance Hono SSE fan-out & Redis FSM integration', () => {
  const roomCode = randomRoomCode()
  let instanceA: ReturnType<typeof makeInstance>
  let instanceB: ReturnType<typeof makeInstance>

  beforeAll(async () => {
    instanceA = makeInstance(120, 50)
    instanceB = makeInstance(120, 50)
    await Promise.all([
      waitReady(instanceA.pub),
      waitReady(instanceA.sub),
      waitReady(instanceB.pub),
      waitReady(instanceB.sub),
    ])
    await instanceA.pub.ping()
  })

  afterAll(async () => {
    if (instanceA?.pub.status === 'ready') {
      await instanceA.pub.del(
        roomStateKey(roomCode),
        roomSeqKey(roomCode),
        roomKickedKey(roomCode),
        `ep:room:${roomCode}:idem:phase:start-round-1`,
        `ep:room:${roomCode}:idem:phase:retry-after-400`,
        `ep:room:${roomCode}:idem:phase:retry-after-409`,
      )
      await instanceA.pub.zrem(DEADLINES_ZSET_KEY, roomCode)
    }
    await instanceA?.close()
    await instanceB?.close()
  })

  test('the next round puts a waiting player on stage with a token for the new seat', async () => {
    const waiting = {
      id: 'jury-1',
      seat: 4,
      role: 'jury' as const,
      displayName: 'มิ้นท์',
      connected: true,
      wantsStage: true,
    }
    const base = makeSnapshot(roomCode, { phase: 'RESULTS' })
    const speakers = [1, 2, 3].map((seat) => ({
      ...waiting,
      id: `def-${seat}`,
      seat,
      role: 'defendant' as const,
      displayName: `จำเลย${seat}`,
    }))
    const [host] = base.players
    if (!host) throw new Error('missing host')
    const room = {
      ...base,
      players: [host, ...speakers, waiting],
      rules: { ...rules, defendantsPerRound: 3 },
      scores: [
        {
          playerId: 'def-1',
          aiScore: 700,
          crowdScore: 0,
          totalScore: 700,
          mysteryHidden: false,
          titles: [],
        },
      ],
    }
    await instanceA.pub.set(roomStateKey(roomCode), JSON.stringify(room), 'EX', 300)
    await instanceA.pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const oldToken = signPlayerToken(
      {
        roomCode,
        playerId: 'jury-1',
        seat: 4,
        role: 'jury',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    const stream = await instanceB.app.request(`/api/rooms/${roomCode}/stream?token=${oldToken}`)
    const reader = stream.body?.getReader()
    if (!reader) throw new Error('missing stream')
    await readChunksUntil(reader, (raw) => raw.includes('room.snapshot'))

    const advanced = await instanceA.app.request(`/api/rooms/${roomCode}/phase`, {
      method: 'POST',
      headers: {
        cookie: 'host-session=ok',
        origin: 'http://localhost:5173',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ kind: 'advance', targetPhase: 'LOBBY' }),
    })
    expect(advanced.status).toBe(200)
    const events = parseSseDataEvents(
      await readChunksUntil(reader, (raw) => /room\.snapshot[\s\S]*\n\n/.test(raw)),
    )
    await reader.cancel()
    const synced = events.find((event) => event.type === 'room.snapshot')
    if (synced?.type !== 'room.snapshot') throw new Error('phones never saw the new seats')
    expect(synced.snapshot.scores).toEqual([])
    expect(synced.snapshot.players.find((p) => p.id === 'jury-1')).toMatchObject({
      role: 'defendant',
      seat: 1,
    })

    const rejoined = await instanceB.app.request(`/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { authorization: `Bearer ${oldToken}` },
    })
    const result = JoinRoomResponse.parse(await rejoined.json())
    expect(verifyPlayerToken(result.playerToken, ROOM_TOKEN_SECRET)).toMatchObject({
      role: 'defendant',
      seat: 1,
    })
  })

  test('a comment sent to one server reaches a big screen on the other, once per wait', async () => {
    const code = randomRoomCode()
    await instanceA.pub.set(roomStateKey(code), JSON.stringify(makeSnapshot(code)), 'EX', 300)
    await instanceA.pub.set(roomSeqKey(code), '1', 'EX', 300)
    const exp = Math.floor(Date.now() / 1000) + 60
    const token = signPlayerToken(
      { roomCode: code, playerId: 'jury-1', seat: 2, role: 'jury', exp },
      ROOM_TOKEN_SECRET,
    )
    const stream = await instanceB.app.request(`/api/rooms/${code}/stream`, {
      headers: { cookie: 'host-session=ok' },
    })
    const reader = stream.body?.getReader()
    if (!reader) throw new Error('missing stream')
    await readChunksUntil(reader, (raw) => raw.includes('room.snapshot'))
    const send = (text: string) =>
      instanceA.app.request(`/api/rooms/${code}/comments`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      })

    const statuses = await Promise.all([send('แถเก่ง'), send('แถเก่ง'), send('แถเก่ง')])
    expect(statuses.map(({ status }) => status).sort()).toEqual([201, 429, 429])
    const [comment] = parseSseDataEvents(
      await readChunksUntil(reader, (raw) => /comment\.posted[\s\S]*\n\n/.test(raw)),
    ).filter(({ type }) => type === 'comment.posted')
    expect(comment).toMatchObject({ displayName: 'มิ้นท์', text: 'แถเก่ง' })
    expect(comment?.seq).toBeGreaterThan(1)
    await reader.cancel()
    await instanceA.pub.del(roomStateKey(code), roomSeqKey(code))
  })

  test('rejects a ready or challenge commit that reaches Redis after the server deadline', async () => {
    for (const phase of ['PREP', 'CHALLENGE'] as const) {
      const deadline = Date.now() - 1000
      const snapshot = makeSnapshot(roomCode, { phase, seq: 1, phaseEndsAt: deadline })
      await instanceA.pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
      await instanceA.pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
      const next = { ...snapshot, seq: 2 }
      const event: SSEEvent = {
        type: 'player.ready',
        roomCode,
        seq: 2,
        serverNow: deadline - 1,
        playerId: 'def-1',
        readyPlayerIds: ['def-1'],
      }
      const result = await instanceA.store.commitTransition(
        1,
        next,
        event,
        deadline,
        `guard-${phase}`,
        undefined,
        { phase, playerId: 'def-1', seat: 1 },
      )
      expect(result.status).toBe('deadline_expired')
      expect((await instanceA.store.getSnapshot(roomCode))?.seq).toBe(1)
    }
  })

  test('recording commit accepts the active capture and rejects its expired deadline', async () => {
    const deadline = Date.now() + 30_000
    const snapshot = makeSnapshot(roomCode, {
      phase: 'SHOWTIME',
      seq: 1,
      phaseEndsAt: deadline,
      recordingWindow: { id: 7, stage: 'finalizing', captureEndsAt: deadline - 1000 },
      recordingSeats: [{ seat: 1, status: 'recording' }],
    })
    const event: SSEEvent = {
      type: 'recording.status',
      roomCode,
      seq: 2,
      serverNow: Date.now(),
      seat: 1,
      status: 'failed',
    }
    const next = { ...snapshot, seq: 2, recordingSeats: [{ seat: 1, status: 'failed' as const }] }
    await instanceA.pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await instanceA.pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const guard = { phase: 'SHOWTIME' as const, playerId: 'def-1', seat: 1 }
    const before = await instanceA.store.commitTransition(
      1,
      next,
      event,
      deadline,
      null,
      undefined,
      guard,
    )
    expect(before.status).toBe('ok')
    const expired = { ...snapshot, phaseEndsAt: Date.now() - 1000 }
    await instanceA.pub.set(roomStateKey(roomCode), JSON.stringify(expired), 'EX', 300)
    await instanceA.pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const after = await instanceA.store.commitTransition(
      1,
      next,
      event,
      deadline,
      null,
      undefined,
      guard,
    )
    expect(after.status).toBe('deadline_expired')
  })

  test('host advance from Challenge auto-selects for connected defendants', async () => {
    const deadline = Date.now() + 30_000
    const snapshot = makeSnapshot(roomCode, {
      phase: 'CHALLENGE',
      seq: 1,
      phaseEndsAt: deadline,
      challengeRound: 1,
    })
    await instanceA.pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await instanceA.pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
    const channel = `ep:room:${roomCode}:events`
    const events: SSEEvent[] = []
    const listener = (topic: string, body: string) => {
      if (topic === channel) events.push(SSEEvent.parse(JSON.parse(body)))
    }
    instanceA.sub.on('message', listener)
    await instanceA.sub.subscribe(channel)
    const response = await instanceA.app.request(`/api/rooms/${roomCode}/phase`, {
      method: 'POST',
      headers: {
        cookie: 'host-session=ok',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        'x-idempotency-key': 'host-challenge-advance',
      },
      body: JSON.stringify({ kind: 'advance' }),
    })
    expect(response.status).toBe(200)
    const saved = await instanceA.store.getSnapshot(roomCode)
    expect(saved?.phase).toBe('PREP')
    expect(saved?.challengeSelections).toHaveLength(1)
    expect(saved?.challengeSelections[0]).toMatchObject({ seat: 1, autoPicked: true })
    await vi.waitFor(() => expect(events).toHaveLength(2))
    expect(events.map((event) => event.type)).toEqual(['phase.changed', 'challenge.picked'])
    expect(events.map((event) => event.seq)).toEqual([2, 3])
    expect(saved?.seq).toBe(3)
    instanceA.sub.off('message', listener)
    await instanceA.sub.unsubscribe(channel)
  })

  test('manual Challenge selection racing host advance commits one selection and monotonic events', async () => {
    const snapshot = makeSnapshot(roomCode, {
      phase: 'CHALLENGE',
      seq: 1,
      phaseEndsAt: Date.now() + 30_000,
      challengeRound: 5,
    })
    await instanceA.pub.set(roomStateKey(roomCode), JSON.stringify(snapshot), 'EX', 300)
    await instanceA.pub.set(roomSeqKey(roomCode), '1', 'EX', 300)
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
    const optionsResponse = await instanceA.app.request(
      `/api/rooms/${roomCode}/challenge/options`,
      { headers: { authorization: `Bearer ${token}` } },
    )
    expect(optionsResponse.status).toBe(200)
    const { options } = await optionsResponse.json()
    const channel = `ep:room:${roomCode}:events`
    const events: SSEEvent[] = []
    const listener = (topic: string, body: string) => {
      if (topic === channel) events.push(SSEEvent.parse(JSON.parse(body)))
    }
    instanceA.sub.on('message', listener)
    await instanceA.sub.subscribe(channel)
    try {
      const [pick, advance] = await Promise.all([
        instanceA.app.request(`/api/rooms/${roomCode}/challenge`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-idempotency-key': 'race-pick',
          },
          body: JSON.stringify({ challengeId: options[1].id }),
        }),
        instanceB.app.request(`/api/rooms/${roomCode}/phase`, {
          method: 'POST',
          headers: {
            cookie: 'host-session=ok',
            'sec-fetch-site': 'same-origin',
            'content-type': 'application/json',
            'x-idempotency-key': 'race-advance',
          },
          body: JSON.stringify({ kind: 'advance' }),
        }),
      ])
      expect(advance.status).toBe(200)
      expect([200, 409]).toContain(pick.status)
      const saved = await instanceA.store.getSnapshot(roomCode)
      expect(saved?.phase).toBe('PREP')
      expect(saved?.challengeSelections).toHaveLength(1)
      await vi.waitFor(() => expect(events).toHaveLength(2))
      expect(events.map((event) => event.seq)).toEqual([2, 3])
      expect(events.filter((event) => event.type === 'challenge.picked')).toHaveLength(1)
      expect(saved?.seq).toBe(3)
    } finally {
      instanceA.sub.off('message', listener)
      await instanceA.sub.unsubscribe(channel)
      await instanceA.pub.del(
        `ep:room:${roomCode}:idem:phase:race-advance`,
        `ep:room:${roomCode}:idem:challenge:def-1:5:race-pick`,
      )
    }
  })

  test('publishes on Instance A and delivers SSE with security headers, monotonic seq across bursts, and ready-skip on Instance B', async () => {
    const initial = makeSnapshot(roomCode, { phase: 'LOBBY', seq: 1 })
    await instanceA.pub.set(roomStateKey(roomCode), JSON.stringify(initial), 'EX', 300)
    await instanceA.pub.set(roomSeqKey(roomCode), '1', 'EX', 300)

    const defToken = signPlayerToken(
      {
        roomCode,
        playerId: 'def-1',
        seat: 1,
        role: 'defendant',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )

    // Connect SSE stream to Instance B using shared roomToken
    const abort = new AbortController()
    const streamRes = await instanceB.app.request(
      `/api/rooms/${roomCode}/stream?token=${defToken}`,
      { signal: abort.signal },
    )
    expect(streamRes.status).toBe(200)
    expect(streamRes.headers.get('content-type')).toContain('text/event-stream')
    expect(streamRes.headers.get('cache-control')).toBe('no-cache, no-transform')
    expect(streamRes.headers.get('x-accel-buffering')).toBe('no')
    // Hono v5 security headers preserved via c.newResponse()
    expect(streamRes.headers.get('x-content-type-options')).toBe('nosniff')
    expect(streamRes.headers.get('content-security-policy')).toBe("frame-ancestors 'none'")
    expect(streamRes.headers.get('x-request-id')).toBeTruthy()

    const reader = streamRes.body?.getReader()
    expect(reader).toBeDefined()
    if (!reader) return

    // 1. Immediate room.snapshot + :ping on Instance B
    const initialChunk = await readChunksUntil(
      reader,
      (acc) => acc.includes('event: room.snapshot') && acc.includes(':ping'),
    )
    const initialEvents = parseSseDataEvents(initialChunk)
    expect(initialEvents[0]?.type).toBe('room.snapshot')
    expect(initialChunk).toContain(':ping')

    // 2. Host advances LOBBY -> EYECATCH on Instance A (with idempotency key)
    const phaseReq = () =>
      instanceA.app.request(`/api/rooms/${roomCode}/phase`, {
        method: 'POST',
        headers: {
          cookie: 'host-session=ok',
          'sec-fetch-site': 'same-origin',
          'content-type': 'application/json',
          'x-idempotency-key': 'start-round-1',
        },
        body: JSON.stringify({ kind: 'advance' }),
      })
    const advanceRes = await phaseReq()
    expect(advanceRes.status).toBe(200)
    const dupRes = await phaseReq()
    expect(dupRes.status).toBe(200)
    expect((await dupRes.json()) as Record<string, unknown>).toMatchObject({ deduplicated: true })

    const phaseChunk = await readChunksUntil(reader, (acc) => acc.includes('event: phase.changed'))
    const phaseEvents = parseSseDataEvents(phaseChunk)
    expect(phaseEvents[0]).toMatchObject({
      type: 'phase.changed',
      roomCode,
      phase: 'EYECATCH',
      seq: 2,
    })

    // 3. Reaction burst allocates seq=3; next phase transition MUST allocate seq=4 (monotonic!)
    for (let i = 0; i < 5; i++) {
      instanceA.hub.enqueueReaction(roomCode, 'sticker.cap', -10)
    }
    const burstChunk = await readChunksUntil(reader, (acc) => acc.includes('event: reaction.burst'))
    const burstEvent = parseSseDataEvents(burstChunk).find((e) => e.type === 'reaction.burst')
    expect(burstEvent).toMatchObject({
      type: 'reaction.burst',
      stickerId: 'sticker.cap',
      count: 5,
      poleDelta: -50,
    })
    const burstSeq = burstEvent?.seq ?? 0
    expect(burstSeq).toBeGreaterThan(2)

    // Move to PREP -> seq MUST be strictly greater than burstSeq!
    const prepRes = await instanceA.app.request(`/api/rooms/${roomCode}/phase`, {
      method: 'POST',
      headers: {
        cookie: 'host-session=ok',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ kind: 'advance', targetPhase: 'PREP' }),
    })
    expect(prepRes.status).toBe(200)
    const prepBody = (await prepRes.json()) as { snapshot: { seq: number } }
    expect(prepBody.snapshot.seq).toBeGreaterThan(burstSeq)

    // Query-param token is REJECTED on POST /ready (Bearer header only)
    const queryReadyDenied = await instanceA.app.request(
      `/api/rooms/${roomCode}/ready?token=${defToken}`,
      { method: 'POST' },
    )
    expect(queryReadyDenied.status).toBe(401)

    // Bearer Ready-Skip from Instance A -> Instance B
    const readyRes = await instanceA.app.request(`/api/rooms/${roomCode}/ready`, {
      method: 'POST',
      headers: { authorization: `Bearer ${defToken}` },
    })
    expect(readyRes.status).toBe(200)
    const readyChunk = await readChunksUntil(reader, (acc) => acc.includes('"phase":"TWIST"'))
    const readyEvents = parseSseDataEvents(readyChunk)
    const skipEvent = readyEvents.find((e) => e.type === 'phase.changed' && e.phase === 'TWIST')
    expect(skipEvent).toMatchObject({ type: 'phase.changed', phase: 'TWIST' })

    abort.abort()
    await reader.cancel()
  })

  test('blocks IDOR host hijack, non-host stream bypass, and kicked-player tokens', async () => {
    const unauth = await instanceA.app.request(`/api/rooms/${roomCode}/stream`)
    expect(unauth.status).toBe(401)

    // Non-host Better Auth user CANNOT hijack /phase (403) or subscribe to /stream (401)
    const idorPhase = await instanceA.app.request(`/api/rooms/${roomCode}/phase`, {
      method: 'POST',
      headers: {
        cookie: 'host-session=attacker',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ kind: 'close' }),
    })
    expect(idorPhase.status).toBe(403)

    const idorStream = await instanceA.app.request(`/api/rooms/${roomCode}/stream`, {
      headers: { cookie: 'host-session=attacker' },
    })
    expect(idorStream.status).toBe(401)

    const kickedToken = signPlayerToken(
      {
        roomCode,
        playerId: 'troll-9',
        seat: 9,
        role: 'jury',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      ROOM_TOKEN_SECRET,
    )
    await instanceA.pub.sadd(roomKickedKey(roomCode), 'troll-9')
    const kickedRes = await instanceA.app.request(
      `/api/rooms/${roomCode}/stream?token=${kickedToken}`,
    )
    expect(kickedRes.status).toBe(401)
  })

  test('does not poison X-Idempotency-Key on 400 or 409 failures', async () => {
    const fresh = makeSnapshot(roomCode, { phase: 'LOBBY', seq: 1 })
    await instanceA.pub.set(roomStateKey(roomCode), JSON.stringify(fresh), 'EX', 300)
    await instanceA.pub.set(roomSeqKey(roomCode), '1', 'EX', 300)

    // 409 INVALID_PHASE (pause in untimed LOBBY) MUST NOT poison idempotency key!
    const failed409 = await instanceA.app.request(`/api/rooms/${roomCode}/phase`, {
      method: 'POST',
      headers: {
        cookie: 'host-session=ok',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        'x-idempotency-key': 'retry-after-409',
      },
      body: JSON.stringify({ kind: 'pause' }),
    })
    expect(failed409.status).toBe(409)

    // Retrying with same key on a valid advance commits cleanly
    const validRetry = await instanceA.app.request(`/api/rooms/${roomCode}/phase`, {
      method: 'POST',
      headers: {
        cookie: 'host-session=ok',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        'x-idempotency-key': 'retry-after-409',
      },
      body: JSON.stringify({ kind: 'advance' }),
    })
    expect(validRetry.status).toBe(200)
    expect((await validRetry.json()) as Record<string, unknown>).toMatchObject({
      snapshot: { phase: 'EYECATCH', seq: 2 },
    })
  })

  test('director notes are stored beside the room, and a reused code never inherits them', async () => {
    const code = 'K7MA'
    const notesKey = `ep:room:${code}:director-notes`
    await instanceA.pub.del(roomStateKey(code), roomSeqKey(code), notesKey)
    try {
      await instanceA.store.createRoom(makeSnapshot(code, { phase: 'LOBBY', seq: 1 }), 'ความลับ')
      expect(await instanceA.pub.get(notesKey)).toBe('ความลับ')
      expect(await instanceA.pub.get(roomStateKey(code))).not.toContain('ความลับ')

      await instanceA.pub.del(roomStateKey(code))
      await instanceA.store.createRoom(makeSnapshot(code, { phase: 'LOBBY', seq: 1 }))
      expect(await instanceA.pub.get(notesKey)).toBeNull()
    } finally {
      await instanceA.pub.del(roomStateKey(code), roomSeqKey(code), notesKey)
    }
  })

  test('CREATE_ROOM_LUA creates rooms atomically with NX and supports live POST /join over Redis', async () => {
    const newCode = 'K7M9'
    await instanceA.pub.del(roomStateKey(newCode), roomSeqKey(newCode))
    try {
      const snap = makeSnapshot(newCode, { phase: 'LOBBY', seq: 1 })
      const firstCreate = await instanceA.store.createRoom(snap)
      const dupCreate = await instanceA.store.createRoom(snap)
      expect(firstCreate).toBe(true)
      expect(dupCreate).toBe(false)

      const joinRes = await instanceA.app.request(`/api/rooms/${newCode}/join`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Mint',
          preferredRole: 'defendant',
          avatarId: 'avatar.f1-creator',
        }),
      })
      expect(joinRes.status).toBe(201)
      const joined = (await joinRes.json()) as {
        player: { displayName: string; role: string; avatarId?: string }
        snapshot: { seq: number }
      }
      expect(joined.player.displayName).toBe('Mint')
      expect(joined.player.role).toBe('defendant')
      expect(joined.player.avatarId).toBe('avatar.f1-creator')
      expect(joined.snapshot.seq).toBe(2)
    } finally {
      await instanceA.pub.del(roomStateKey(newCode), roomSeqKey(newCode))
    }
  })

  test('a whole class behind one Wi-Fi can scan, join and reload at the same moment', {
    timeout: 20_000,
  }, async () => {
    const code = 'K7N9'
    const classmates = Array.from({ length: 60 }, (_, index) => `Mint${index}`)
    await instanceA.pub.del(roomStateKey(code), roomSeqKey(code))
    const join = (index: number, init: RequestInit) =>
      (index % 2 ? instanceA : instanceB).app.request(`/api/rooms/${code}/join`, {
        method: 'POST',
        ...init,
      })
    try {
      await instanceA.store.createRoom(makeSnapshot(code, { phase: 'LOBBY', seq: 1 }))
      const joined = await Promise.all(
        classmates.map((displayName, index) =>
          join(index, {
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ displayName, preferredRole: 'jury' }),
          }),
        ),
      )
      expect(joined.filter((response) => response.status !== 201)).toHaveLength(0)
      const tokens = await Promise.all(
        joined.map(async (response) => JoinRoomResponse.parse(await response.json()).playerToken),
      )
      const seats = (await instanceA.store.getSnapshot(code))?.players.map(({ seat }) => seat)
      expect(new Set(seats).size).toBe(classmates.length + 3)

      const reloaded = await Promise.all(
        tokens.map((token, index) =>
          join(index, { headers: { authorization: `Bearer ${token}` } }),
        ),
      )
      expect(reloaded.filter((response) => response.status !== 200)).toHaveLength(0)
    } finally {
      await instanceA.pub.del(roomStateKey(code), roomSeqKey(code))
    }
  })
})
