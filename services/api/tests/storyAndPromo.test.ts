import { describe, expect, test } from 'vitest'
import { createApp } from '../src/app.ts'
import { InMemoryWalletStore } from '../src/domain/billing.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { getPublicStageLore, getSecretDirectorNotes } from '../src/domain/stageLore.ts'
import {
  extractSpokenDialogueOnly,
  parseDualToneMessage,
  renderPlayerTemplate,
} from '../src/domain/storyFormat.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'

const ROOM_SECRET = 'room-secret-for-story-promo-tests-32ch'

function makeApp(
  walletStore = new InMemoryWalletStore(),
  authUserId: string | null = 'auth-promo-user',
) {
  return createApp({
    env: parseApiEnv({
      NODE_ENV: 'test',
      APP_ORIGIN: 'http://localhost:5173',
      BETTER_AUTH_URL: 'http://localhost:5173',
      BETTER_AUTH_SECRET: 'better-auth-secret-32-chars-minimum!!',
      ROOM_TOKEN_SECRET: ROOM_SECRET,
      DATABASE_URL: 'postgres://localhost/test',
      REDIS_URL: 'redis://localhost:6379',
      LLM_MODE: 'mock',
      VOICE_MODE: 'mock',
      LIVE_MODE: 'on',
    }),
    logger: createLogger('silent'),
    checkPostgres: async () => ({ ok: true, rttMs: 1 }),
    checkRedis: async () => ({ ok: true, rttMs: 1 }),
    authHandler: () => new Response('ok'),
    billing: { walletStore, getAuthUserId: async () => authUserId },
  })
}

function makeToken(playerId = 'p_promo_1') {
  return signPlayerToken(
    {
      roomCode: 'R332',
      playerId,
      seat: 1,
      role: 'defendant',
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
    ROOM_SECRET,
  )
}

describe('Dual-Tone Narration/Dialogue, {{player}} templates & Secret Stage Lore', () => {
  test('substitutes {{player}} and {{user}} safely and strips control characters', () => {
    expect(renderPlayerTemplate('อ้าว {{player}}! ส่งงาน {{user}} หรือยัง?', 'ฟาอิฟ')).toBe(
      'อ้าว ฟาอิฟ! ส่งงาน ฟาอิฟ หรือยัง?',
    )
    expect(renderPlayerTemplate('Hi {{player}}', '  \u0007  ')).toBe('Hi ผู้เล่น')
  })

  test('parses scene headers, muted narration, and bright spoken dialogue — TTS speaks ONLY dialogue', () => {
    const sample = [
      'สถานที่: ห้อง R301 · เวลา: 09:05 น.',
      '*อาจารย์แป๊ะวางแก้วกาแฟลงเสียงดัง* "อ้าว ฟาอิฟ ไฟล์โค้ดอยู่ไหนครับ?"',
      'อาจารย์แป๊ะ: "ตอบมาตรงๆ เลยนะ!"',
    ].join('\n')

    const segs = parseDualToneMessage(sample)
    expect(segs.map((s) => s.kind)).toEqual(['scene_header', 'narration', 'dialogue', 'dialogue'])
    expect(segs[3]).toEqual({
      kind: 'dialogue',
      speaker: 'อาจารย์แป๊ะ',
      text: 'ตอบมาตรงๆ เลยนะ!',
    })

    // Critical TTS rule: NEVER read stage narration or scene headers aloud!
    const spokenOnly = extractSpokenDialogueOnly(sample)
    expect(spokenOnly).toBe('อ้าว ฟาอิฟ ไฟล์โค้ดอยู่ไหนครับ? ตอบมาตรงๆ เลยนะ!')
    expect(spokenOnly).not.toContain('วางแก้วกาแฟ')
    expect(spokenOnly).not.toContain('สถานที่')
  })

  test('public stage lore hides secretDirectorNotes while server helper can still read them', async () => {
    const pub = getPublicStageLore('classroom-r301')
    expect(pub.openingScenes.length).toBeGreaterThanOrEqual(2)
    expect(pub.supportingCast.length).toBeGreaterThanOrEqual(2)
    expect('secretDirectorNotes' in pub).toBe(false)
    expect(getSecretDirectorNotes('classroom-r301').length).toBeGreaterThan(0)

    const app = makeApp()
    const res = await app.request('/api/stages/rooftop-mookata/lore')
    expect(res.status).toBe(200)
    const json = (await res.json()) as { lore: Record<string, unknown> }
    expect(json.lore.stageId).toBe('rooftop-mookata')
    expect(json.lore.secretDirectorNotes).toBeUndefined()
  })

  test('POST /api/billing/redeem-code requires real auth (rejects anonymous player token) and credits promo once', async () => {
    const anonApp = makeApp(new InMemoryWalletStore(), null)
    const tok = makeToken('p_promo_99')
    const blocked = await anonApp.request('/api/billing/redeem-code', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${tok}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ code: 'R301DEMO' }),
    })
    expect(blocked.status).toBe(401)

    const app = makeApp()
    const okRes = await app.request('/api/billing/redeem-code', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ code: '  r301demo  ' }),
    })
    expect(okRes.status).toBe(200)
    const okJson = (await okRes.json()) as {
      redeemed: boolean
      code: string
      coinsAwarded: number
      wallet: { totalBalance: number }
    }
    expect(okJson.redeemed).toBe(true)
    expect(okJson.code).toBe('R301DEMO')
    expect(okJson.coinsAwarded).toBe(50)
    expect(okJson.wallet.totalBalance).toBe(150)

    // Duplicate redemption blocked (409)
    const dupRes = await app.request('/api/billing/redeem-code', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${tok}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ code: 'R301DEMO' }),
    })
    expect(dupRes.status).toBe(409)

    // Unknown code returns 404
    const badRes = await app.request('/api/billing/redeem-code', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${tok}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ code: 'FAKECODE999' }),
    })
    expect(badRes.status).toBe(404)
  })
})
