import { describe, expect, it } from 'vitest'
import { DM_HISTORY_SCHEMA_SQL, InMemoryDmHistoryStore } from '../src/adapters/dmHistory.ts'
import { createApp } from '../src/app.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'

const SECRET = 'dm-history-test-secret-key-32-chars-minimum'
const FUTURE_EXP = Math.floor(Date.now() / 1000) + 3600

function makeApp() {
  const dmHistoryStore = new InMemoryDmHistoryStore()
  const env = parseApiEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://localhost:5432/test',
    REDIS_URL: 'redis://localhost:6379',
    BETTER_AUTH_SECRET: 'test-auth-secret-32-chars-minimum-x',
    BETTER_AUTH_URL: 'http://localhost:3001',
    APP_ORIGIN: 'http://localhost:5173',
    ROOM_TOKEN_SECRET: SECRET,
    LLM_MODE: 'mock',
    VOICE_MODE: 'mock',
  })
  const app = createApp({
    env,
    logger: createLogger('silent'),
    checkPostgres: async () => ({ ok: true, rttMs: 1 }),
    checkRedis: async () => ({ ok: true, rttMs: 1 }),
    authHandler: async () => new Response('ok'),
    liveTalk: {
      dmHistoryStore,
      resolveSceneContext: () => ({
        sceneId: 'classroom-r301',
        leadCharacterId: 'ajarn-pae',
        castById: {
          'gossip-queen': {
            characterId: 'gossip-queen',
            displayName: 'เจ๊เม้าท์',
            gossipRisk: true,
            suspicionBase: 10,
          },
          'captain-joke': {
            characterId: 'captain-joke',
            displayName: 'กัปตันมุก',
            gossipRisk: false,
            suspicionBase: 5,
          },
        },
      }),
    },
  })
  return { app, dmHistoryStore }
}

describe('Secret DM Postgres persistence & history route', () => {
  it('defines idempotent dm_messages schema with player/scene lookup index', () => {
    expect(DM_HISTORY_SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS dm_messages')
    expect(DM_HISTORY_SCHEMA_SQL).toContain('dm_messages_lookup_idx')
  })

  it('persists DM turns and restores threads, unlocked card, and gossip alert on reload', async () => {
    const { app } = makeApp()
    const tokenA = signPlayerToken(
      { roomCode: 'R327', playerId: 'p-alice', seat: 1, role: 'defendant', exp: FUTURE_EXP },
      SECRET,
    )

    for (const msg of ['ช่วยเตี๊ยมที', 'อย่าเพิ่งบอกอาจารย์นะ']) {
      const res = await app.request('/api/rooms/R327/dm', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sceneId: 'classroom-r301',
          targetCharacterId: 'gossip-queen',
          senderDisplayName: 'Alice',
          message: msg,
        }),
      })
      expect(res.status).toBe(200)
      const json = (await res.json()) as { persisted: boolean }
      expect(json.persisted).toBe(true)
    }

    const histRes = await app.request('/api/rooms/R327/dm/history?sceneId=classroom-r301', {
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(histRes.status).toBe(200)
    const hist = (await histRes.json()) as {
      roomCode: string
      sceneId: string
      whispersRemaining: number
      suspicionRisk: number
      jealousyAlert: string | null
      threads: Array<{
        targetCharacterId: string
        turnsUsed: number
        unlockedCardTitle: string | null
        messages: Array<{ id: string; sender: string; text: string }>
      }>
    }

    expect(hist.roomCode).toBe('R327')
    expect(hist.sceneId).toBe('classroom-r301')
    expect(hist.whispersRemaining).toBe(9)
    expect(hist.suspicionRisk).toBeGreaterThan(0)
    expect(hist.jealousyAlert).toContain('เจ๊เม้าท์')
    expect(hist.threads).toHaveLength(1)
    expect(hist.threads[0]?.turnsUsed).toBe(2)
    expect(hist.threads[0]?.unlockedCardTitle).toBe('Alibi: เจ๊เม้าท์')
    expect(hist.threads[0]?.messages).toHaveLength(4)
    expect(hist.threads[0]?.messages[0]?.sender).toBe('player')
    expect(hist.threads[0]?.messages[1]?.sender).toBe('npc')
  })

  it('strictly isolates DM history per player and blocks jury role / invalid sceneId', async () => {
    const { app } = makeApp()
    const tokenA = signPlayerToken(
      { roomCode: 'R327', playerId: 'p-alice', seat: 1, role: 'defendant', exp: FUTURE_EXP },
      SECRET,
    )
    const tokenB = signPlayerToken(
      { roomCode: 'R327', playerId: 'p-bob', seat: 2, role: 'defendant', exp: FUTURE_EXP },
      SECRET,
    )
    const tokenJury = signPlayerToken(
      { roomCode: 'R327', playerId: 'p-jury', seat: 3, role: 'jury', exp: FUTURE_EXP },
      SECRET,
    )

    await app.request('/api/rooms/R327/dm', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sceneId: 'classroom-r301',
        targetCharacterId: 'captain-joke',
        senderDisplayName: 'Alice',
        message: 'ความลับสุดยอด',
      }),
    })

    const bobRes = await app.request('/api/rooms/R327/dm/history?sceneId=classroom-r301', {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(bobRes.status).toBe(200)
    const bobHist = (await bobRes.json()) as { threads: unknown[]; whispersRemaining: number }
    expect(bobHist.threads).toEqual([])
    expect(bobHist.whispersRemaining).toBe(10)

    const juryRes = await app.request('/api/rooms/R327/dm/history?sceneId=classroom-r301', {
      headers: { Authorization: `Bearer ${tokenJury}` },
    })
    expect(juryRes.status).toBe(403)

    const badScene = await app.request('/api/rooms/R327/dm/history?sceneId=../etc/passwd', {
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(badScene.status).toBe(400)
  })
})
