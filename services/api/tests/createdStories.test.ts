import { randomUUID } from 'node:crypto'
import { SavedStory, SoloTurnResponse, StoryCard, StoryPoster } from '@ep/contracts'
import { Hono } from 'hono'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { runMigrations } from '../src/db/migrate.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { deleteAllUserAccountData } from '../src/routes/account.ts'
import {
  createdStorySource,
  MAX_STORIES_PER_USER,
  registerCreatedStoryRoutes,
} from '../src/routes/createdStories.ts'
import { registerSoloRoutes } from '../src/routes/solo.ts'

const url = process.env.TEST_DATABASE_URL
const local = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)

const story = (title = 'เค้กวันเกิดแม่') => ({
  locale: 'th',
  title,
  tagline: 'แมวเห็นทุกอย่าง',
  cast: [
    { id: 'mom', name: 'แม่', portrait: 'avatar.f2-cafe', about: 'ดุแต่ใจดี', secret: 'กินเค้กเอง' },
  ],
  meters: [],
  scenes: [
    {
      id: 'kitchen',
      name: 'ครัว',
      backdrop: 'backdrop.dorm-kitchen',
      lines: [{ who: 'mom', say: 'เค้กหายไปไหน' }],
      after: {
        kind: 'ask',
        prompt: 'จะตอบยังไง',
        options: [
          { id: 'cat', label: 'แมวกิน', next: 'finish' },
          { id: 'me', label: 'หนูเอง', next: 'finish' },
        ],
        say: { to: 'mom', believed: { next: 'finish' }, doubted: { next: 'finish' } },
      },
    },
  ],
  endings: [{ id: 'end', title: 'จบ', text: 'ล้างจานหนึ่งเดือน', tone: 'funny' }],
})

