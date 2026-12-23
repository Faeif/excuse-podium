import { readFileSync } from 'node:fs'
import { createConnection } from 'node:net'
import { fileURLToPath } from 'node:url'
import { computeRunoffDecision, GameRules, RoomSnapshot } from '@ep/contracts'
import { Hono } from 'hono'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  RedisRoomStore,
  RoomPubSubHub,
  roomEventsChannel,
  roomSeqKey,
  roomStateKey,
} from '../../src/adapters/pubsub.ts'
import { createRedisClient, createRedisSubscriberClient } from '../../src/adapters/redis.ts'
import { signPlayerToken } from '../../src/domain/roomToken.ts'
import { AppError } from '../../src/lib/errors.ts'
import { buildRankedResults } from '../../src/routes/results.ts'
import { registerVoteRoutes } from '../../src/routes/votes.ts'

const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379'
const ROOM_TOKEN_SECRET = 'g'.repeat(32)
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

function makeRoom(code: string, phase: RoomSnapshot['phase'], scores: RoomSnapshot['scores']) {
  const now = Date.now()
  return RoomSnapshot.parse({
    code,
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase,
    seq: 1,
    serverNow: now,
    phaseEndsAt: now + 30_000,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บอส', connected: true },
      { id: 'def-2', seat: 2, role: 'defendant', displayName: 'มายด์', connected: true },
      { id: 'bot-1', seat: 3, role: 'bot', displayName: 'Bot Nova', connected: true },
      { id: 'jury-1', seat: 4, role: 'jury', displayName: 'ปาล์ม', connected: true },
      { id: 'jury-2', seat: 5, role: 'jury', displayName: 'นัท', connected: true },
    ],
    activeDefendantSeat: phase === 'SHOWTIME' ? 1 : null,
    readyPlayerIds: [],
    sabotageRound: 1,
    challengeRound: 1,
    challengeSelections: [],
    recordingSeats: [],
    believabilityPole: 0,
    sabotageCards: [],
    scores,
    episodeRun: null,
    rules,
  })
}

