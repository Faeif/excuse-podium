import { randomUUID } from 'node:crypto'
import {
  ClipModels,
  type CreatedStory,
  clipName,
  DrawModels,
  LibraryView,
  ownAsset,
  type StoryLine,
} from '@ep/contracts'
import { blankStory } from '@ep/contracts/story-edit'
import { Pool } from 'pg'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { FileStore } from '../src/adapters/fileStore.ts'
import { createApp } from '../src/app.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { InMemoryWalletStore } from '../src/domain/billing.ts'
import { clearClips } from '../src/domain/ownClips.ts'
import { parseApiEnv } from '../src/lib/env.ts'

const url = process.env.TEST_DATABASE_URL
const local = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)
const quiet = { info() {}, warn() {}, error() {} }
const MODEL = 'bytedance-seed/seedream-5-5'

const TEST_ENV = {
  DATABASE_URL: url ?? 'postgres://unused',
  REDIS_URL: 'redis://unused',
  BETTER_AUTH_SECRET: 'a'.repeat(40),
  ROOM_TOKEN_SECRET: 'b'.repeat(40),
  CREATE_MODE: 'on',
  LLM_MODE: 'openrouter',
  OPENROUTER_API_KEY: 'test',
}

/** A figure at the bottom of an empty square, or one with its background left in. */
const figure = (background: string) =>
  sharp({ create: { width: 1024, height: 1024, channels: 4, background } })
    .composite([
      {
        input: { create: { width: 500, height: 800, channels: 4, background: 'teal' } },
        gravity: 'south',
      },
    ])
    .png()
    .toBuffer()

