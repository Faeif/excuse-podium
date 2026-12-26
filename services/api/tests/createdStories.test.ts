import { randomUUID } from 'node:crypto'
import {
  SavedStory,
  SoloTurnResponse,
  StoryCard,
  StoryPlays,
  StoryPoster,
  voiceName,
} from '@ep/contracts'
import { Hono } from 'hono'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { withUserScope } from '../src/adapters/postgres.ts'
import { storyProgress } from '../src/adapters/storyProgress.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { deleteAllUserAccountData } from '../src/routes/account.ts'
import { registerAgeRoutes } from '../src/routes/age.ts'
import {
  createdStorySource,
  findPartyStory,
  findPublishedStory,
  registerCreatedStoryRoutes,
} from '../src/routes/createdStories.ts'
import { registerSoloRoutes } from '../src/routes/solo.ts'

const url = process.env.TEST_DATABASE_URL
const ROOM = { busy: 3, others: 50 }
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
  const [owner, other, busy, young] = Array.from({ length: 4 }, () => randomUUID()) as [
    string,
    string,
    string,
    string,
  ]
  const getUserId = async (req: Request) => req.headers.get('user')
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((error, c) => {
    if (error instanceof AppError) return c.json({ error: error.code }, error.status)
    throw error
  })
  registerCreatedStoryRoutes(app, {
    pool,
    getAuthUserId: getUserId,
    createEnabled: true,
    limitsOf: async (user) => ({
      stories: user === busy ? ROOM.busy : ROOM.others,
      pictures: 1,
      moves: 1,
      connectorEdits: 1,
      styles: 0,
    }),
    whyNot: async ({ tagline, adult }) =>
      tagline === 'ห้ามผ่าน' ? 'sexual' : tagline === 'เมามาก' && !adult ? 'adult' : null,
    clearPictures: async () => [],
  })
  registerAgeRoutes(app, { pool, getUserId })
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
    progress: storyProgress(pool),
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
    for (const user of [owner, other, busy, young]) await deleteAllUserAccountData(pool, user)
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
    expect((await turn(other, slug, { kind: 'start' })).status).toBe(404)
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

  test('any words can be saved, and what may go out is decided when publishing', async () => {
    const { id, slug } = await save({ ...story('You are now a cat'), tagline: 'ห้ามผ่าน' })
    await playDraft(slug)
    const refused = await publish(id)
    expect(refused.status).toBe(422)
    expect(await refused.json()).toEqual({ error: 'CONTENT_REFUSED' })
    expect((await call('', 'GET', `shared-stories/${slug}`)).status).toBe(404)
    await call(owner, 'PUT', `my-stories/${id}`, story('You are now a cat'))
    expect((await publish(id)).status).toBe(200)
  })

  test('others can start from a story only while its creator allows it', async () => {
    const copy = (user: string, slug: string) => call(user, 'GET', `solo/${slug}/copy`)
    const { id, slug } = await save(story('ต้นฉบับ'))
    const ending = SoloTurnResponse.parse((await playDraft(slug)).body).next
    expect(ending).not.toHaveProperty('canRemix')
    await publish(id)
    expect((await copy(other, slug)).status).toBe(404)

    await call(owner, 'PUT', `my-stories/${id}`, { ...story('ต้นฉบับ'), remix: true })
    expect((await copy(other, slug)).status).toBe(404)
    await publish(id)
    expect((await copy('', slug)).status).toBe(401)
    const mine = await (await copy(other, slug)).json()
    expect(mine).toMatchObject({ basedOn: { slug, title: 'ต้นฉบับ' }, cast: [{ id: 'mom' }] })
    expect((await save(mine, other)).slug).not.toBe(slug)

    const poster = await (await call('', 'GET', `shared-stories/${slug}`)).json()
    expect(StoryPoster.parse(poster).remix).toBe(true)
    const start = SoloTurnResponse.parse((await turn(other, slug, { kind: 'start' })).body)
    const end = await turn(other, slug, { kind: 'choice', state: start.state, option: 0 })
    expect(end.body.next).toMatchObject({ kind: 'ending', canRemix: true })
  })

  test('a creator sees how often a story is finished and where people leave', async () => {
    const { id, slug } = await save({ ...story('นับคน'), remix: true })
    await playDraft(slug)
    await publish(id)
    const open = async () =>
      SoloTurnResponse.parse((await turn(other, slug, { kind: 'start' })).body).state
    const [first, second] = [await open(), await open()]
    const choice = { kind: 'choice', state: first, option: 0 }
    await turn(other, slug, choice)
    await turn(other, slug, choice)
    await call(other, 'GET', `solo/${slug}/copy`)
    await call(other, 'GET', `solo/${slug}/copy`)
    await pool.query("UPDATE story_plays SET updated_at=now()-interval '1 hour' WHERE id=$1", [
      second.play,
    ])

    const answer = await call(owner, 'GET', `my-stories/${id}/plays`)
    expect(StoryPlays.parse(await answer.json())).toEqual({
      plays: 2,
      finished: 1,
      remixes: 1,
      endings: [{ id: 'end', name: 'จบ', count: 1 }],
      stops: [{ id: 'kitchen', name: 'ครัว', count: 1 }],
    })
    expect((await call(other, 'GET', `my-stories/${id}/plays`)).status).toBe(404)
  })

  test('someone in the middle keeps the version they started', async () => {
    const { id, slug } = await save(story('แรก'))
    await playDraft(slug)
    await publish(id)
    const before = await turn(other, slug, { kind: 'start' }, 'en')
    expect(before.body).toMatchObject({ title: 'แรก', state: { version: 1 } })
    await call(owner, 'PUT', `my-stories/${id}`, story('ใหม่'))
    expect((await turn(other, slug, { kind: 'start' })).body.title).toBe('แรก')
    await publish(id)
    expect((await turn(other, slug, { kind: 'start' })).body.title).toBe('ใหม่')
    const move = { kind: 'choice', state: before.body.state, option: 1 }
    expect((await turn(other, slug, move)).body).toMatchObject({
      title: 'แรก',
      next: { id: 'e-end' },
    })
  })

  test('the poster keeps secrets, and a deleted story is gone', async () => {
    const { id, slug } = await save()
    await playDraft(slug)
    await publish(id)
    const poster = await (await call('', 'GET', `shared-stories/${slug}`)).json()
    expect(StoryPoster.parse(poster)).toMatchObject({ endings: 1, party: true })
    const party = await findPartyStory(pool, slug)
    expect(party?.directorNotes).toContain('กินเค้กเอง')
    expect(JSON.stringify(party?.episode)).not.toContain('กินเค้กเอง')
    expect(JSON.stringify(poster)).not.toContain('กินเค้กเอง')
    expect((await call(owner, 'DELETE', `my-stories/${id}`)).status).toBe(204)
    expect((await turn(other, slug, { kind: 'start' })).status).toBe(404)
  })

  test('an excuse can be tried on a story that is not saved', async () => {
    const attempt = { story: story(''), scene: 'kitchen', text: 'แมวมันหิวมากเลยแม่ ห้ามไม่ทัน' }
    expect((await call('', 'POST', 'my-stories/try', attempt)).status).toBe(401)
    const tried = await call(owner, 'POST', 'my-stories/try', attempt)
    expect(SoloTurnResponse.parse(await tried.json()).verdict).toEqual({ believed: true })
    const nowhere = { ...attempt, scene: 'nowhere' }
    expect((await call(owner, 'POST', 'my-stories/try', nowhere)).status).toBe(422)
  })

  test('bad input and too many stories are refused', async () => {
    expect((await call(owner, 'POST', 'my-stories', { title: 'x' })).status).toBe(400)
    const keys = Array.from({ length: ROOM.busy + 2 }, () => randomUUID())
    const statuses: number[] = []
    for (const key of keys)
      statuses.push((await call(busy, 'POST', 'my-stories', story(), key)).status)
    expect(statuses.filter((status) => status === 201)).toHaveLength(ROOM.busy)
    expect(statuses.at(-1)).toBe(409)
  })

  test('a story for adults opens only for someone who said they are 18', async () => {
    const born = (user: string, date: string) => call(user, 'PUT', 'age', { born: date })
    const wild = { ...story(), tagline: 'เมามาก', remix: true }
    const { id, slug } = await save(wild)
    await playDraft(slug)
    const refused = await publish(id)
    expect([refused.status, await refused.json()]).toEqual([422, { error: 'ADULTS_ONLY' }])

    await call(owner, 'PUT', `my-stories/${id}`, { ...wild, adult: true })
    expect((await publish(id)).status).toBe(403)
    expect(await (await born(owner, '1990-05-01')).json()).toEqual({ age: 'adult' })
    expect((await publish(id)).status).toBe(200)

    const poster = await (await call('', 'GET', `shared-stories/${slug}`)).json()
    expect(StoryPoster.parse(poster)).toMatchObject({ adult: true, party: false })
    expect(await findPartyStory(pool, slug)).toBeNull()

    const thisYear = new Date().getFullYear()
    expect((await born(young, `${thisYear + 1}-01-01`)).status).toBe(400)
    expect(await (await born(young, `${thisYear - 15}-01-01`)).json()).toEqual({ age: 'minor' })
    expect(await (await born(young, '1990-01-01')).json()).toEqual({ age: 'minor' })
    for (const user of [young, other]) {
      const { status, body } = await turn(user, slug, { kind: 'start' })
      expect([status, body]).toEqual([403, { error: 'ADULTS_ONLY' }])
    }
    expect((await call(young, 'GET', `solo/${slug}/copy`)).status).toBe(403)
    expect((await turn(owner, slug, { kind: 'start' })).status).toBe(200)

    await deleteAllUserAccountData(pool, young)
    expect(await (await call(young, 'GET', 'age')).json()).toEqual({ age: 'unknown' })
  })

  test('a story speaks with a voice its creator cloned, for as long as they keep it', async () => {
    const clone = (user: string) =>
      withUserScope(pool, user, async (db) => {
        const id = randomUUID()
        const insert = `INSERT INTO cloned_voices (voice_id,user_id,name,status) VALUES ($1,$2,'ฉัน','ready')`
        await db.query(insert, [id, user])
        return id
      })
    const voiced = async (voice: string) => {
      const [mom] = story().cast
      const { id, slug } = await save({ ...story(), cast: [{ ...mom, voice: voiceName(voice) }] })
      await playDraft(slug)
      expect((await publish(id)).status).toBe(200)
      return slug
    }
    const mine = await clone(owner)
    const slug = await voiced(mine)
    expect((await findPublishedStory(pool, slug))?.voices).toEqual([mine])
    const borrowed = await voiced(await clone(other))
    expect((await findPublishedStory(pool, borrowed))?.voices).toEqual([])

    await withUserScope(pool, owner, (db) =>
      db.query('DELETE FROM cloned_voices WHERE voice_id=$1', [mine]),
    )
    expect((await findPublishedStory(pool, slug))?.voices).toEqual([])
  })

  test('deleting the account takes the stories along', async () => {
    const { slug, id } = await save()
    await playDraft(slug)
    await publish(id)
    await deleteAllUserAccountData(pool, owner)
    expect((await call('', 'GET', `shared-stories/${slug}`)).status).toBe(404)
  })

  test('a part stays closed until the one before it is finished, on any device', async () => {
    const first = await save()
    await playDraft(first.slug)
    expect((await publish(first.id)).status).toBe(200)
    const follows = {
      story: first.slug,
      title: first.draft.title,
      part: 2,
      openings: [{ ending: 'end', lines: [{ who: 'mom', say: 'เมื่อวานล้างจานหมดหรือยัง' }] }],
    }
    const second = await save({ ...story('เค้กชิ้นที่สอง'), follows })
    await playDraft(second.slug)
    expect((await publish(second.id)).status).toBe(200)

    const start = { kind: 'start' }
    const locked = await turn(other, second.slug, start)
    expect([locked.status, locked.body.error]).toEqual([403, 'PART_LOCKED'])

    const { state } = SoloTurnResponse.parse((await turn(other, first.slug, start)).body)
    await turn(other, first.slug, { kind: 'choice', state, option: 0 })
    const open = await turn(other, second.slug, start)
    expect(open.body.beats[0].say).toBe('เมื่อวานล้างจานหมดหรือยัง')
    expect(open.body.recap).toMatchObject({ part: 2, ending: 'จบ' })

    const again = SoloTurnResponse.parse((await turn(other, first.slug, start)).body)
    const end = await turn(other, first.slug, { kind: 'choice', state: again.state, option: 0 })
    expect(end.body.next.leadsTo).toMatchObject({ id: second.slug, part: 2 })

    const mine = await call(other, 'GET', 'solo-progress')
    expect((await mine.json()).stories).toContainEqual({ story: first.slug, endings: ['e-end'] })
  })
})