describe.skipIf(!shouldRun)('GP-05 Redis atomic voting & dedupe integration', () => {
  const createdRooms: string[] = []
  let redis: ReturnType<typeof createRedisClient>
  let subscriber: ReturnType<typeof createRedisSubscriberClient>
  let store: RedisRoomStore
  let hub: RoomPubSubHub
  let app: Hono<{ Variables: { requestId: string } }>

  beforeAll(async () => {
    redis = createRedisClient(REDIS_URL)
    subscriber = createRedisSubscriberClient(REDIS_URL)
    await Promise.all([
      new Promise<void>((resolve, reject) => {
        if (redis.status === 'ready') return resolve()
        redis.once('ready', resolve)
        redis.once('error', reject)
      }),
      new Promise<void>((resolve, reject) => {
        if (subscriber.status === 'ready') return resolve()
        subscriber.once('ready', resolve)
        subscriber.once('error', reject)
      }),
    ])
    store = new RedisRoomStore(redis)
    hub = new RoomPubSubHub(redis, subscriber, undefined, 50)
    app = new Hono<{ Variables: { requestId: string } }>()
    app.onError((err, c) =>
      err instanceof AppError
        ? c.json({ error: err.code }, err.status)
        : c.json({ error: 'INTERNAL_ERROR' }, 500),
    )
    registerVoteRoutes(app, {
      store,
      hub,
      roomTokenSecret: ROOM_TOKEN_SECRET,
      getHostSession: async () => null,
    })
  })

  afterAll(async () => {
    for (const code of createdRooms) {
      const keys = await redis.keys(`ep:room:${code}:*`)
      if (keys.length > 0) await redis.del(...keys)
      await redis.del(roomStateKey(code), roomSeqKey(code))
    }
    await hub.close()
    await redis.quit().catch(() => undefined)
  })

  const tok = (
    roomCode: string,
    playerId: string,
    role: 'host' | 'defendant' | 'jury' | 'bot',
    seat: number,
  ) =>
    signPlayerToken(
      { roomCode, playerId, role, seat, exp: Math.floor(Date.now() / 1000) + 3600 },
      ROOM_TOKEN_SECRET,
    )

  test('deduplicates concurrent predict POSTs to exactly 1 vote', async () => {
    const code = randomRoomCode()
    createdRooms.push(code)
    await store.createRoom(makeRoom(code, 'PREP', []))
    const juryToken = tok(code, 'jury-1', 'jury', 4)

    const [a, b] = await Promise.all([
      app.request(`/api/rooms/${code}/predict`, {
        method: 'POST',
        headers: { authorization: `Bearer ${juryToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ targetSeat: 1 }),
      }),
      app.request(`/api/rooms/${code}/predict`, {
        method: 'POST',
        headers: { authorization: `Bearer ${juryToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ targetSeat: 2 }),
      }),
    ])
    const statuses = [a.status, b.status].sort((x, y) => x - y)
    expect(statuses).toEqual([200, 409])
    const conflictBody = await (a.status === 409 ? a : b).json()
    expect(conflictBody).toEqual({ error: 'ALREADY_VOTED' })
  })

  test('the audience moves the score and its runoff vote picks the winner', async () => {
    const code = randomRoomCode()
    createdRooms.push(code)
    const judged = (playerId: string, aiScore: number) => ({
      playerId,
      aiScore,
      crowdScore: 500,
      totalScore: Math.round(aiScore * 0.85 + 75),
      mysteryHidden: false,
      titles: [],
    })
    const scores = [judged('def-1', 700), judged('def-2', 690)]
    await store.createRoom(makeRoom(code, 'SHOWTIME', scores))
    const vote = (playerId: string, seat: number, target: number, choice: string) =>
      app.request(`/api/rooms/${code}/vote`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${tok(code, playerId, 'jury', seat)}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ seat: target, choice }),
      })

    const stored = String(await redis.get(roomStateKey(code)))
    expect((await vote('jury-1', 4, 1, 'saved')).status).toBe(200)
    const rest = (json: string) =>
      json.replace(/"(seq|serverNow)":\d+/g, '').replace(/"scores":\[.*?\}\]/, '')
    expect(rest(String(await redis.get(roomStateKey(code))))).toBe(rest(stored))
    const showtime = await store.getSnapshot(code)
    expect(showtime?.scores[0]).toMatchObject({ aiScore: 700, crowdScore: 600, totalScore: 685 })
    expect(showtime?.scores[1]).toEqual(scores[1])

    await redis.set(
      roomStateKey(code),
      JSON.stringify(makeRoom(code, 'RUNOFF', showtime?.scores ?? [])),
    )
    expect((await vote('jury-1', 4, 2, 'saved')).status).toBe(200)
    const settled = await store.getSnapshot(code)
    if (!settled) throw new Error('room expired')
    expect(buildRankedResults(settled)[0]).toMatchObject({ playerId: 'def-2' })
  })

  test('deduplicates concurrent SHOWTIME votes, emits vote.updated, and allows RUNOFF vote separately', async () => {
    const code = randomRoomCode()
    createdRooms.push(code)
    const scores = [
      {
        playerId: 'def-1',
        aiScore: 700,
        crowdScore: 700,
        totalScore: 700,
        mysteryHidden: false,
        titles: [],
      },
      {
        playerId: 'def-2',
        aiScore: 685,
        crowdScore: 685,
        totalScore: 685,
        mysteryHidden: false,
        titles: [],
      },
    ]
    await store.createRoom(makeRoom(code, 'SHOWTIME', scores))
    const jury1 = tok(code, 'jury-1', 'jury', 4)
    const bot1 = tok(code, 'bot-1', 'bot', 3)

    const receivedEvents: string[] = []
    await hub.subscribe(code, {
      write: (_evt, frame) => {
        receivedEvents.push(frame)
        return true
      },
      close: () => undefined,
    })

    // BOT blocked
    const botRes = await app.request(`/api/rooms/${code}/vote`, {
      method: 'POST',
      headers: { authorization: `Bearer ${bot1}`, 'content-type': 'application/json' },
      body: JSON.stringify({ seat: 1, choice: 'cap' }),
    })
    expect(botRes.status).toBe(403)

    // Wrong seat during active SHOWTIME turn -> INVALID_PHASE
    const wrongSeat = await app.request(`/api/rooms/${code}/vote`, {
      method: 'POST',
      headers: { authorization: `Bearer ${jury1}`, 'content-type': 'application/json' },
      body: JSON.stringify({ seat: 2, choice: 'cap' }),
    })
    expect(wrongSeat.status).toBe(409)
    expect(await wrongSeat.json()).toEqual({ error: 'INVALID_PHASE' })

    // Concurrent duplicate vote -> counted once!
    const [v1, v2] = await Promise.all([
      app.request(`/api/rooms/${code}/vote`, {
        method: 'POST',
        headers: { authorization: `Bearer ${jury1}`, 'content-type': 'application/json' },
        body: JSON.stringify({ seat: 1, choice: 'cap' }),
      }),
      app.request(`/api/rooms/${code}/vote`, {
        method: 'POST',
        headers: { authorization: `Bearer ${jury1}`, 'content-type': 'application/json' },
        body: JSON.stringify({ seat: 1, choice: 'saved' }),
      }),
    ])
    expect([v1.status, v2.status].sort((x, y) => x - y)).toEqual([200, 409])
    const okVote = await (v1.status === 200 ? v1 : v2).json()
    expect(okVote.capCount + okVote.savedCount).toBe(1)

    await new Promise((r) => setTimeout(r, 80))
    expect(receivedEvents.some((f) => f.includes('event: vote.updated'))).toBe(true)

    // Runoff trigger check using rules.scoring.runoffGap (30) -> gap is 15 -> needsRunoff = true
    const decision = computeRunoffDecision(
      [
        { seat: 1, score: 700 },
        { seat: 2, score: 685 },
      ],
      rules.scoring.runoffGap,
    )
    expect(decision.needsRunoff).toBe(true)

    // Move room to RUNOFF and confirm juror can cast a fresh runoff vote
    await redis.set(roomStateKey(code), JSON.stringify(makeRoom(code, 'RUNOFF', scores)))
    expect((await store.getVoteStatus(code, 'jury-1'))?.myVoteBySeat).toEqual({})
    const runoffVote = await app.request(`/api/rooms/${code}/vote`, {
      method: 'POST',
      headers: { authorization: `Bearer ${jury1}`, 'content-type': 'application/json' },
      body: JSON.stringify({ seat: 2, choice: 'saved' }),
    })
    expect(runoffVote.status).toBe(200)
    expect(await runoffVote.json()).toMatchObject({ phase: 'RUNOFF', seat: 2, savedCount: 1 })

    const repeat = await app.request(`/api/rooms/${code}/vote`, {
      method: 'POST',
      headers: { authorization: `Bearer ${jury1}`, 'content-type': 'application/json' },
      body: JSON.stringify({ seat: 1, choice: 'saved' }),
    })
    expect(repeat.status).toBe(409)
    expect(await repeat.json()).toEqual({ error: 'ALREADY_VOTED' })

    await redis.hset(`ep:room:${code}:predict:1:choices`, 'jury-1', '2')
    const voted = await store.getSnapshot(code)
    await redis.set(
      roomStateKey(code),
      JSON.stringify(makeRoom(code, 'RESULTS', voted?.scores ?? [])),
    )
    const result = await store.getVoteStatus(code, 'jury-1')
    expect(result?.juryStandings[0]).toMatchObject({ playerId: 'jury-1', predictCorrect: true })

    // Record snipe hit and verify jury standings via GET /votes
    await store.recordSnipeHits(code, [
      {
        thrownByPlayerId: 'jury-1',
        entry: { word: 'ลืม', targetSeat: 1, bonusPoints: rules.points.snipeBonus },
      },
    ])
    const statusRes = await app.request(`/api/rooms/${code}/votes`, {
      headers: { authorization: `Bearer ${jury1}` },
    })
    expect(statusRes.status).toBe(200)
    const status = (await statusRes.json()) as {
      mySnipes: Array<{ bonusPoints: number }>
      runoff: { needsRunoff: boolean }
    }
    expect(status.runoff.needsRunoff).toBe(true)
    expect(status.mySnipes).toHaveLength(1)
    expect(status.mySnipes[0]?.bonusPoints).toBe(rules.points.snipeBonus)
    expect(roomEventsChannel(code)).toContain(code)
  })
})
