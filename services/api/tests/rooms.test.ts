import {
  CreatedStory,
  CustomEpisode,
  partyStory,
  type RoomSnapshot,
  type SSEEvent,
} from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import type {
  CommitTransitionResult,
  RedisRoomStore,
  RoomPubSubHub,
} from '../src/adapters/pubsub.ts'
import { createApp } from '../src/app.ts'
import { containsBlockedDisplayName, prepareDisplayName } from '../src/domain/displayName.ts'
import { generateRoomCode, verifyPlayerToken } from '../src/domain/roomToken.ts'
import { roomSituationIds } from '../src/domain/situations.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { createLogger } from '../src/lib/logger.ts'
import { registerRoomRoutes } from '../src/routes/rooms.ts'

const TEST_SECRET = 'test-room-token-secret-at-least-32-chars!!'

class FakeRoomStore {
  private readonly rooms = new Map<string, RoomSnapshot>()
  private readonly kicked = new Map<string, Set<string>>()
  public readonly events: SSEEvent[] = []

  public readonly directorNotes: (string | undefined)[] = []

  async createRoom(snapshot: RoomSnapshot, directorNotes?: string): Promise<boolean> {
    if (this.rooms.has(snapshot.code)) return false
    this.directorNotes.push(directorNotes)
    this.rooms.set(snapshot.code, snapshot)
    return true
  }

  async getSnapshot(code: string): Promise<RoomSnapshot | null> {
    return this.rooms.get(code) ?? null
  }

  async commitTransition(
    expectedSeq: number,
    next: RoomSnapshot,
    event: SSEEvent,
  ): Promise<CommitTransitionResult> {
    const cur = this.rooms.get(next.code)
    if (!cur) return { status: 'not_found' }
    if (cur.seq !== expectedSeq) return { status: 'conflict' }
    const seq = expectedSeq + 1
    const saved: RoomSnapshot = { ...next, seq }
    const savedEvent: SSEEvent = { ...event, seq }
    this.rooms.set(next.code, saved)
    this.events.push(savedEvent)
    return { status: 'ok', snapshot: saved, event: savedEvent }
  }

  async isPlayerKicked(code: string, playerId: string): Promise<boolean> {
    return this.kicked.get(code)?.has(playerId) ?? false
  }

  close(code: string): void {
    const cur = this.rooms.get(code)
    if (cur) this.rooms.set(code, { ...cur, phase: 'CLOSED' })
  }

  kick(code: string, playerId: string): void {
    const set = this.kicked.get(code) ?? new Set<string>()
    set.add(playerId)
    this.kicked.set(code, set)
  }

  disconnect(code: string, playerId: string): void {
    const cur = this.rooms.get(code)
    if (!cur) return
    this.rooms.set(code, {
      ...cur,
      players: cur.players.map((p) => (p.id === playerId ? { ...p, connected: false } : p)),
    })
  }
}

function makeTestApp(opts?: {
  authedUserId?: string | null
  maxPlayersPerRoom?: number
  joinRateLimitPerMin?: number
}) {
  const store = new FakeRoomStore()
  const env = parseApiEnv({
    DATABASE_URL: 'postgres://ep:ep@localhost:5432/ep',
    REDIS_URL: 'redis://localhost:6379',
    BETTER_AUTH_SECRET: 'test-better-auth-secret-32-chars-minimum!!',
    ROOM_TOKEN_SECRET: TEST_SECRET,
    APP_ORIGIN: 'http://localhost:5173',
    BETTER_AUTH_URL: 'http://localhost:8080',
  })

  if (opts?.maxPlayersPerRoom !== undefined || opts?.joinRateLimitPerMin !== undefined) {
    const app = new Hono<{ Variables: { requestId: string } }>()
    registerRoomRoutes(app, {
      store: store as unknown as RedisRoomStore,
      roomTokenSecret: TEST_SECRET,
      getHostSession: async () =>
        opts?.authedUserId === null ? null : { userId: opts?.authedUserId ?? 'host_1' },
      maxPlayersPerRoom: opts?.maxPlayersPerRoom,
      joinRateLimitPerMin: opts?.joinRateLimitPerMin,
    })
    app.onError((err, c) =>
      err instanceof AppError
        ? c.json({ error: err.code }, err.status)
        : c.json({ error: 'INTERNAL_ERROR' }, 500),
    )
    return { app, store }
  }

  const app = createApp({
    env,
    logger: createLogger('silent'),
    checkPostgres: async () => ({ ok: true, rttMs: 1 }),
    checkRedis: async () => ({ ok: true, rttMs: 1 }),
    authHandler: () => new Response('ok'),
    roomRealtime: {
      store: store as unknown as RedisRoomStore,
      hub: {} as unknown as RoomPubSubHub,
      roomTokenSecret: TEST_SECRET,
      getHostSession: async () =>
        opts?.authedUserId === null ? null : { userId: opts?.authedUserId ?? 'host_1' },
    },
  })
  return { app, store }
}

