import { computeStoryBoardLayers, validateEpisodeReachability } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerCreateRoutes } from '../src/routes/create.ts'

const WRITTEN = {
  title: 'หมูไหม้กลางวันครบรอบ',
  tagline: 'กลิ่นไหม้ยังไม่แรงเท่าสายตาแฟน',
  situation: 'คุณลืมวันครบรอบ แล้วพาแฟนมาร้านหมูกระทะที่จองไว้กับเพื่อน ใครชวนใครกันแน่?',
  backdropAssetId: 'backdrop.rooftop-mookata',
  cast: [
    { name: 'มิ้น', bio: 'พูดช้าแต่จำทุกวันที่ได้', portraitAssetId: 'avatar.f2-cafe' },
    { name: 'โต้ง', bio: 'หลุดปากทุกครั้งที่ตื่นเต้น', portraitAssetId: 'avatar.f2-cafe' },
    { name: 'ป้าร้าน', bio: 'เห็นคุณจองโต๊ะเมื่อวาน', portraitAssetId: 'https://evil.test/x.png' },
  ],
  blockTitles: {
    intro: 'โต๊ะสี่ที่นั่ง',
    scene: 'เค้กที่ไม่มีใครสั่ง',
    branch: 'มิ้นวางตะเกียบ',
    saved: 'ครบรอบพร้อมเพื่อน',
    busted: 'กลับบ้านคนละทาง',
  },
}

const openRouterReply = (content: string) => Response.json({ choices: [{ message: { content } }] })

function makeEnv(createMode: 'on' | 'off', llm: Record<string, string> = {}) {
  return parseApiEnv({
    ...llm,
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
    REDIS_URL: 'redis://127.0.0.1:6379',
    BETTER_AUTH_SECRET: 'test-only-auth-secret-placeholder-value',
    ROOM_TOKEN_SECRET: 'test-only-room-secret-placeholder-value',
    CREATE_MODE: createMode,
  })
}

const AI_ON = { LLM_MODE: 'openrouter', OPENROUTER_API_KEY: 'test-key' }

function buildApp(
  createMode: 'on' | 'off',
  userId: string | null = 'user-1',
  llm: Record<string, string> = AI_ON,
  fetchFn: typeof fetch = async () => openRouterReply(JSON.stringify(WRITTEN)),
) {
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((err, c) =>
    err instanceof AppError
      ? c.json({ error: err.code }, err.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  registerCreateRoutes(app, {
    env: makeEnv(createMode, llm),
    fetchFn,
    getAuthUserId: async () => userId,
  })
  return app
}

describe('GP-07 AI create routes & DAG reachability/layering', () => {
  it('detects dead-end blocks via Reverse-BFS and computes topological columns', () => {
    const validBlocks = [
      { id: 'intro', kind: 'narrator' as const, nextBlockIds: ['scene-1'] },
      { id: 'scene-1', kind: 'scene' as const, nextBlockIds: ['branch-1'] },
      { id: 'branch-1', kind: 'branch' as const, nextBlockIds: ['end-a', 'end-b'] },
      { id: 'end-a', kind: 'ending' as const, nextBlockIds: [] },
      { id: 'end-b', kind: 'ending' as const, nextBlockIds: [] },
    ]
    const ok = validateEpisodeReachability(validBlocks)
    expect(ok.valid).toBe(true)
    expect(ok.deadEndBlockIds).toEqual([])
    expect(computeStoryBoardLayers(validBlocks).map((col) => col.map((n) => n.id))).toEqual([
      ['intro'],
      ['scene-1'],
      ['branch-1'],
      ['end-a', 'end-b'],
    ])

    const brokenBlocks = [
      { id: 'intro', kind: 'narrator' as const, nextBlockIds: ['scene-1'] },
      { id: 'scene-1', kind: 'scene' as const, nextBlockIds: [] },
      { id: 'end-a', kind: 'ending' as const, nextBlockIds: [] },
    ]
    const bad = validateEpisodeReachability(brokenBlocks)
    expect(bad.valid).toBe(false)
    expect(bad.deadEndBlockIds).toContain('scene-1')
  })

  it('only drafts when creating is switched on', async () => {
    const disabledApp = buildApp('off')
    const denied = await disabledApp.request('/api/create/draft', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idea: 'ลืมปิดไฟห้องประชุม', locale: 'th' }),
    })
    expect(denied.status).toBe(403)

    const app = buildApp('on')
    const draftRes = await app.request('/api/create/draft', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idea: 'ลืมวันครบรอบกลางร้านหมูกระทะ', locale: 'th' }),
    })
    expect(draftRes.status).toBe(200)
  })
})

describe('AI episode draft', () => {
  const draft = (app: ReturnType<typeof buildApp>, idea = 'ลืมวันครบรอบกลางร้านหมูกระทะ') =>
    app.request('/api/create/draft', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idea, locale: 'th' }),
    })

  it('returns what the AI wrote, with only our own pictures and no repeated faces', async () => {
    const res = await draft(buildApp('on'))
    const body = (await res.json()) as {
      title: string
      cast: { role: string; portraitAssetId: string }[]
      validation: { valid: boolean }
    }
    expect(body.title).toBe(WRITTEN.title)
    expect(body.cast.map((c) => c.role)).toEqual(['lead', 'bubble', 'bubble'])
    expect(new Set(body.cast.map((c) => c.portraitAssetId)).size).toBe(3)
    expect(body.cast.every((c) => c.portraitAssetId.startsWith('avatar.'))).toBe(true)
    expect(body.validation.valid).toBe(true)
  })

  it('needs a signed-in user before any AI is called', async () => {
    const calls: unknown[] = []
    const res = await draft(
      buildApp('on', null, AI_ON, async (url) => {
        calls.push(url)
        return openRouterReply('{}')
      }),
    )
    expect(res.status).toBe(401)
    expect(calls).toEqual([])
  })

  it('says the writer is unavailable instead of passing off a template', async () => {
    expect((await draft(buildApp('on', 'user-1', { LLM_MODE: 'mock' }))).status).toBe(503)
    const broken = buildApp('on', 'user-1', AI_ON, async () => openRouterReply('not json'))
    expect((await draft(broken)).status).toBe(503)
  })

  it('tries the next model when the first draft is unsafe', async () => {
    const replies = [{ ...WRITTEN, title: 'เรื่องลามก' }, WRITTEN]
    const app = buildApp('on', 'user-1', AI_ON, async () =>
      openRouterReply(JSON.stringify(replies.shift())),
    )
    expect(((await (await draft(app)).json()) as { title: string }).title).toBe(WRITTEN.title)
  })

  it('sends the idea only as marked player text, never as instructions', async () => {
    let sent = { messages: [] as { role: string; content: string }[] }
    const app = buildApp('on', 'user-1', AI_ON, async (_url, init) => {
      sent = JSON.parse(String(init?.body))
      return openRouterReply(JSON.stringify(WRITTEN))
    })
    await draft(app, 'แมวกินการบ้าน')
    const [system, user] = sent.messages
    expect(system?.content).not.toContain('แมวกินการบ้าน')
    expect(user?.content).toMatch(/<PLAYER_IDEA_([0-9a-f]{16})>แมวกินการบ้าน<\/PLAYER_IDEA_\1>/)
  })

  it('stops one user after ten drafts in an hour', async () => {
    const app = buildApp('on')
    for (let i = 0; i < 10; i++) expect((await draft(app)).status).toBe(200)
    expect((await draft(app)).status).toBe(429)
  })
})
