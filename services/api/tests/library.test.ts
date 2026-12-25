import { randomUUID } from 'node:crypto'
import { CreatedStory, LibraryView, ownAsset, SavedStory, SoloTurnResponse } from '@ep/contracts'
import { Pool } from 'pg'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { FileStore } from '../src/adapters/fileStore.ts'
import { withUserScope } from '../src/adapters/postgres.ts'
import { createApp } from '../src/app.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { listOwnThings } from '../src/domain/ownPictures.ts'
import { shelfWith } from '../src/domain/pictureLibrary.ts'
import { parseApiEnv } from '../src/lib/env.ts'

const url = process.env.TEST_DATABASE_URL
const local = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)
const SITE = 'http://localhost:5173'
const quiet = { info() {}, warn() {}, error() {} }

const paint = (color: string, width = 600, height = 900) =>
  sharp({ create: { width, height, channels: 4, background: color } })
    .withExif({ IFD3: { GPSLatitude: '13/1 45/1 0/1' } })
    .png()
    .toBuffer()

/** A store in memory, so the test sees exactly which files are left. */
function memoryFiles() {
  const kept = new Map<string, Uint8Array<ArrayBuffer>>()
  const store: FileStore = {
    read: async (name) => {
      const file = kept.get(name)
      return file ? new Blob([file]).stream() : null
    },
    save: async (name, file) => void kept.set(name, file),
    remove: async (name) => void kept.delete(name),
    removeAll: async () => kept.clear(),
  }
  return { kept, store }
}

const storyWith = (portrait: string, backdrop = 'backdrop.dorm-kitchen') =>
  CreatedStory.parse({
    locale: 'th',
    title: 'ยามเฝ้าตึก',
    tagline: 'ห้ามเข้าตึก',
    remix: true,
    cast: [{ id: 'guard', name: 'ลุงยาม', portrait, about: 'ดุแต่ขี้ลืม' }],
    meters: [],
    scenes: [
      {
        id: 'gate',
        name: 'หน้าตึก',
        backdrop,
        lines: [{ who: 'guard', say: 'หยุดก่อน' }],
        after: {
          kind: 'ask',
          prompt: 'จะตอบยังไง',
          options: [
            { id: 'run', label: 'วิ่ง', next: 'finish' },
            { id: 'stay', label: 'ยืนนิ่ง', next: 'finish' },
          ],
        },
      },
    ],
    endings: [{ id: 'end', title: 'จบ', text: 'รอดแล้ว', tone: 'funny' }],
  })