describe('Room code & displayName domain helpers', () => {
  test('generateRoomCode excludes ambiguous O/0/I/1 characters', () => {
    for (let i = 0; i < 40; i++) {
      const code = generateRoomCode()
      expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/)
      expect(code).not.toMatch(/[O0I1]/)
    }
  })

  test('prepareDisplayName strips invisible chars, blocks profanity/URLs, and auto-suffixes duplicates', () => {
    const clean = prepareDisplayName('  บีม\u200B  ', [])
    expect(clean).toEqual({ ok: true, displayName: 'บีม' })

    const dup = prepareDisplayName('บีม', ['บีม'])
    expect(dup).toEqual({ ok: true, displayName: 'บีม #2' })

    const dup3 = prepareDisplayName('บีม', ['บีม', 'บีม #2'])
    expect(dup3).toEqual({ ok: true, displayName: 'บีม #3' })

    expect(containsBlockedDisplayName('https://spam.io')).toBe(true)
    expect(prepareDisplayName('fuckboy', [])).toEqual({ ok: false, code: 'BAD_REQUEST' })
  })
})

describe('POST /api/rooms & POST /api/rooms/:code/join', () => {
  test('rejects unauthenticated room creation with 401', async () => {
    const { app } = makeTestApp({ authedUserId: null })
    const res = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stageId: 'classroom-r301', locale: 'th', mode: 'party' }),
    })
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'UNAUTHORIZED' })
  })

  test('a room can play a published player-made episode without leaking its secrets', async () => {
    const shareSlug = '6f1c2b34-8d5e-4a7b-9c0d-1e2f3a4b5c6d'
    const episode = CustomEpisode.parse({
      id: 'made-cake',
      backdrop: 'backdrop.dorm-night',
      cast: [{ id: 'cast-1', role: 'lead', asset: 'avatar.x1-cat' }],
      situations: ['s1'],
      storyBoard: [{ id: 'end', kind: 'ending', nextBlockIds: [] }],
      shareSlug,
      status: 'published',
      format: 'party',
      hiddenLore: 'แมวเป็นคนทำ',
      text: {
        locale: 'th',
        title: 'ใครกินเค้ก',
        tagline: 'มีรอยเท้าแมว',
        situation: 'คุณยืนอยู่หน้าเค้กที่หายไปครึ่งก้อน',
        cast: { 'cast-1': { name: 'ส้ม', bio: 'ทำหน้าไม่รู้เรื่อง' } },
        blockTitles: { end: 'แมวสารภาพ' },
      },
    })
    const store = new FakeRoomStore()
    const app = new Hono<{ Variables: { requestId: string } }>()
    registerRoomRoutes(app, {
      store: store as unknown as RedisRoomStore,
      roomTokenSecret: TEST_SECRET,
      getHostSession: async () => ({ userId: 'host_1' }),
      findEpisode: async (slug) => (slug === shareSlug ? episode : null),
    })
    app.onError((err, c) =>
      err instanceof AppError ? c.json({ error: err.code }, err.status) : c.json({}, 500),
    )
    const create = (stageId: string) =>
      app.request('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ stageId }),
      })

    const response = await create(shareSlug)
    expect(response.status).toBe(201)
    const sent = await response.text()
    expect(sent).toContain('ใครกินเค้ก')
    expect(sent).not.toContain('แมวเป็นคนทำ')
    expect(sent).not.toContain('แมวสารภาพ')
    expect(store.directorNotes).toEqual(['แมวเป็นคนทำ'])
    expect((await create('no-such-episode')).status).toBe(400)
  })

  test('a room can play a story somebody made for one player', async () => {
    const slug = '6f1c2b34-8d5e-4a7b-9c0d-1e2f3a4b5c6e'
    const ask = {
      kind: 'ask' as const,
      prompt: 'ใครกินเค้ก',
      options: [{ id: 'cat', label: 'แมวกิน', next: 'finish' }],
    }
    const story = CreatedStory.parse({
      locale: 'th',
      title: 'เค้กหาย',
      tagline: 'แมวเป็นพยาน',
      cast: [
        {
          id: 'mom',
          name: 'แม่',
          portrait: 'avatar.f2-cafe',
          about: 'ดุแต่ใจอ่อน',
          secret: 'แม่กินเอง',
        },
      ],
      meters: [],
      scenes: [
        {
          id: 'kitchen',
          name: 'ครัว',
          backdrop: 'backdrop.dorm-night',
          lines: [{ who: 'mom', say: 'เค้กหาย' }],
          after: ask,
        },
      ],
      endings: [{ id: 'end', title: 'จบ', text: 'ล้างจาน', tone: 'bad' }],
    })
    const store = new FakeRoomStore()
    const app = new Hono<{ Variables: { requestId: string } }>()
    registerRoomRoutes(app, {
      store: store as unknown as RedisRoomStore,
      roomTokenSecret: TEST_SECRET,
      getHostSession: async () => ({ userId: 'host_1' }),
      findStory: async (asked) => (asked === slug ? partyStory(slug, story) : null),
    })
    const response = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stageId: slug }),
    })
    expect(response.status).toBe(201)
    const sent = await response.text()
    expect(sent).not.toContain('แม่กินเอง')
    expect(store.directorNotes).toEqual(['แม่: แม่กินเอง'])
    const { snapshot } = JSON.parse(sent) as { snapshot: RoomSnapshot }
    expect(snapshot.customEpisode?.roundSituations).toEqual(['ใครกินเค้ก'])
  })

  test('a catalogue story opens as a room in the language the host chose', async () => {
    const { app } = makeTestApp()
    const create = (locale: string) =>
      app.request('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ stageId: 's01-summoned-rider-hero', locale, mode: 'party' }),
      })
    const response = await create('en')
    expect(response.status).toBe(201)
    const sent = await response.text()
    const { snapshot } = JSON.parse(sent) as { snapshot: RoomSnapshot }
    expect(snapshot.customEpisode?.text.cast['king-rachan']?.name).toBe('King Rachan XIII')
    expect(roomSituationIds(snapshot)).toEqual(['s1', 's2', 's3', 's4'])
    expect(sent).not.toContain('perfect alibi')
    expect(await (await create('th')).text()).toContain('ราชาราชันย์ที่สิบสาม')
  })

  test('a room plays the steps its host chose, in that order', async () => {
    const { app } = makeTestApp()
    const create = (flow: unknown) =>
      app.request('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ stageId: 'classroom-r301', flow }),
      })

    const response = await create(['TWIST', 'PREP'])
    expect(response.status).toBe(201)
    const { snapshot } = (await response.json()) as { snapshot: RoomSnapshot }
    expect(snapshot.rules.flow).toEqual(['TWIST', 'PREP'])

    for (const bad of [[], ['PREP', 'PREP'], ['RESULTS']]) {
      expect((await create(bad)).status).toBe(400)
    }
    const { snapshot: standard } = (await (await create(undefined)).json()) as {
      snapshot: RoomSnapshot
    }
    expect(standard.rules.flow).toEqual(['SABOTAGE', 'CHALLENGE', 'PREP', 'TWIST'])
  })

  test('a room is scored the way its host chose', async () => {
    const { app } = makeTestApp()
    const create = (scoring: unknown) =>
      app.request('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ stageId: 'classroom-r301', scoring }),
      })
    const choice = {
      voteShare: 80,
      banned: 'heavy',
      typing: 'equal',
      challenge: 'double',
      tie: 'never',
    }

    const response = await create(choice)
    expect(response.status).toBe(201)
    const { snapshot } = (await response.json()) as { snapshot: RoomSnapshot }
    expect(snapshot.rules.scoring).toMatchObject({ aiWeight: 0.2, crowdWeight: 0.8, runoffGap: 0 })
    expect(snapshot.rules.points).toMatchObject({ banned: -10, challenge: 20 })

    for (const bad of [
      { ...choice, voteShare: 101 },
      { ...choice, mustWin: 'host' },
    ]) {
      expect((await create(bad)).status).toBe(400)
    }
    const { snapshot: standard } = (await (await create(undefined)).json()) as {
      snapshot: RoomSnapshot
    }
    expect(standard.rules.scoring).toMatchObject({ aiWeight: 0.85, crowdWeight: 0.15 })
  })

  test('a room uses the timer and sabotage limits its host chose and rejects out-of-range overrides', async () => {
    const { app } = makeTestApp()
    const create = (pacing: unknown) =>
      app.request('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ stageId: 'classroom-r301', pacing }),
      })
    const choice = {
      sabotage: 40,
      prep: 60,
      record: 25,
      sabotagePerJuror: 3,
      sabotagePerDefendant: 4,
    }

    const response = await create(choice)
    expect(response.status).toBe(201)
    const { snapshot } = (await response.json()) as { snapshot: RoomSnapshot }
    expect(snapshot.rules.seconds).toMatchObject({ sabotage: 40, prep: 60, record: 25 })
    expect(snapshot.rules.limits).toMatchObject({ sabotagePerJuror: 3, sabotagePerDefendant: 4 })

    for (const bad of [
      { ...choice, record: 5 },
      { ...choice, prep: 120 },
      { ...choice, sabotagePerJuror: 0 },
      { ...choice, sabotagePerDefendant: 5 },
      { ...choice, unknownKey: 1 },
    ]) {
      expect((await create(bad)).status).toBe(400)
    }

    const { snapshot: standard } = (await (await create(undefined)).json()) as {
      snapshot: RoomSnapshot
    }
    expect(standard.rules.seconds).toMatchObject({ sabotage: 25, prep: 40, record: 15 })
    expect(standard.rules.limits).toMatchObject({ sabotagePerJuror: 2, sabotagePerDefendant: 2 })
  })

  test('creates room, joins players with auto-suffix #2, enforces 3 defendants -> jury fallback, and verifies HMAC token', async () => {
    const { app, store } = makeTestApp()
    const createRes = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stageId: 'classroom-r301', locale: 'th', mode: 'party' }),
    })
    expect(createRes.status).toBe(201)
    const created = (await createRes.json()) as { roomCode: string; snapshot: RoomSnapshot }
    expect(created.roomCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/)
    expect(created.snapshot.phase).toBe('LOBBY')
    expect(created.snapshot.rules.defendantsPerRound).toBe(3)

    // Join 4 players requesting defendant: seats 1..3 get defendant, 4th falls back to jury seat 4
    const tokens: string[] = []
    const names = ['บีม', 'บีม', 'กาย', 'นัท']
    for (let i = 0; i < names.length; i++) {
      const joinRes = await app.request(`/api/rooms/${created.roomCode}/join`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ displayName: names[i], preferredRole: 'defendant' }),
      })
      expect(joinRes.status).toBe(201)
      const joined = (await joinRes.json()) as {
        player: { id: string; seat: number; role: string; displayName: string }
        playerToken: string
      }
      tokens.push(joined.playerToken)
      if (i === 1) expect(joined.player.displayName).toBe('บีม #2')
      if (i < 3) {
        expect(joined.player.role).toBe('defendant')
        expect(joined.player.seat).toBe(i + 1)
      } else {
        expect(joined.player.role).toBe('jury')
        expect(joined.player.seat).toBe(4)
      }
      const claims = verifyPlayerToken(joined.playerToken, TEST_SECRET)
      expect(claims?.roomCode).toBe(created.roomCode)
      expect(claims?.playerId).toBe(joined.player.id)
    }
    expect(store.events.filter((e) => e.type === 'player.joined')).toHaveLength(4)

    // Forged token -> 401
    const forgedRes = await app.request(`/api/rooms/${created.roomCode}/join`, {
      method: 'POST',
      headers: { authorization: 'Bearer forged.token' },
    })
    expect(forgedRes.status).toBe(401)
    expect(await forgedRes.json()).toEqual({ error: 'INVALID_ROOM_TOKEN' })

    // Reconnect with valid token preserves seat & role
    const firstToken = tokens[0]
    expect(firstToken).toBeDefined()
    const firstClaims = firstToken ? verifyPlayerToken(firstToken, TEST_SECRET) : null
    expect(firstClaims).not.toBeNull()
    if (!firstClaims) throw new Error('expected valid firstClaims')
    store.disconnect(created.roomCode, firstClaims.playerId)
    const reconRes = await app.request(`/api/rooms/${created.roomCode}/join`, {
      method: 'POST',
      headers: { authorization: `Bearer ${firstToken}` },
    })
    expect(reconRes.status).toBe(200)
    const recon = (await reconRes.json()) as {
      player: { id: string; seat: number; role: string; connected: boolean }
    }
    expect(recon.player.id).toBe(firstClaims.playerId)
    expect(recon.player.seat).toBe(1)
    expect(recon.player.role).toBe('defendant')
    expect(recon.player.connected).toBe(true)

    // Kicked player reconnect -> 403
    store.kick(created.roomCode, firstClaims.playerId)
    const kickedRes = await app.request(`/api/rooms/${created.roomCode}/join`, {
      method: 'POST',
      headers: { authorization: `Bearer ${tokens[0]}` },
    })
    expect(kickedRes.status).toBe(403)
  })

  test('a phone can ask whether a room is open before typing a name', async () => {
    const { app, store } = makeTestApp()
    const created = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stageId: 'classroom-r301' }),
    })
    const { roomCode } = (await created.json()) as { roomCode: string }
    const look = (code: string) => app.request(`/api/rooms/${code}`)

    expect((await look(roomCode.toLowerCase())).status).toBe(204)
    expect((await look('ZZZZ')).status).toBe(404)
    expect((await look('not-a-code')).status).toBe(404)

    store.close(roomCode)
    expect((await look(roomCode)).status).toBe(409)
  })

  test('enforces ROOM_FULL capacity and 429 RATE_LIMITED', async () => {
    const { app } = makeTestApp({ maxPlayersPerRoom: 2, joinRateLimitPerMin: 2 })
    const createRes = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stageId: 'classroom-r301' }),
    })
    const { roomCode } = (await createRes.json()) as { roomCode: string }

    const first = await app.request(`/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
      body: JSON.stringify({ displayName: 'PlayerA', preferredRole: 'defendant' }),
    })
    expect(first.status).toBe(201)

    const full = await app.request(`/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
      body: JSON.stringify({ displayName: 'PlayerB', preferredRole: 'jury' }),
    })
    expect(full.status).toBe(409)
    expect(await full.json()).toEqual({ error: 'ROOM_FULL' })

    const limited = await app.request(`/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
      body: JSON.stringify({ displayName: 'PlayerC', preferredRole: 'jury' }),
    })
    expect(limited.status).toBe(429)
    expect(await limited.json()).toEqual({ error: 'RATE_LIMITED' })
  })

  test('rejects unknown stageId, persists avatarId, and forces mid-game joiners into jury role', async () => {
    const { app, store } = makeTestApp()

    const badStage = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stageId: 'nonexistent-stage', locale: 'th', mode: 'party' }),
    })
    expect(badStage.status).toBe(400)

    const createdRes = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stageId: 'classroom-r301', locale: 'th', mode: 'party' }),
    })
    const { roomCode, snapshot } = (await createdRes.json()) as {
      roomCode: string
      snapshot: RoomSnapshot
    }

    // Lobby join persists chosen avatarId
    const lobbyJoin = await app.request(`/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Mint',
        preferredRole: 'defendant',
        avatarId: 'avatar.x1-cat',
      }),
    })
    expect(lobbyJoin.status).toBe(201)
    const lobbyBody = (await lobbyJoin.json()) as {
      player: { role: string; avatarId?: string }
    }
    expect(lobbyBody.player.role).toBe('defendant')
    expect(lobbyBody.player.avatarId).toBe('avatar.x1-cat')

    // Advance room out of LOBBY -> mid-game joiner requesting defendant MUST be assigned jury
    const current = await store.getSnapshot(roomCode)
    expect(current).not.toBeNull()
    if (!current) throw new Error('expected snapshot')
    await store.commitTransition(
      current.seq,
      { ...current, phase: 'SABOTAGE', seq: current.seq + 1 },
      {
        type: 'phase.changed',
        roomCode,
        seq: current.seq + 1,
        serverNow: Date.now(),
        phase: 'SABOTAGE',
        phaseEndsAt: null,
        activeDefendantSeat: null,
      },
    )

    const lateJoin = await app.request(`/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ displayName: 'Latecomer', preferredRole: 'defendant' }),
    })
    expect(lateJoin.status).toBe(201)
    const lateBody = (await lateJoin.json()) as { player: { role: string; seat: number } }
    expect(lateBody.player.role).toBe('jury')
    expect(lateBody.player.seat).toBeGreaterThan(snapshot.rules.defendantsPerRound)
  })
})
