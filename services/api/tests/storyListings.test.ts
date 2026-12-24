import { randomUUID } from 'node:crypto'
import { CreatedStory, ListedPage, ReviewItem, StoryListing } from '@ep/contracts'
import { Hono } from 'hono'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { withUserScope } from '../src/adapters/postgres.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { AppError } from '../src/lib/errors.ts'
import { deleteAllUserAccountData } from '../src/routes/account.ts'
import { registerAgeRoutes } from '../src/routes/age.ts'
import {
  addStory,
  findPublishedStory,
  registerCreatedStoryRoutes,
} from '../src/routes/createdStories.ts'
import { registerStoryListingRoutes } from '../src/routes/storyListings.ts'

const url = process.env.TEST_DATABASE_URL
const local = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)

const story = (title: string, adult = false) =>
  CreatedStory.parse({
    locale: 'th',
    title,
    tagline: 'แมวเห็นทุกอย่าง',
    ...(adult && { adult }),
    cast: [{ id: 'mom', name: 'แม่', portrait: 'avatar.f2-cafe', about: 'ดุแต่ใจดี' }],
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
        },
      },
    ],
    endings: [{ id: 'end', title: 'จบ', text: 'ล้างจาน', tone: 'funny' }],
  })

describe.skipIf(!local)('the public page of stories people made', () => {
  const pool = new Pool({ connectionString: url, max: 5 })
  const [creator, reviewer, player] = [randomUUID(), randomUUID(), randomUUID()]
  const getUserId = async (req: Request) => req.headers.get('user') || null
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((error, c) => {
    if (error instanceof AppError) return c.json({ error: error.code }, error.status)
    throw error
  })
  registerCreatedStoryRoutes(app, {
    pool,
    getAuthUserId: getUserId,
    createEnabled: true,
    limitsOf: async () => ({
      stories: 50,
      pictures: 1,
      moves: 1,
      connectorEdits: 1,
      styles: 0,
    }),
    whyNot: async () => null,
    clearPictures: async () => [],
  })
  registerAgeRoutes(app, { pool, getUserId })
  registerStoryListingRoutes(app, { pool, getUserId, reviewers: [reviewer], secret: 'test' })

  const call = (user: string, method: string, path: string, body?: unknown) =>
    app.request(`/api/${path}`, {
      method,
      headers: { user, 'content-type': 'application/json', 'x-forwarded-for': randomUUID() },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
  const publish = async (id: string, draft: CreatedStory) => {
    await withUserScope(pool, creator, (db) =>
      db.query('UPDATE created_stories SET draft=$2,finished=true WHERE id=$1', [id, draft]),
    )
    expect((await call(creator, 'POST', `my-stories/${id}/publish`)).status).toBe(200)
  }
  const published = async (title: string, adult = false) => {
    const draft = story(title, adult)
    const { id, slug } = await withUserScope(pool, creator, (db) =>
      addStory(db, creator, randomUUID(), draft, null),
    )
    await publish(id, draft)
    return { id, slug }
  }
  const listing = async (method: string, id: string, user = creator) =>
    StoryListing.parse(await (await call(user, method, `my-stories/${id}/listing`)).json())
  const page = async (user = '') =>
    ListedPage.parse(await (await call(user, 'GET', 'listed-stories?locale=th')).json())
  const isOnPage = async (slug: string, user?: string) =>
    (await page(user)).stories.some((one) => one.slug === slug)
  const queue = async () =>
    ReviewItem.array().parse(await (await call(reviewer, 'GET', 'story-reviews')).json())
  const waiting = async (slug: string) => (await queue()).find((item) => item.slug === slug)
  const decide = (slug: string, decision: string, version = 1, user: string = reviewer) =>
    call(user, 'POST', `story-reviews/${slug}`, { decision, version, reason: 'เพราะ' })
  const report = (slug: string, user = '') =>
    call(user, 'POST', `shared-stories/${slug}/report`, { kind: 'violent', note: 'น่ากลัวไป' })

  beforeAll(async () => {
    await runMigrations(pool)
    await call(creator, 'PUT', 'age', { born: '1990-01-01' })
  })
  afterAll(async () => {
    for (const user of [creator, reviewer, player]) await deleteAllUserAccountData(pool, user)
    await pool.end()
  })

  test('a story is on the page once a reviewer let it, and off it when its creator wants', async () => {
    const { id, slug } = await published('ขอขึ้น')
    expect(await listing('GET', id)).toEqual({ state: 'link', reason: null })
    expect((await call(player, 'PUT', `my-stories/${id}/listing`)).status).toBe(404)
    expect(await listing('PUT', id)).toMatchObject({ state: 'waiting' })
    expect(await isOnPage(slug)).toBe(false)
    expect(await waiting(slug)).toMatchObject({ version: 1, story: { title: 'ขอขึ้น' }, reports: [] })
    expect((await decide(slug, 'list')).status).toBe(204)
    expect(await waiting(slug)).toBeUndefined()
    expect((await page()).stories.find((one) => one.slug === slug)).toMatchObject({
      title: 'ขอขึ้น',
      portrait: 'avatar.f2-cafe',
      party: true,
      plays: 0,
    })
    expect(await listing('DELETE', id)).toMatchObject({ state: 'link' })
    expect(await isOnPage(slug)).toBe(false)
  })

  test('only a reviewer can see the queue or decide', async () => {
    const { id, slug } = await published('ของคนอื่น')
    await listing('PUT', id)
    for (const user of ['', creator, player] as string[]) {
      expect((await call(user, 'GET', 'story-reviews')).status).toBe(404)
      expect((await decide(slug, 'list', 1, user)).status).toBe(404)
    }
    expect(await isOnPage(slug)).toBe(false)
  })

  test('a new version leaves the page until somebody has read it', async () => {
    const { id, slug } = await published('ฉบับแรก')
    await listing('PUT', id)
    await decide(slug, 'list')
    await publish(id, story('ฉบับสอง'))
    expect(await isOnPage(slug)).toBe(false)
    expect((await decide(slug, 'list', 1)).status).toBe(409)
    expect((await decide(slug, 'list', 2)).status).toBe(204)
    expect(await isOnPage(slug)).toBe(true)
  })

  test('a story nobody asked to list cannot be listed, and a refused one says why', async () => {
    const { id, slug } = await published('ไม่ผ่าน')
    await report(slug)
    expect((await decide(slug, 'list')).status).toBe(409)
    await listing('PUT', id)
    await decide(slug, 'refuse')
    expect(await listing('PUT', id)).toEqual({ state: 'refused', reason: 'เพราะ' })
    await publish(id, story('แก้แล้ว'))
    expect(await listing('PUT', id)).toMatchObject({ state: 'waiting' })
  })

  test('three people take a story off the page, one person pressing three times does not', async () => {
    const { id, slug } = await published('โดนรายงาน')
    await listing('PUT', id)
    await decide(slug, 'list')
    for (let press = 0; press < 3; press++) expect((await report(slug, player)).status).toBe(204)
    expect(await isOnPage(slug)).toBe(true)
    expect((await waiting(slug))?.reports).toEqual([{ kind: 'violent', note: 'น่ากลัวไป' }])
    await report(slug)
    await report(slug)
    expect(await isOnPage(slug)).toBe(false)
    expect((await decide(slug, 'list')).status).toBe(204)
    expect(await waiting(slug)).toBeUndefined()
    expect(await isOnPage(slug)).toBe(true)
  })

  test('a reported story that is only shared by link can be kept or blocked', async () => {
    const { id, slug } = await published('แค่ลิงก์')
    await report(slug)
    expect(await waiting(slug)).toMatchObject({ state: 'link' })
    await decide(slug, 'keep')
    expect(await waiting(slug)).toBeUndefined()
    expect(await findPublishedStory(pool, slug)).not.toBeNull()
    await decide(slug, 'block')
    expect(await findPublishedStory(pool, slug)).toBeNull()
    expect(await findPublishedStory(pool, slug, 1)).toBeNull()
    await withUserScope(pool, creator, (db) =>
      db.query('UPDATE created_stories SET draft=$2 WHERE id=$1', [id, story('ลองใหม่')]),
    )
    expect((await call(creator, 'POST', `my-stories/${id}/publish`)).status).toBe(422)
  })

  test('stories for adults are listed only for people who confirmed their age', async () => {
    const { id, slug } = await published('ผู้ใหญ่', true)
    await listing('PUT', id)
    await decide(slug, 'list')
    expect(await isOnPage(slug)).toBe(false)
    expect(await isOnPage(slug, player)).toBe(false)
    expect(await isOnPage(slug, creator)).toBe(true)
  })

  test('the page goes on where it stopped, and refuses a place it does not know', async () => {
    const { id, slug } = await published('หน้าถัดไป')
    await listing('PUT', id)
    await decide(slug, 'list')
    const { stories } = await page()
    expect(stories[0]?.slug).toBe(slug)
    const { rows } = await pool.query(
      'SELECT to_char(decided_at AT TIME ZONE \'UTC\',\'YYYY-MM-DD"T"HH24:MI:SS.US"Z"\') AS at FROM story_listings WHERE slug=$1',
      [slug],
    )
    const after = encodeURIComponent(`${rows[0].at}_${slug}`)
    const rest = await call('', 'GET', `listed-stories?locale=th&after=${after}`)
    const { stories: older } = ListedPage.parse(await rest.json())
    expect(older.map((one) => one.slug)).toEqual(stories.slice(1).map((one) => one.slug))
    expect((await call('', 'GET', 'listed-stories?locale=th&after=nope')).status).toBe(400)
  })
})
