import type { RoomSnapshot, SSEEvent } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import type { CommitTransitionResult, RedisRoomStore } from '../src/adapters/pubsub.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerCardRoutes } from '../src/routes/cards.ts'
import { registerRoomRoutes } from '../src/routes/rooms.ts'

const TEST_SECRET = 'test-room-token-secret-at-least-32-chars!!'

class FakeStore {
  private readonly rooms = new Map<string, RoomSnapshot>()

  async createRoom(snapshot: RoomSnapshot): Promise<boolean> {
    if (this.rooms.has(snapshot.code)) return false
    this.rooms.set(snapshot.code, snapshot)
    return true
  }

  async getSnapshot(code: string): Promise<RoomSnapshot | null> {
    return this.rooms.get(code) ?? null
  }

  setSnapshot(code: string, snapshot: RoomSnapshot): void {
    this.rooms.set(code, snapshot)
  }

  async commitTransition(
    expectedSeq: number,
    next: RoomSnapshot,
    event: SSEEvent,
  ): Promise<CommitTransitionResult> {
    const cur = this.rooms.get(next.code)
    if (!cur) return { status: 'not_found' }
    if (cur.seq !== expectedSeq) return { status: 'conflict' }
    const saved: RoomSnapshot = { ...next, seq: expectedSeq + 1 }
    this.rooms.set(next.code, saved)
    return { status: 'ok', snapshot: saved, event: { ...event, seq: saved.seq } }
  }

  async isPlayerKicked(): Promise<boolean> {
    return false
  }
}

function makeApp(store: FakeStore) {
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((err, c) => {
    if (err instanceof AppError) return c.json({ error: err.code }, err.status)
    return c.json({ error: 'INTERNAL_ERROR' }, 500)
  })
  registerRoomRoutes(app, {
    store: store as unknown as RedisRoomStore,
    roomTokenSecret: TEST_SECRET,
    getHostSession: async () => ({ userId: 'host-1', email: 'host@test.local', name: 'Host' }),
  })
  registerCardRoutes(app, {
    store: store as unknown as RedisRoomStore,
    roomTokenSecret: TEST_SECRET,
  })
  return app
}

describe('room format, weird judges, and interactive evidence twist pick', () => {
  test('POST /api/rooms persists format, archetype, and customRule in rules', async () => {
    const store = new FakeStore()
    const app = makeApp(store)

    const res = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        stageId: 'classroom-r301',
        locale: 'th',
        mode: 'online',
        format: 'alibi-sync',
        scoring: {
          voteShare: 20,
          banned: 'normal',
          typing: 'equal',
          challenge: 'normal',
          tie: 'close',
          judges: {
            mood: 'harsh',
            archetype: 'fortuneteller',
            customRule: 'ห้ามอ้างเรื่องฝนตกเด็ดขาด',
          },
        },
      }),
    })

    expect(res.status).toBe(201)
    const body = (await res.json()) as { roomCode: string; snapshot: RoomSnapshot }
    expect(body.snapshot.rules.format).toBe('alibi-sync')
    expect(body.snapshot.rules.scoring.judges?.archetype).toBe('fortuneteller')
    expect(body.snapshot.rules.scoring.judges?.customRule).toBe('ห้ามอ้างเรื่องฝนตกเด็ดขาด')
  })

  test('POST /api/rooms/:code/twist-pick lets a player weaponize a stage twist during SABOTAGE', async () => {
    const store = new FakeStore()
    const app = makeApp(store)

    const createRes = await app.request('/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        stageId: 'classroom-r301',
        locale: 'th',
        mode: 'online',
        format: 'courtroom-duel',
      }),
    })
    const { roomCode, snapshot } = (await createRes.json()) as {
      roomCode: string
      snapshot: RoomSnapshot
    }

    const token = signPlayerToken(
      {
        roomCode,
        playerId: 'p1',
        seat: 1,
        role: 'defendant',
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      TEST_SECRET,
    )
    store.setSnapshot(roomCode, {
      ...snapshot,
      phase: 'SABOTAGE',
      phaseEndsAt: Date.now() + 20_000,
      players: [
        ...snapshot.players,
        { id: 'p1', seat: 1, role: 'defendant', displayName: 'ปาล์ม', connected: true },
      ],
    })

    const bad = await app.request(`/api/rooms/${roomCode}/twist-pick`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'twist-bad-1',
      },
      body: JSON.stringify({ twistId: 'dorm-rice-cooker-steam' }),
    })
    expect(bad.status).toBe(400)

    const ok = await app.request(`/api/rooms/${roomCode}/twist-pick`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'twist-ok-1',
      },
      body: JSON.stringify({ twistId: 'r301-t1' }),
    })
    expect(ok.status).toBe(200)
    const okBody = (await ok.json()) as { twistId: string; snapshot: RoomSnapshot }
    expect(okBody.twistId).toBe('r301-t1')
    expect(okBody.snapshot.twistId).toBe('r301-t1')

    store.setSnapshot(roomCode, { ...okBody.snapshot, phase: 'PREP' })
    const late = await app.request(`/api/rooms/${roomCode}/twist-pick`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'twist-late-1',
      },
      body: JSON.stringify({ twistId: 'r301-t2' }),
    })
    expect(late.status).toBe(409)
  })
})