describe.skipIf(!local)('stories people make', () => {
  const pool = new Pool({ connectionString: url, max: 5 })
  const [owner, other] = [randomUUID(), randomUUID()]
  const getUserId = async (req: Request) => req.headers.get('user')
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((error, c) => {
    if (error instanceof AppError) return c.json({ error: error.code }, error.status)
    throw error
  })
  registerCreatedStoryRoutes(app, { pool, getAuthUserId: getUserId, createEnabled: true })
  registerSoloRoutes(app, {
    env: parseApiEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
      REDIS_URL: 'redis://127.0.0.1:6379',
      BETTER_AUTH_SECRET: 'test-only-auth-secret-placeholder-value',
      ROOM_TOKEN_SECRET: 'test-only-room-secret-placeholder-value',
    }),
    getUserId,
    created: createdStorySource(pool, getUserId),
  })
  const call = (
    user: string,
    method: string,
    path: string,
    body?: unknown,
    key: string = randomUUID(),
  ) =>
    app.request(`/api/${path}`, {
      method,
      headers: { user, 'Content-Type': 'application/json', 'X-Idempotency-Key': key },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
  const save = async (body: unknown = story(), user = owner, key?: string) => {
    const response = await call(user, 'POST', 'my-stories', body, key)
    expect(response.status).toBe(201)
    return SavedStory.parse(await response.json())
  }
  const turn = async (user: string, slug: string, move: unknown, locale = 'th') => {
    const response = await call(user, 'POST', `solo/${slug}`, { locale, move })
    return { status: response.status, body: await response.json() }
  }
  const playDraft = async (slug: string) => {
    const { body } = await turn(owner, slug, { kind: 'start', draft: true })
    return turn(owner, slug, {
      kind: 'choice',
      state: SoloTurnResponse.parse(body).state,
      option: 0,
    })
  }
  const publish = (id: string, user = owner) => call(user, 'POST', `my-stories/${id}/publish`)

  beforeAll(async () => {
    await runMigrations(pool)
  })
  afterAll(async () => {
    for (const user of [owner, other]) await deleteAllUserAccountData(pool, user)
    await pool.end()
  })

  test('only the creator can read, change or publish a draft', async () => {
    expect((await call('', 'GET', 'my-stories')).status).toBe(401)
    const { id, slug } = await save()
    expect((await call(other, 'GET', `my-stories/${id}`)).status).toBe(404)
    expect((await call(other, 'PUT', `my-stories/${id}`, story())).status).toBe(404)
    expect((await call(other, 'DELETE', `my-stories/${id}`)).status).toBe(404)
    expect((await publish(id, other)).status).toBe(404)
    expect((await turn(other, slug, { kind: 'start', draft: true })).status).toBe(404)
    expect((await call('', 'GET', `shared-stories/${slug}`)).status).toBe(404)
    expect((await turn('', slug, { kind: 'start' })).status).toBe(404)
  })

  test('saving again after a lost answer does not make a second story', async () => {
    const key = randomUUID()
    const first = await save(story('ซ้ำ'), owner, key)
    expect((await save(story('ซ้ำ'), owner, key)).id).toBe(first.id)
    const cards = StoryCard.array().parse(await (await call(owner, 'GET', 'my-stories')).json())
    expect(cards.filter(({ title }) => title === 'ซ้ำ')).toHaveLength(1)
  })

  test('publishing asks for a finished playthrough and a story without problems', async () => {
    const { id, slug } = await save()
    expect((await publish(id)).status).toBe(422)
    expect((await playDraft(slug)).body.next.kind).toBe('ending')
    await call(owner, 'PUT', `my-stories/${id}`, story(''))
    expect((await publish(id)).status).toBe(422)
    await call(owner, 'PUT', `my-stories/${id}`, story())
    expect(SavedStory.parse(await (await publish(id)).json())).toMatchObject({ version: 1 })
    expect(SavedStory.parse(await (await publish(id)).json())).toMatchObject({ version: 1 })
  })

  test('someone in the middle keeps the version they started', async () => {
    const { id, slug } = await save(story('แรก'))
    await playDraft(slug)
    await publish(id)
    const before = await turn('', slug, { kind: 'start' }, 'en')
    expect(before.body).toMatchObject({ title: 'แรก', state: { version: 1 } })
    await call(owner, 'PUT', `my-stories/${id}`, story('ใหม่'))
    expect((await turn('', slug, { kind: 'start' })).body.title).toBe('แรก')
    await publish(id)
    expect((await turn('', slug, { kind: 'start' })).body.title).toBe('ใหม่')
    const move = { kind: 'choice', state: before.body.state, option: 1 }
    expect((await turn('', slug, move)).body).toMatchObject({ title: 'แรก', next: { id: 'e-end' } })
  })

  test('the poster keeps secrets, and a deleted story is gone', async () => {
    const { id, slug } = await save()
    await playDraft(slug)
    await publish(id)
    const poster = await (await call('', 'GET', `shared-stories/${slug}`)).json()
    expect(StoryPoster.parse(poster)).toMatchObject({ endings: 1 })
    expect(JSON.stringify(poster)).not.toContain('กินเค้กเอง')
    expect((await call(owner, 'DELETE', `my-stories/${id}`)).status).toBe(204)
    expect((await turn('', slug, { kind: 'start' })).status).toBe(404)
  })

  test('an excuse can be tried on a story that is not saved', async () => {
    const attempt = { story: story(''), scene: 'kitchen', text: 'แมวมันหิวมากเลยแม่ ห้ามไม่ทัน' }
    expect((await call('', 'POST', 'my-stories/try', attempt)).status).toBe(401)
    const tried = await call(owner, 'POST', 'my-stories/try', attempt)
    expect(SoloTurnResponse.parse(await tried.json()).verdict).toEqual({ believed: true })
    const nowhere = { ...attempt, scene: 'nowhere' }
    expect((await call(owner, 'POST', 'my-stories/try', nowhere)).status).toBe(422)
  })

  test('bad input, unsafe words and too many stories are refused', async () => {
    expect((await call(owner, 'POST', 'my-stories', { title: 'x' })).status).toBe(400)
    expect((await call(owner, 'POST', 'my-stories', story('nsfw'))).status).toBe(422)
    const keys = Array.from({ length: MAX_STORIES_PER_USER + 2 }, () => randomUUID())
    const statuses: number[] = []
    for (const key of keys)
      statuses.push((await call(other, 'POST', 'my-stories', story(), key)).status)
    expect(statuses.filter((status) => status === 201)).toHaveLength(MAX_STORIES_PER_USER)
    expect(statuses.at(-1)).toBe(409)
  })

  test('deleting the account takes the stories along', async () => {
    const { slug, id } = await save()
    await playDraft(slug)
    await publish(id)
    await deleteAllUserAccountData(pool, owner)
    expect((await call('', 'GET', `shared-stories/${slug}`)).status).toBe(404)
  })
})