describe.skipIf(!local)('pictures drawn by AI', () => {
  const pool = new Pool({ connectionString: url, max: 5 })
  const kept = new Map<string, Uint8Array<ArrayBuffer>>()
  const files: FileStore = {
    read: async (name) => {
      const file = kept.get(name)
      return file ? new Blob([file]).stream() : null
    },
    save: async (name, file) => void kept.set(name, file),
    remove: async (name) => void kept.delete(name),
    removeAll: async () => kept.clear(),
  }
  const wallet = new InMemoryWalletStore()
  let drawn: Buffer | 'down'
  let filmed: { status: string; file: string; error?: string }
  let refuse: string | null
  let hasMoney: boolean
  let ordered: {
    prompt: string
    duration: number
    frame_images: { image_url: { url: string } }[]
  }[]
  let watched: string[]
  let asked: { prompt: string; input_references: unknown[]; background?: string }[]
  let settled: number[][]
  let user: string
  const users: string[] = []
  const app = createApp({
    env: parseApiEnv(TEST_ENV),
    logger: quiet as never,
    pool,
    files,
    checkPostgres: async () => ({ ok: true, rttMs: 0 }),
    checkRedis: async () => ({ ok: true, rttMs: 0 }),
    authHandler: () => new Response(null, { status: 404 }),
    billing: { getAuthUserId: async ({ headers }) => headers.get('user'), walletStore: wallet },
    chatPurse: { hold: async () => hasMoney, settle: async (...usd) => void settled.push(usd) },
    fetchFn: async (to, init) => {
      if (String(to).endsWith('/videos')) {
        ordered.push(JSON.parse(String(init?.body)))
        return Response.json({ id: 'job-1', status: 'pending' })
      }
      if (String(to).endsWith('/videos/job-1'))
        return Response.json({ ...filmed, usage: { cost: 0.05 } })
      if (String(to).includes('/videos/job-1/content')) return new Response(filmed.file)
      if (!String(to).endsWith('/images')) {
        watched.push(String(init?.body))
        const message = { content: JSON.stringify({ refuse }) }
        return Response.json({ choices: [{ message }] })
      }
      asked.push(JSON.parse(String(init?.body)))
      if (drawn === 'down') return new Response('', { status: 500 })
      return Response.json({
        data: [{ b64_json: drawn.toString('base64') }],
        usage: { cost: 0.036 },
      })
    },
  })
  const call = (path: string, body?: unknown, key: string = randomUUID()) =>
    app.request(`/api/library${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        user,
        origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
        'X-Idempotency-Key': key,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
  const order = {
    what: 'new',
    kind: 'character',
    name: 'ลุงยาม',
    wish: 'ยามแก่ถือไฟฉาย',
    model: MODEL,
  }
  const draw = async (body: object = order, key?: string) => {
    const response = await call('/draw', body, key)
    return {
      status: response.status,
      body: (await response.json()) as { id: string; error?: string },
    }
  }
  const library = async () => LibraryView.parse(await (await call('')).json())
  const coins = async () => {
    const { paidBalance, aiTrialBalance } = await wallet.getOrInitWallet(user)
    return paidBalance + aiTrialBalance
  }

  beforeAll(async () => void (await runMigrations(pool)))
  beforeEach(async () => {
    user = randomUUID()
    users.push(user)
    kept.clear()
    asked = []
    ordered = []
    watched = []
    filmed = { status: 'completed', file: '0000ftypisom' }
    settled = []
    hasMoney = true
    refuse = null
    drawn = await figure('#00000000')
    const bought = { userId: user, paidDelta: 80, reason: 'test', idempotencyKey: user }
    await wallet.creditCoins(bought)
  })
  afterAll(async () => {
    await pool.query('DELETE FROM library_items WHERE user_id=ANY($1)', [users])
    await pool.query('DELETE FROM ai_usage WHERE user_id=ANY($1)', [users])
    await pool.end()
  })

  const clip = {
    place: 'backdrop.classroom-r301',
    name: 'ประตูเปิดเอง',
    wish: 'ไฟกะพริบแล้วประตูเปิด',
    model: 'tbc/mischief-1',
  }
  const film = async (body: object = clip, key?: string) => {
    const response = await call('/film', body, key)
    return {
      status: response.status,
      body: (await response.json()) as { id: string; error?: string },
    }
  }
  const watch = (id: string, as?: string) =>
    app.request(`/api/clips/${id.replaceAll('-', '')}.mp4`, { headers: as ? { user: as } : {} })

  const withLine = (line: StoryLine): CreatedStory => {
    const story = blankStory('th', { scene: 'ห้อง', lead: 'ผี', meter: 'กลัว' })
    const scenes = story.scenes.map((scene) => ({ ...scene, lines: [line] }))
    return { ...story, title: 'ห้องผี', scenes }
  }

  test('a clip begins with the picture of its place, and is paid and kept once', async () => {
    const models = ClipModels.parse(await (await call('/film')).json())
    const price = models.find(({ id }) => id === clip.model)?.coins ?? 0
    const before = await coins()
    const key = randomUUID()
    const { body } = await film(clip, key)
    expect(await coins()).toBe(before - price)
    expect(settled).toEqual([[expect.any(Number), 0.05]])
    expect(await library()).toMatchObject({ clips: [{ id: body.id, name: clip.name }], used: 1 })
    expect((await film(clip, key)).body).toEqual({ id: body.id })
    expect([ordered.length, await coins()]).toEqual([1, before - price])
    expect(ordered[0]).toMatchObject({ duration: 5 })
    expect(ordered[0]?.prompt).toMatch(/^ไฟกะพริบแล้วประตูเปิด\. /)
    const [, frame = ''] = ordered[0]?.frame_images[0]?.image_url.url.split('base64,') ?? []
    const { width, height } = await sharp(Buffer.from(frame, 'base64')).metadata()
    expect([width, height]).toEqual([1280, 720])
    expect(watched[0]).toContain('data:video/mp4;base64,')
  })

  test('a clip that did not turn out, or may not be shown, costs nothing', async () => {
    const before = await coins()
    filmed = { status: 'failed', file: '' }
    expect((await film()).body.error).toBe('INTERNAL_ERROR')
    filmed = { status: 'failed', file: '', error: 'the prompt was blocked by the content policy' }
    expect((await film()).body.error).toBe('CONTENT_REFUSED')
    filmed = { status: 'completed', file: 'not a film at all' }
    expect((await film()).body.error).toBe('INTERNAL_ERROR')
    filmed = { status: 'completed', file: '0000ftypisom' }
    refuse = 'flashing'
    expect((await film()).body.error).toBe('CONTENT_REFUSED')
    expect([await coins(), (await library()).clips, kept.size]).toEqual([before, [], 0])
  })

  test('only a place of the game, or one the AI may see, begins a clip', async () => {
    const strange = ['cast.classroom-r301.ajarn-pae.neutral', 'backdrop.../../secret', 'nothing']
    for (const place of strange) expect((await film({ ...clip, place })).status).toBe(400)
    const added = await call('/pictures', { kind: 'place', name: 'บ้าน', artist: '', mine: true })
    const { id } = (await added.json()) as { id: string }
    const place = `own.${id.replaceAll('-', '')}`
    expect((await film({ ...clip, place })).status).toBe(403)
    expect(ordered).toEqual([])
  })

  test('nobody else sees a clip, and one that a story plays is not deleted unasked', async () => {
    const { id } = (await film()).body
    expect((await watch(id, user)).headers.get('content-type')).toBe('video/mp4')
    expect([(await watch(id, randomUUID())).status, (await watch(id)).status]).toEqual([404, 404])
    const line = { say: 'ใครอยู่ตรงนั้น', stage: { clip: clipName(id) } }
    const story = withLine(line)
    await app.request('/api/my-stories', {
      method: 'POST',
      headers: { user, 'Content-Type': 'application/json', 'X-Idempotency-Key': randomUUID() },
      body: JSON.stringify(story),
    })
    const remove = (sure: string) =>
      app.request(`/api/library/clips/${id}${sure}`, { method: 'DELETE', headers: { user } })
    const asking = await remove('')
    expect([asking.status, await asking.json()]).toEqual([409, { usedIn: ['ห้องผี'] }])
    expect([(await remove('?sure=1')).status, kept.size]).toEqual([204, 0])
  })

  test('publishing lets a clip out to everyone, once it was watched', async () => {
    const env = parseApiEnv(TEST_ENV)
    const answer = (content: string) => async () =>
      Response.json({ choices: [{ message: { content } }] })
    const clear = (content: string, story: CreatedStory) =>
      clearClips({ pool, files, env, fetchFn: answer(content), onFailure() {} }, user, story)
    refuse = 'an answer that is none'
    const { id } = (await film()).body
    const story = withLine({ say: 'ใครน่ะ', stage: { clip: clipName(id) } })
    await expect(clear('no answer', story)).rejects.toMatchObject({ status: 503 })
    await expect(clear('{"refuse":"gore"}', story)).rejects.toMatchObject({ status: 422 })
    expect((await watch(id)).status).toBe(404)
    await clear('{"refuse":null}', story)
    expect([(await watch(id)).status, await (await watch(id)).text()]).toEqual([200, filmed.file])
    const lost = withLine({ say: 'ใครน่ะ', stage: { clip: clipName(randomUUID()) } })
    await expect(clear('{"refuse":null}', lost)).rejects.toMatchObject({ code: 'PICTURE_GONE' })
  })

  test('costs what the list says, once, and is kept in the library', async () => {
    const models = DrawModels.parse(await (await call('/draw')).json())
    const price = models.find(({ id }) => id === MODEL)?.coins.character ?? 0
    const before = await coins()
    const key = randomUUID()
    const { body } = await draw(order, key)
    expect(await coins()).toBe(before - price)
    expect(settled).toEqual([[expect.any(Number), 0.036]])
    expect((await library()).pictures).toMatchObject([
      { id: body.id, name: 'ลุงยาม', poses: ['neutral'], isDrawn: true },
    ])
    expect((await draw(order, key)).body).toEqual({ id: body.id })
    expect([asked.length, await coins()]).toEqual([1, before - price])
    expect(asked[0]).toMatchObject({ background: 'transparent' })
    expect(asked[0]?.prompt).toContain('"ยามแก่ถือไฟฉาย"')
  })

  test('draws another expression of the same character from its picture', async () => {
    const { id } = (await draw()).body
    const pose = { what: 'pose', of: id, pose: 'roast-laugh', model: MODEL }
    expect((await draw(pose)).body).toEqual({ id })
    expect(asked[1]?.input_references).toHaveLength(2)
    expect((await library()).pictures[0]?.poses).toEqual(['neutral', 'roast-laugh'])
    expect((await draw(pose)).status).toBe(409)
  })

  test('what did not turn out costs nothing and leaves nothing behind', async () => {
    const before = await coins()
    drawn = 'down'
    expect((await draw()).body).toEqual({ error: 'INTERNAL_ERROR' })
    drawn = await figure('white')
    expect((await draw()).body).toEqual({ error: 'INTERNAL_ERROR' })
    drawn = await figure('#00000000')
    refuse = 'sexual'
    expect((await draw()).body).toEqual({ error: 'CONTENT_REFUSED' })
    expect([await coins(), kept.size]).toEqual([before, 0])
    expect((await library()).pictures).toEqual([])
    refuse = null
    expect((await draw()).body.id).toBeDefined()
  })

  test('nothing is drawn without the coins, the money of the day or decent words', async () => {
    expect((await draw({ ...order, wish: 'ภาพโป๊' })).status).toBe(422)
    hasMoney = false
    const before = await coins()
    expect((await draw()).status).toBe(503)
    expect(await coins()).toBe(before)
    hasMoney = true
    user = randomUUID()
    users.push(user)
    await wallet.getOrInitWallet(user)
    expect((await draw()).status).toBe(200)
    expect((await draw()).status).toBe(402)
    expect(asked).toHaveLength(1)
  })

  test('a creator has it draw in their own style, others in that of the game', async () => {
    const { id } = (await draw()).body
    const choose = (isStyle: boolean, of = id) =>
      app.request(`/api/library/pictures/${of}/style`, {
        method: 'PUT',
        headers: { user, origin: 'http://localhost:5173', 'Content-Type': 'application/json' },
        body: JSON.stringify({ isStyle }),
      })
    expect((await choose(true)).status).toBe(403)
    await wallet.creditCoins({
      userId: user,
      paidDelta: 200,
      reason: 'stripe:creator_299',
      idempotencyKey: randomUUID(),
      extendCreatorDays: 31,
    })
    expect((await choose(true)).status).toBe(204)
    expect(await library()).toMatchObject({ styles: 4, pictures: [{ id, isStyle: true }] })

    await draw({ ...order, name: 'ในลายเส้นฉัน' })
    expect(asked.map(({ input_references: shown }) => shown.length)).toEqual([2, 1])
    expect(asked[1]?.input_references[0]).not.toEqual(asked[0]?.input_references[0])
    await choose(false)
    await draw({ ...order, name: 'ลายเส้นเกม' })
    expect(asked[2]?.input_references).toEqual(asked[0]?.input_references)

    const others = (await library()).pictures.map((picture) => picture.id)
    for (const other of others) expect((await choose(true, other)).status).toBe(204)
    for (const more of ['ก', 'ข']) {
      const { body } = await draw({ ...order, name: more })
      expect((await choose(true, body.id)).status).toBe(more === 'ก' ? 204 : 409)
    }
  })

  test('draws from pictures of the game and their own, and remembers which', async () => {
    const { id } = (await draw()).body
    const refs = [ownAsset(id, 'character'), 'backdrop.classroom-r301']
    const before = await coins()
    const { body } = await draw({ ...order, name: 'ชุดใหม่', wish: 'ให้ picture 1 ใส่สูท', refs })
    expect(await coins()).toBe(before - 17 - 4)
    expect(asked[1]?.input_references).toHaveLength(3)
    expect(asked[1]?.prompt).toContain('picture 1 to picture 2')
    expect(asked[1]?.prompt).not.toContain('do not copy their faces')
    const drawnFrom = (await library()).pictures.find((picture) => picture.id === body.id)
    expect(drawnFrom?.recipe).toEqual({ wish: 'ให้ picture 1 ใส่สูท', model: MODEL, refs })
    for (const odd of ['../../secret', 'ui.logo', 'constructor'])
      expect((await draw({ ...order, refs: [odd] })).status).toBe(400)
    expect((await draw({ ...order, refs: Array(5).fill(refs[1]) })).status).toBe(400)
  })

  test('an upload is looked at before the AI draws from it, and stays with its owner', async () => {
    const mine = { kind: 'character', name: 'ของฉัน', artist: '', mine: true }
    const { id } = (await (await call('/pictures', mine)).json()) as { id: string }
    const upload = await app.request(`/api/library/pictures/${id}/neutral`, {
      method: 'PUT',
      headers: { user, origin: 'http://localhost:5173', 'Content-Type': 'image/png' },
      body: new Uint8Array(await figure('#00000000')),
    })
    expect(upload.status).toBe(204)
    const from = { ...order, refs: [ownAsset(id, 'character')] }
    const before = await coins()
    refuse = 'real-person'
    expect((await draw(from)).body).toMatchObject({ error: 'CONTENT_REFUSED' })
    expect([asked.length, await coins()]).toEqual([0, before])
    refuse = null
    expect((await draw(from)).status).toBe(200)
    expect(asked[0]?.input_references).toHaveLength(2)
    user = randomUUID()
    users.push(user)
    await wallet.creditCoins({ userId: user, paidDelta: 80, reason: 'test', idempotencyKey: user })
    expect((await draw(from)).status).toBe(404)
    expect(asked).toHaveLength(1)
  })

  test("an artist's own picture is never given to it", async () => {
    const mine = { kind: 'character', name: 'ของฉัน', artist: 'ป้าวาด', mine: true }
    const { id } = (await (await call('/pictures', mine)).json()) as { id: string }
    const pose = { what: 'pose', of: id, pose: 'roast-laugh', model: MODEL }
    expect((await draw(pose)).status).toBe(403)
    user = randomUUID()
    users.push(user)
    expect((await draw(pose)).status).toBe(404)
    expect(asked).toHaveLength(0)
  })
})