describe.skipIf(!local)('pictures people bring themselves', () => {
  const pool = new Pool({ connectionString: url, max: 5 })
  const { kept, store } = memoryFiles()
  let verdict: { refuse: string | null } | 'down' = { refuse: null }
  const seen: string[] = []
  const app = createApp({
    env: parseApiEnv({
      DATABASE_URL: url ?? 'postgres://unused',
      REDIS_URL: 'redis://unused',
      BETTER_AUTH_SECRET: 'a'.repeat(40),
      ROOM_TOKEN_SECRET: 'b'.repeat(40),
      CREATE_MODE: 'on',
      LLM_MODE: 'openrouter',
      OPENROUTER_API_KEY: 'test',
    }),
    logger: quiet as never,
    pool,
    files: store,
    checkPostgres: async () => ({ ok: true, rttMs: 0 }),
    checkRedis: async () => ({ ok: true, rttMs: 0 }),
    authHandler: () => new Response(null, { status: 404 }),
    billing: { getAuthUserId: async ({ headers }) => headers.get('user') },
    fetchFn: async (_url, init) => {
      const body = String(init?.body)
      const isPicture = body.includes('data:image/webp')
      if (isPicture) seen.push(body)
      if (isPicture && verdict === 'down') return new Response('', { status: 500 })
      const content = JSON.stringify(isPicture ? verdict : { refuse: null })
      return Response.json({ choices: [{ message: { content } }] })
    },
  })
  const [other, full] = [randomUUID(), randomUUID()]
  const users: string[] = [other, full]
  let artist = ''

  const call = (user: string, method: string, path: string, body?: unknown) =>
    app.request(`/api/${path}`, {
      method,
      headers: {
        user,
        origin: SITE,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': randomUUID(),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
  const upload = (user: string, id: string, pose: string, file: Uint8Array) =>
    app.request(`/api/library/pictures/${id}/${pose}`, {
      method: 'PUT',
      headers: { user, origin: SITE, 'Content-Type': 'image/png' },
      body: new Uint8Array(file),
    })
  const bring = async (user = artist, kind = 'character', color = 'red') => {
    const added = await call(user, 'POST', 'library/pictures', {
      kind,
      name: 'ลุงยาม',
      artist: 'พลอย',
      mine: true,
    })
    expect(added.status).toBe(201)
    const { id } = (await added.json()) as { id: string }
    expect((await upload(user, id, 'neutral', await paint(color))).status).toBe(204)
    return id
  }
  const view = (user: string, id: string, file = 'neutral-512.webp') =>
    call(user, 'GET', `pictures/${id.replaceAll('-', '')}/${file}`)
  const save = async (story: CreatedStory) => {
    const saved = SavedStory.parse(await (await call(artist, 'POST', 'my-stories', story)).json())
    const solo = (move: unknown) =>
      call(artist, 'POST', `solo/${saved.slug}`, { locale: 'th', move })
    const start = await solo({ kind: 'start', draft: true })
    const { state } = SoloTurnResponse.parse(await start.json())
    await solo({ kind: 'choice', state, option: 0 })
    return saved
  }
  const publish = (id: string) => call(artist, 'POST', `my-stories/${id}/publish`)
  const library = async (user: string) =>
    LibraryView.parse(await (await call(user, 'GET', 'library')).json())

  beforeAll(async () => {
    await runMigrations(pool)
  })
  // The free plan keeps three stories, so every test has a creator of its own.
  beforeEach(() => {
    artist = randomUUID()
    users.push(artist)
  })
  afterAll(async () => {
    for (const user of users) await call(user, 'DELETE', 'account/data')
    await pool.end()
  })

  test('a picture is drawn anew in every width, without what was hidden in the file', async () => {
    const id = await bring()
    const small = await sharp(await (await view(artist, id)).arrayBuffer()).metadata()
    expect(small).toMatchObject({ format: 'webp', width: 512, height: 512, hasAlpha: true })
    expect(small.exif).toBeUndefined()
    const place = await bring(artist, 'place')
    const wide = await view(artist, place, 'neutral-1536.webp')
    expect(await sharp(await wide.arrayBuffer()).metadata()).toMatchObject({
      width: 1536,
      height: 1024,
    })
    expect((await library(artist)).pictures.find((one) => one.id === id)).toEqual({
      id,
      isDrawn: false,
      isStyle: false,
      recipe: null,
      kind: 'character',
      name: 'ลุงยาม',
      artist: 'พลอย',
      poses: ['neutral'],
    })
  })

  test('only its owner can see, change or remove it before a story with it is out', async () => {
    const id = await bring()
    expect((await view(other, id)).status).toBe(404)
    expect((await view('', id)).status).toBe(404)
    expect((await upload(other, id, 'neutral', await paint('blue'))).status).toBe(404)
    expect((await call(other, 'DELETE', `library/pictures/${id}`)).status).toBe(404)
    expect((await call('', 'GET', 'library')).status).toBe(401)
    expect((await library(other)).pictures).toEqual([])
  })

  test('what is not a picture, or not their own work, is turned away', async () => {
    const id = await bring()
    expect((await upload(artist, id, 'roast-laugh', Buffer.from('<svg/>'))).status).toBe(422)
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')
    expect((await upload(artist, id, 'roast-laugh', svg)).status).toBe(422)
    expect((await upload(artist, id, 'sleeping', await paint('red'))).status).toBe(400)
    const place = await bring(artist, 'place')
    expect((await upload(artist, place, 'roast-laugh', await paint('red'))).status).toBe(400)
    const unowned = { kind: 'character', name: 'x', artist: '', mine: false }
    expect((await call(artist, 'POST', 'library/pictures', unowned)).status).toBe(400)
  })

  test('a published story shows its pictures to everyone and names who drew them', async () => {
    const id = await bring()
    const story = await save(storyWith(ownAsset(id, 'character')))
    expect((await publish(story.id)).status).toBe(200)
    expect((await view('', id)).status).toBe(200)
    // Never drawn roast-laugh, so the face there is stays.
    expect((await view('', id, 'roast-laugh-512.webp')).status).toBe(200)
    const poster = await (await call('', 'GET', `shared-stories/${story.slug}`)).json()
    expect(poster).toMatchObject({ artists: ['พลอย'] })
  })

  test('a face that passed the check cannot be swapped for another', async () => {
    const id = await bring()
    const story = await save(storyWith(ownAsset(id, 'character')))
    expect((await publish(story.id)).status).toBe(200)
    expect((await upload(artist, id, 'neutral', await paint('blue'))).status).toBe(409)

    // One added later is seen by nobody else until it is checked too.
    expect((await upload(artist, id, 'roast-laugh', await paint('blue'))).status).toBe(204)
    const shown = async (user: string) => {
      const file = await (await view(user, id, 'roast-laugh-512.webp')).arrayBuffer()
      const { dominant } = await sharp(file).stats()
      return dominant.b > dominant.r ? 'blue' : 'red'
    }
    expect(await shown('')).toBe('red')
    expect(await shown(artist)).toBe('blue')
  })

  test('a refused picture, or one no AI could look at, keeps the story in', async () => {
    const id = await bring()
    const story = await save(storyWith(ownAsset(id, 'character')))
    verdict = { refuse: 'sexual' }
    const refused = await publish(story.id)
    expect([refused.status, await refused.json()]).toEqual([422, { error: 'CONTENT_REFUSED' }])
    verdict = 'down'
    expect((await publish(story.id)).status).toBe(503)
    expect((await view('', id)).status).toBe(404)
    verdict = { refuse: null }
    seen.length = 0
    expect((await publish(story.id)).status).toBe(200)
    expect(seen).toHaveLength(1)
  })

  test("somebody else's picture cannot be published, and is not copied along", async () => {
    const id = await bring(other)
    const stolen = await save(storyWith(ownAsset(id, 'character')))
    const refused = await publish(stolen.id)
    expect([refused.status, await refused.json()]).toEqual([422, { error: 'PICTURE_GONE' }])

    const [face, place] = [await bring(), await bring(artist, 'place')]
    const mine = await save(storyWith(ownAsset(face, 'character'), ownAsset(place, 'place')))
    await publish(mine.id)
    const copy = await (await call(other, 'GET', `solo/${mine.slug}/copy`)).text()
    expect(copy).toContain('ลุงยาม')
    expect(copy).not.toContain('own.')
    expect(await (await call(artist, 'GET', `solo/${mine.slug}/copy`)).text()).toContain('own.')
  })

  test('removing one that a story uses asks first, then takes every file', async () => {
    const id = await bring()
    const story = await save(storyWith(ownAsset(id, 'character')))
    await publish(story.id)
    const asked = await call(artist, 'DELETE', `library/pictures/${id}`)
    expect([asked.status, await asked.json()]).toEqual([409, { usedIn: ['ยามเฝ้าตึก'] }])
    expect((await call(artist, 'DELETE', `library/pictures/${id}?sure=1`)).status).toBe(204)
    expect([...kept.keys()].filter((name) => name.includes(id))).toEqual([])
  })

  test('uploads at the same moment cannot go past the plan', async () => {
    const ids = await Promise.all(
      Array.from({ length: 22 }, async () => {
        const body = { kind: 'character', name: 'x', artist: '', mine: true }
        const added = await call(full, 'POST', 'library/pictures', body)
        return ((await added.json()) as { id: string }).id
      }),
    )
    const file = await paint('red', 40, 40)
    const statuses = await Promise.all(
      ids.map(async (id) => (await upload(full, id, 'neutral', file)).status),
    )
    expect(statuses.filter((status) => status === 204)).toHaveLength(20)
    expect(statuses.filter((status) => status === 409)).toHaveLength(2)
    expect(await library(full)).toMatchObject({ used: 20, limit: 20 })
    // Nothing is left behind of the two that did not fit.
    const files = [...kept.keys()].filter((name) => ids.some((id) => name.includes(id)))
    expect(files).toHaveLength(20 * 2)
  })

  test('a kept effect comes back as it was, and is neither a picture nor a move', async () => {
    const effect = {
      name: 'กระจกแตก',
      code: 'function draw() {}',
      knobs: [{ id: 'size', label: 'ขนาด', min: 1, max: 9, value: 4 }],
    }
    const { id } = await (await call(artist, 'POST', 'library/effects', effect)).json()
    expect(await library(artist)).toMatchObject({
      effects: [{ id, ...effect }],
      moves: [],
      pictures: [],
      used: 0,
    })
    const bad = { ...effect, knobs: [{ ...effect.knobs[0], value: 10 }] }
    expect((await call(artist, 'POST', 'library/effects', bad)).status).toBe(400)
    await call(artist, 'DELETE', `library/moves/${id}`)
    expect((await library(artist)).effects).toHaveLength(1)
    await call(artist, 'DELETE', `library/effects/${id}`)
    expect((await library(artist)).effects).toEqual([])
  })

  test('a kept move comes back as it was, up to what the plan has room for', async () => {
    const step = { at: 0.5, x: -10, y: 0, size: 150, tilt: 4, pose: 'roast-laugh' }
    const move = { name: 'พุ่ง', steps: [step], jerky: true }
    const added = await call(artist, 'POST', 'library/moves', move)
    const { id } = (await added.json()) as { id: string }
    expect((await library(artist)).moves).toEqual([{ id, ...move }])
    expect((await library(other)).moves).toEqual([])
    const bad = { ...move, steps: [{ ...step, at: 2 }] }
    expect((await call(artist, 'POST', 'library/moves', bad)).status).toBe(400)
    for (let i = 1; i < 10; i++) await call(artist, 'POST', 'library/moves', move)
    expect((await call(artist, 'POST', 'library/moves', move)).status).toBe(409)
    await call(other, 'DELETE', `library/moves/${id}`)
    expect((await library(artist)).moves).toHaveLength(10)
    await call(artist, 'DELETE', `library/moves/${id}`)
    expect((await library(artist)).moves).toHaveLength(9)
  })

  test('the AI is told of own pictures by name, and only of those', async () => {
    const id = await bring()
    await bring(other)
    const shelf = shelfWith(await withUserScope(pool, artist, (db) => listOwnThings(db, artist)))
    const asset = ownAsset(id, 'character')
    expect(shelf.own).toBe(`As portrait:\n${asset} = ลุงยาม (only drawn neutral)`)
    expect([shelf.has(asset), shelf.has(ownAsset(randomUUID(), 'character'))]).toEqual([
      true,
      false,
    ])
  })

  test('deleting the account takes the files along', async () => {
    const id = await bring(other)
    expect((await call(other, 'DELETE', 'account/data')).status).toBe(200)
    expect([...kept.keys()].filter((name) => name.includes(id))).toEqual([])
  })
})
