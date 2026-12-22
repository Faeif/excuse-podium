import { computeStoryBoardLayers, validateEpisodeReachability } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { InMemoryEpisodeDraftStore, registerCreateRoutes } from '../src/routes/create.ts'

function makeEnv(createMode: 'on' | 'off') {
  return parseApiEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
    REDIS_URL: 'redis://127.0.0.1:6379',
    BETTER_AUTH_SECRET: 'test-only-auth-secret-placeholder-value',
    ROOM_TOKEN_SECRET: 'test-only-room-secret-placeholder-value',
    CREATE_MODE: createMode,
  })
}

function buildApp(createMode: 'on' | 'off', userId: string | null = 'user-1') {
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((err, c) =>
    err instanceof AppError
      ? c.json({ error: err.code }, err.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  registerCreateRoutes(app, {
    env: makeEnv(createMode),
    getAuthUserId: async () => userId,
    draftStore: new InMemoryEpisodeDraftStore(),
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

  it('gates all endpoints behind CREATE_MODE=on and blocks dead-end graphs on publish', async () => {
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
    const draft = (await draftRes.json()) as Record<string, unknown>

    // Reject dead-end publish
    const badPub = await app.request('/api/create/publish', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: draft.title,
        tagline: draft.tagline,
        situation: draft.situation,
        locale: 'th',
        backdropAssetId: draft.backdropAssetId,
        cast: draft.cast,
        blocks: [
          { id: 'intro', kind: 'narrator', nextBlockIds: ['scene-1'] },
          { id: 'scene-1', kind: 'scene', nextBlockIds: [] },
        ],
      }),
    })
    expect(badPub.status).toBe(422)

    // Publish valid draft
    const goodPub = await app.request('/api/create/publish', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: draft.title,
        tagline: draft.tagline,
        situation: draft.situation,
        locale: 'th',
        backdropAssetId: draft.backdropAssetId,
        cast: draft.cast,
        blocks: draft.blocks,
        blockTitles: draft.blockTitles,
      }),
    })
    expect(goodPub.status).toBe(201)
    const published = (await goodPub.json()) as { episode: { shareUrl: string } }
    expect(published.episode.shareUrl).toMatch(/^\/episodes\//)

    const mineRes = await app.request('/api/create/mine')
    expect(mineRes.status).toBe(200)
    const mine = (await mineRes.json()) as { episodes: unknown[] }
    expect(mine.episodes).toHaveLength(1)
  })
})
