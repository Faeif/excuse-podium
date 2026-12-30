import { randomUUID } from 'node:crypto'
import {
  ChallengeView,
  CharacterInboxResponse,
  type CreatedStory,
  SoloTurnResponse,
  TrophyShelfResponse,
  WeeklyPromptView,
} from '@ep/contracts'
import { activeWeeklyPrompt } from '@ep/scenarios'
import Redis from 'ioredis'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SoloWatchHub } from '../../src/adapters/soloWatch.ts'
import { createApp } from '../../src/app.ts'
import { parseApiEnv } from '../../src/lib/env.ts'
import { createLogger } from '../../src/lib/logger.ts'

const DATABASE_URL = process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED
const REDIS_URL = process.env.REDIS_URL

describe.skipIf(!DATABASE_URL || !REDIS_URL)('Task 4 story extras integration (PG + Redis)', () => {
  let pool: Pool
  let redis: Redis
  let redisSub: Redis
  let watchHub: SoloWatchHub
  let app: ReturnType<typeof createApp>
  let activeUserId: string | null = null
  const createdUserIds: string[] = []
  const createdChallengeIds: string[] = []

  const env = parseApiEnv({
    DATABASE_URL: DATABASE_URL ?? 'postgres://ep:ep@127.0.0.1:5432/ep',
    REDIS_URL: REDIS_URL ?? 'redis://127.0.0.1:6379',
    ROOM_TOKEN_SECRET: 'test-room-token-secret-at-least-32-chars!!',
    BETTER_AUTH_SECRET: 'test-better-auth-secret-at-least-32-chars!!',
    APP_ORIGIN: 'http://localhost:5173',
    BETTER_AUTH_URL: 'http://localhost:8080',
    LLM_MODE: 'mock',
    VOICE_MODE: 'mock',
    CREATE_MODE: 'on',
  })

  function req(path: string, init?: RequestInit) {
    return app.request(path, {
      ...init,
      headers: {
        origin: 'http://localhost:5173',
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    })
  }

  beforeAll(async () => {
    if (!DATABASE_URL || !REDIS_URL) throw new Error('missing DATABASE_URL or REDIS_URL')
    pool = new Pool({ connectionString: DATABASE_URL })
    redis = new Redis(REDIS_URL)
    redisSub = new Redis(REDIS_URL)
    watchHub = new SoloWatchHub({ publisher: redis, subscriber: redisSub })
    app = createApp({
      env,
      logger: createLogger('silent'),
      pool,
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: () => new Response('ok'),
      soloWatchHub: watchHub,
      billing: {
        walletStore: {
          ensureSchema: async () => {},
          getOrInitWallet: async (userId: string) => ({
            userId,
            paidBalance: 100,
            promoBalance: 0,
            totalBalance: 100,
            plan: 'free' as const,
            planUntil: null,
            stripeCustomerId: null,
            stripeSubscriptionId: null,
            updatedAt: new Date().toISOString(),
          }),
        } as never,
        getAuthUserId: async () => activeUserId,
      },
    })
  })

  afterAll(async () => {
    for (const id of createdChallengeIds) {
      await pool.query('DELETE FROM story_challenges WHERE id=$1', [id]).catch(() => undefined)
    }
    for (const uid of createdUserIds) {
      await pool
        .query('DELETE FROM character_messages WHERE user_id=$1', [uid])
        .catch(() => undefined)
      await pool.query('DELETE FROM story_progress WHERE user_id=$1', [uid]).catch(() => undefined)
      await pool
        .query('DELETE FROM created_stories WHERE author_id=$1', [uid])
        .catch(() => undefined)
    }
    await watchHub.close()
    await Promise.allSettled([pool.end(), redis.quit(), redisSub.quit()])
  })

  it('lets guests preview the opening scene and 1 turn on any non-sequel story, then requires sign-in', async () => {
    activeUserId = null
    // s01-summoned-rider-hero is NOT in GUEST_STORIES
    const startRes = await req('/api/solo/s01-summoned-rider-hero', {
      method: 'POST',
      body: JSON.stringify({ locale: 'th', move: { kind: 'start' } }),
    })
    expect(startRes.status).toBe(200)
    const started = SoloTurnResponse.parse(await startRes.json())
    expect(started.preview).toEqual({ remaining: 1 })
    expect(started.state.previewToken).toBeTruthy()
    expect(started.next.kind).toBe('answer')

    // Guest makes 1st move using previewToken
    const turn1Res = await req('/api/solo/s01-summoned-rider-hero', {
      method: 'POST',
      body: JSON.stringify({
        locale: 'th',
        move: { kind: 'choice', state: started.state, option: 0 },
      }),
    })
    expect(turn1Res.status).toBe(200)
    const turn1 = SoloTurnResponse.parse(await turn1Res.json())
    expect(turn1.preview).toEqual({ remaining: 0, requiresSignIn: true })
    expect(turn1.state.previewToken).toBeUndefined()
    expect(turn1.beats.length).toBeGreaterThan(0)

    // 2nd move without login is blocked with 401
    const turn2Res = await req('/api/solo/s01-summoned-rider-hero', {
      method: 'POST',
      body: JSON.stringify({
        locale: 'th',
        move: { kind: 'choice', state: turn1.state, option: 0 },
      }),
    })
    expect(turn2Res.status).toBe(401)
  })

  it('persists ending keepsakes on trophy shelf and opens character inbox thread with replies', async () => {
    const uid = `test-extras-${randomUUID()}`
    createdUserIds.push(uid)
    activeUserId = uid

    // Play classroom-r301 to an ending
    const sRes = await req('/api/solo/classroom-r301', {
      method: 'POST',
      body: JSON.stringify({ locale: 'th', move: { kind: 'start' } }),
    })
    expect(sRes.status).toBe(200)
    let turn = SoloTurnResponse.parse(await sRes.json())
    for (let step = 0; step < 12 && turn.next.kind !== 'ending'; step++) {
      const opt = turn.next.options[0]
      if (!opt) break
      const nextRes = await req('/api/solo/classroom-r301', {
        method: 'POST',
        body: JSON.stringify({
          locale: 'th',
          move: { kind: 'choice', state: turn.state, option: opt.index },
        }),
      })
      expect(nextRes.status).toBe(200)
      turn = SoloTurnResponse.parse(await nextRes.json())
    }
    expect(turn.next.kind).toBe('ending')
    if (turn.next.kind === 'ending') {
      expect(turn.next.keepsake?.asset).toMatch(/^prop\./)
    }

    // Trophy shelf returns the keepsake
    const shelfRes = await req('/api/trophies?locale=th')
    expect(shelfRes.status).toBe(200)
    const shelf = TrophyShelfResponse.parse(await shelfRes.json())
    expect(shelf.total).toBeGreaterThanOrEqual(1)
    expect(shelf.trophies[0]?.story).toBe('classroom-r301')
    expect(shelf.trophies[0]?.asset).toMatch(/^prop\./)

    // Character inbox returns a thread for classroom-r301 and supports replying
    const inboxRes = await req('/api/inbox?locale=th')
    expect(inboxRes.status).toBe(200)
    const inbox = CharacterInboxResponse.parse(await inboxRes.json())
    expect(inbox.threads.some((t) => t.story === 'classroom-r301')).toBe(true)
    const replyRes = await req('/api/inbox/classroom-r301/reply', {
      method: 'POST',
      body: JSON.stringify({ locale: 'th', text: 'คราวหน้าจะไม่สายแล้วครับ!', playerName: 'ปั้น' }),
    })
    expect(replyRes.status).toBe(200)
    const replyJson = (await replyRes.json()) as { thread: { messages: Array<{ sender: string }> } }
    expect(replyJson.thread.messages.length).toBeGreaterThanOrEqual(3)
    expect(replyJson.thread.messages.some((m) => m.sender === 'player')).toBe(true)
    expect(replyJson.thread.messages.at(-1)?.sender).toBe('character')
  })

  it('creates a shareable friend challenge and judges a friend reply', async () => {
    activeUserId = null
    const createRes = await req('/api/challenges', {
      method: 'POST',
      body: JSON.stringify({
        storyId: 'classroom-r301',
        locale: 'th',
        storyTitle: 'ห้องเรียน R301',
        prompt: 'ทำไมเพิ่งมาส่งงานเอาป่านนี้?',
        listenerName: 'อาจารย์เป๊ะ',
        listenerPortrait: 'cast.classroom-r301.ajarn-pae.neutral',
        backdrop: 'backdrop.classroom-r301',
        challengerName: 'เจมส์',
        challengerAnswer: 'แมวคาบแฟลชไดรฟ์วิ่งขึ้นหลังคาครับอาจารย์',
        challengerReply: 'ฟังขึ้นอยู่ แต่รอบหน้าอย่าให้แมวถือโค้ดอีกนะ',
        challengerBelieved: true,
      }),
    })
    expect(createRes.status).toBe(201)
    const created = (await createRes.json()) as { id: string; challenge: ChallengeView }
    createdChallengeIds.push(created.id)
    expect(ChallengeView.parse(created.challenge).challengerName).toBe('เจมส์')

    const answerRes = await req(`/api/challenges/${created.id}/answer`, {
      method: 'POST',
      body: JSON.stringify({
        responderName: 'มายด์',
        answer: 'เดโมมันรันบนเครื่องหนูได้จริงๆ นะคะอาจารย์ มีหลักฐานในโน้ตบุ๊กเลย!',
      }),
    })
    expect(answerRes.status).toBe(201)
    const answered = (await answerRes.json()) as { challenge: ChallengeView }
    expect(answered.challenge.replies).toHaveLength(1)
    expect(answered.challenge.replies[0]?.responderName).toBe('มายด์')
  })

  it('ranks weekly writing prompt entries strictly by real story_plays count', async () => {
    const uid = `test-weekly-${randomUUID()}`
    createdUserIds.push(uid)
    activeUserId = uid
    const week = activeWeeklyPrompt('th').week

    const draft: CreatedStory = {
      locale: 'th',
      title: 'เรื่องทดสอบโจทย์สัปดาห์',
      tagline: 'ทดสอบอันดับจากยอดเล่นจริง',
      promptWeek: week,
      remix: true,
      cast: [
        {
          id: 'c1',
          name: 'เภสัชกร',
          portrait: 'character.pharmacist',
          about: 'ใจดีแต่จับพิรุธเก่ง',
          secret: 'รู้ทันทุกคำแถ',
        },
      ],
      meters: [{ id: 'm1', label: 'ความเชื่อใจ', start: 0, goal: 1 }],
      scenes: [
        {
          id: 's1',
          name: 'ร้านยา',
          backdrop: 'backdrop.night-market-alley',
          lines: [{ who: 'c1', say: 'มาซื้อยาอะไรตอนตีสองคะ?' }],
          after: {
            kind: 'ask',
            prompt: 'จะตอบว่าอะไร?',
            options: [
              { id: 'o1', label: 'ซื้อไปฝากแมวครับ', next: 'finish', change: { m1: 1 } },
              { id: 'o2', label: 'ปวดหัวเพราะเพื่อนครับ', next: 'finish', change: { m1: 0 } },
            ],
          },
        },
      ],
      endings: [
        {
          id: 'e1',
          tone: 'good',
          title: 'รอดพร้อมหลอดยาหม่อง',
          text: 'เภสัชกรยิ้มแล้วแถมยาหม่องให้หนึ่งหลอด',
          lines: [],
          keepsake: { asset: 'prop.green-cream-tube', name: 'หลอดยาหม่องตีสอง' },
        },
      ],
      words: { must: ['แมว'], banned: ['โกหก'] },
      rules: { judge: 'ai', rounds: 2, strictness: 'normal' },
    }

    const createStoryRes = await req('/api/my-stories', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': randomUUID() },
      body: JSON.stringify(draft),
    })
    expect(createStoryRes.status).toBe(201)
    const saved = (await createStoryRes.json()) as { id: string; slug: string }

    // Play draft to finish + publish
    const dStart = await req(`/api/solo/${saved.slug}`, {
      method: 'POST',
      body: JSON.stringify({ locale: 'th', move: { kind: 'start', draft: true } }),
    })
    const d1 = SoloTurnResponse.parse(await dStart.json())
    await req(`/api/solo/${saved.slug}`, {
      method: 'POST',
      body: JSON.stringify({
        locale: 'th',
        move: { kind: 'choice', state: d1.state, option: 0 },
      }),
    })
    const pubRes = await req(`/api/my-stories/${saved.id}/publish`, { method: 'POST' })
    expect(pubRes.status).toBe(200)

    // Record 2 real plays
    await req(`/api/solo/${saved.slug}`, {
      method: 'POST',
      body: JSON.stringify({ locale: 'th', move: { kind: 'start' } }),
    })
    await req(`/api/solo/${saved.slug}`, {
      method: 'POST',
      body: JSON.stringify({ locale: 'th', move: { kind: 'start' } }),
    })

    const promptRes = await req('/api/weekly-prompt?locale=th')
    expect(promptRes.status).toBe(200)
    const promptView = WeeklyPromptView.parse(await promptRes.json())
    expect(promptView.week).toBe(week)
    const mine = promptView.entries.find((e) => e.slug === saved.slug)
    expect(mine).toBeDefined()
    expect(mine?.plays).toBeGreaterThanOrEqual(2)
  })

  it('broadcasts live solo watch state and friend heckles over Redis Pub/Sub SSE', async () => {
    const createRes = await req('/api/watch', {
      method: 'POST',
      body: JSON.stringify({
        storyId: 'classroom-r301',
        title: 'ห้องเรียน R301',
        playerName: 'บอส',
        backdrop: 'backdrop.classroom-r301',
        speakerName: 'อาจารย์เป๊ะ',
        speakerPortrait: 'cast.classroom-r301.ajarn-pae.neutral',
        line: 'เปิดสไลด์สิลูก!',
        meters: [{ label: 'ความเชื่อใจ', value: 50, goal: 80 }],
      }),
    })
    expect(createRes.status).toBe(201)
    const { code, watchToken } = (await createRes.json()) as {
      code: string
      watchToken: string
    }

    const controller = new AbortController()
    const streamRes = await app.request(`/api/watch/${code}/stream`, {
      signal: controller.signal,
    })
    expect(streamRes.status).toBe(200)
    const reader = streamRes.body?.getReader()
    if (!reader) throw new Error('missing stream reader')
    const decoder = new TextDecoder()

    // Read initial snapshot
    const first = await reader.read()
    expect(decoder.decode(first.value)).toContain('event: watch.snapshot')

    // Send a friend heckle and a host sync
    const heckleRes = await req(`/api/watch/${code}/heckle`, {
      method: 'POST',
      body: JSON.stringify({ name: 'ปาล์ม', text: 'แถเข้าไปเพื่อน!', stamp: 'cap' }),
    })
    expect(heckleRes.status).toBe(201)

    const syncRes = await req(`/api/watch/${code}/sync`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${watchToken}` },
      body: JSON.stringify({
        storyId: 'classroom-r301',
        title: 'ห้องเรียน R301',
        playerName: 'บอส',
        backdrop: 'backdrop.classroom-r301',
        line: 'คือเมื่อคืนเน็ตหอหลุดครับอาจารย์!',
        meters: [{ label: 'ความเชื่อใจ', value: 65, goal: 80 }],
      }),
    })
    expect(syncRes.status).toBe(200)

    let received = ''
    for (
      let i = 0;
      i < 6 && (!received.includes('watch.heckle') || !received.includes('watch.state'));
      i++
    ) {
      const chunk = await reader.read()
      if (chunk.done) break
      received += decoder.decode(chunk.value)
    }
    expect(received).toContain('event: watch.heckle')
    expect(received).toContain('แถเข้าไปเพื่อน!')
    expect(received).toContain('event: watch.state')
    controller.abort()
  })
})
