import { randomUUID } from 'node:crypto'
import {
  CreatedStory,
  CreatorPage,
  CreatorRanking,
  ListedPage,
  OwnCreator,
  PopularStories,
  ReviewItem,
  StoryListing,
  StoryStanding,
} from '@ep/contracts'
import { loadPenNames } from '@ep/scenarios'
import { Hono } from 'hono'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { withUserScope } from '../src/adapters/postgres.ts'
import { recordTurn } from '../src/adapters/storyPlays.ts'
import { PostgresWalletStore } from '../src/adapters/wallet.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { AppError } from '../src/lib/errors.ts'
import { deleteAllUserAccountData } from '../src/routes/account.ts'
import { registerAgeRoutes } from '../src/routes/age.ts'
import {
  addStory,
  findPublishedStory,
  registerCreatedStoryRoutes,
} from '../src/routes/createdStories.ts'
import { registerCreatorRoutes } from '../src/routes/creators.ts'
import { registerStoryListingRoutes } from '../src/routes/storyListings.ts'

const url = process.env.TEST_DATABASE_URL
const local = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)

const story = (title: string, adult = false, genre?: CreatedStory['genre']) =>
  CreatedStory.parse({
    locale: 'th',
    title,
    tagline: 'แมวเห็นทุกอย่าง',
    ...(adult && { adult }),
    ...(genre && { genre }),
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
  const wallets = new PostgresWalletStore(pool)
  registerCreatorRoutes(app, { pool, getUserId, walletStore: wallets })

  let fakeIpSeq = 1
  const call = (user: string, method: string, path: string, body?: unknown) =>
    app.request(`/api/${path}`, {
      method,
      headers: {
        user,
        'content-type': 'application/json',
        'x-forwarded-for': `203.0.113.${(fakeIpSeq++ % 250) + 1}`,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
  const publish = async (id: string, draft: CreatedStory) => {
    await withUserScope(pool, creator, (db) =>
      db.query('UPDATE created_stories SET draft=$2,finished=true WHERE id=$1', [id, draft]),
    )
    expect((await call(creator, 'POST', `my-stories/${id}/publish`)).status).toBe(200)
  }
  const published = async (title: string, adult = false, genre?: CreatedStory['genre']) => {
    const draft = story(title, adult, genre)
    const { id, slug } = await withUserScope(pool, creator, (db) =>
      addStory(db, creator, randomUUID(), draft, null),
    )
    await publish(id, draft)
    return { id, slug }
  }
  const listing = async (method: string, id: string, user = creator) =>
    StoryListing.parse(await (await call(user, method, `my-stories/${id}/listing`)).json())
  const page = async (user = '', more = '') =>
    ListedPage.parse(await (await call(user, 'GET', `listed-stories?locale=th${more}`)).json())
  const listed = async (title: string, genre?: CreatedStory['genre']) => {
    const made = await published(title, false, genre)
    await listing('PUT', made.id)
    await decide(made.slug, 'list')
    return made
  }
  const profile = { name: 'ครูดึก', face: 'avatar.f2-cafe', greeting: 'มาแถกันเถอะ' }
  const becomeCreator = async (pinned: string | null = null) =>
    OwnCreator.parse(await (await call(creator, 'PUT', 'creator', { ...profile, pinned })).json())
  const standing = async (slug: string, user = '') =>
    StoryStanding.parse(await (await call(user, 'GET', `shared-stories/${slug}/standing`)).json())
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

  test('what a creator says about themselves is kept, and has to be fit for everybody', async () => {
    const more = { about: 'เขียนตอนตีสาม', home: 'backdrop.temple-fair', frame: 'drama' }
    const save = (change: object) => call(creator, 'PUT', 'creator', { ...profile, ...change })
    expect(await (await save(more)).json()).toMatchObject({ ...profile, ...more })
    expect((await save({ about: 'ลามก' })).status).toBe(422)
    expect((await save({ home: 'avatar.x1-cat' })).status).toBe(400)
    expect(await (await call(creator, 'GET', 'creator')).json()).toMatchObject(more)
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

  test('the order stays as it was when somebody began to scroll', async () => {
    const first = await listed('มาก่อน')
    const second = await listed('มาทีหลัง')
    const { rows } = await pool.query(
      `SELECT to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS now`,
    )
    const from = `&sort=new&after=${encodeURIComponent(`${rows[0].now}_99999999999_${second.slug}`)}`
    const before = await page('', from)
    expect(before.stories[0]?.slug).toBe(second.slug)
    await call(player, 'PUT', `shared-stories/${first.slug}/heart`)
    const late = await listed('ขึ้นระหว่างเลื่อน')
    expect(await page('', from)).toEqual(before)
    expect((await page('', '&sort=new')).stories[0]?.slug).toBe(late.slug)
    expect((await call('', 'GET', 'listed-stories?locale=th&after=nope')).status).toBe(400)
  })

  test('hearts and finished plays lift a story, and one genre is shown when asked for', async () => {
    const quiet = await listed('เงียบ', 's08-family-squad')
    const loved = await listed('คนรัก', 's08-family-squad')
    await pool.query(
      "UPDATE story_listings SET decided_at=now()-interval '1 day' WHERE slug=ANY($1)",
      [[quiet.slug, loved.slug]],
    )
    await call(player, 'PUT', `shared-stories/${quiet.slug}/heart`)
    await call(player, 'DELETE', `shared-stories/${quiet.slug}/heart`)
    for (let press = 0; press < 2; press++)
      await call(player, 'PUT', `shared-stories/${loved.slug}/heart`)
    const { stories } = await page('', '&genre=s08-family-squad')
    expect(stories.map(({ slug, hearts }) => [slug, hearts])).toEqual([
      [loved.slug, 1],
      [quiet.slug, 0],
    ])
  })

  test('a creator has a page under a name of their own, without their account on it', async () => {
    expect((await call('', 'PUT', 'creator', profile)).status).toBe(401)
    expect((await call(player, 'PUT', 'creator', { ...profile, face: 'own.abc' })).status).toBe(400)
    const { id, slug } = await listed('ปักหมุด')
    const linkOnly = await published('แค่คนมีลิงก์')
    const mine = await becomeCreator(slug)
    expect(mine).toMatchObject({ ...profile, pinned: slug })
    const answer = await call(player, 'GET', `creators/${mine?.id}?locale=th`)
    const text = await answer.text()
    expect(text).not.toContain(creator)
    const shown = CreatorPage.parse(JSON.parse(text))
    expect(shown).toMatchObject({ ...profile, pinned: slug, isMine: false, isFollowing: false })
    expect(shown.stories[0]).toMatchObject({ slug, creator: { id: mine?.id, name: 'ครูดึก' } })
    expect(shown.stories.map((one) => one.slug)).not.toContain(linkOnly.slug)
    const ranked = CreatorRanking.parse(await (await call('', 'GET', 'creators?locale=th')).json())
    expect(ranked.map((one) => one.id)).toContain(mine?.id)
    await listing('DELETE', id)
  })

  test('following brings the stories of that creator, and nobody follows themselves', async () => {
    const { slug } = await listed('ของคนที่ตาม')
    const mine = await becomeCreator()
    expect((await call('', 'GET', 'listed-stories?locale=th&following=1')).status).toBe(401)
    expect((await page(player, '&following=1')).stories).toEqual([])
    await call(creator, 'PUT', `creators/${mine?.id}/follow`)
    await call(player, 'PUT', `creators/${mine?.id}/follow`)
    expect((await page(player, '&following=1&sort=new')).stories[0]?.slug).toBe(slug)
    expect(await standing(slug, player)).toMatchObject({
      creator: { id: mine?.id, followers: 1 },
      isFollowing: true,
      isMine: false,
    })
    await call(player, 'DELETE', `creators/${mine?.id}/follow`)
    expect((await standing(slug, player)).creator?.followers).toBe(0)
  })

  test('each person likes a story once, and never their own', async () => {
    const { slug } = await published('ถูกใจ')
    expect((await call('', 'PUT', `shared-stories/${slug}/heart`)).status).toBe(401)
    for (const user of [creator, player, player])
      await call(user, 'PUT', `shared-stories/${slug}/heart`)
    expect(await standing(slug, player)).toMatchObject({ hearts: 1, isHearted: true })
    expect(await standing(slug, creator)).toMatchObject({ isHearted: false, isMine: true })
    expect((await call(player, 'GET', `shared-stories/${randomUUID()}/standing`)).status).toBe(404)
  })

  test('a pen name of the team is followed and liked like anybody, but takes no presents', async () => {
    const [pen] = loadPenNames()
    const story = pen?.stories[0]
    const at = `creators/${pen?.id}`
    const open = async (user = '', locale = 'th') =>
      CreatorPage.parse(await (await call(user, 'GET', `${at}?locale=${locale}`)).json())
    const before = await open()
    expect(before).toMatchObject({ name: pen?.nameTh, isMine: false, gift: null, stories: [] })
    expect((await open('', 'en')).name).toBe(pen?.nameEn)

    expect((await call('', 'PUT', `${at}/follow`)).status).toBe(401)
    expect((await call('', 'PUT', `catalog/${story}/heart`)).status).toBe(401)
    for (const _ of [1, 2]) {
      await call(player, 'PUT', `${at}/follow`)
      await call(player, 'PUT', `catalog/${story}/heart`)
    }
    const after = { followers: before.followers + 1, hearts: before.hearts + 1, isFollowing: true }
    expect(await open(player)).toMatchObject(after)
    expect(await (await call(player, 'GET', 'followed-pen-names')).json()).toEqual([pen?.id])
    const shown = StoryStanding.parse(
      await (await call(player, 'GET', `catalog/${story}/standing?locale=th`)).json(),
    )
    expect(shown).toMatchObject({ isHearted: true, isFollowing: true, isMine: false, gift: null })
    expect(shown.creator).toMatchObject({ id: pen?.id, followers: after.followers })
    const ranked = CreatorRanking.parse(await (await call('', 'GET', 'creators?locale=th')).json())
    expect(ranked.find(({ id }) => id === pen?.id)?.stories).toBe(pen?.stories.length)

    const gift = await app.request(`/api/${at}/gift`, {
      method: 'POST',
      headers: { user: player, 'x-idempotency-key': randomUUID() },
    })
    expect(gift.status).toBe(404)
    expect((await call('', 'GET', 'catalog/nothing/standing?locale=th')).status).toBe(404)
    expect((await call(player, 'PUT', 'catalog/nothing/heart')).status).toBe(404)
    await call(player, 'DELETE', `catalog/${story}/heart`)
    expect((await open(player)).hearts).toBe(before.hearts)
    await deleteAllUserAccountData(pool, player)
    expect(await open()).toMatchObject({ followers: before.followers, hearts: before.hearts })
  })

  test('a present is paid with bought coins, once, and most of it arrives', async () => {
    const mine = await becomeCreator()
    const paid = async (user: string) => (await wallets.getOrInitWallet(user)).paidBalance
    const give = (key: string, user: string = player) =>
      app.request(`/api/creators/${mine?.id}/gift`, {
        method: 'POST',
        headers: { user, 'x-idempotency-key': key },
      })
    // The coins everybody starts with are not enough: they were never bought.
    expect((await give(randomUUID())).status).toBe(409)
    await wallets.creditCoins({
      userId: player,
      paidDelta: 30,
      reason: 'test',
      idempotencyKey: randomUUID(),
    })
    const before = await paid(creator)
    const key = randomUUID()
    const answers = await Promise.all([give(key), give(key), give(key)])
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200])
    expect([await paid(player), await paid(creator)]).toEqual([10, before + 16])
    expect((await give(randomUUID())).status).toBe(409)
    expect((await give('again')).status).toBe(400)
    expect((await give(randomUUID(), creator)).status).toBe(400)
    expect([await paid(player), await paid(creator)]).toEqual([10, before + 16])
  })

  test('a story of the game is popular only once enough people played it', async () => {
    const slug = `test-${randomUUID()}`
    const start = () =>
      recordTurn(pool, {
        play: randomUUID(),
        slug,
        version: undefined,
        isStart: true,
        at: 'q-1',
        next: { kind: 'ending' } as Parameters<typeof recordTurn>[1]['next'],
      })
    const popular = async () =>
      PopularStories.parse(await (await call('', 'GET', 'popular-stories')).json())
    for (let play = 0; play < 4; play++) await start()
    expect((await popular()).map(({ id }) => id)).not.toContain(slug)
    await start()
    expect(await popular()).toContainEqual({ id: slug, plays: 5 })
    await pool.query("UPDATE story_plays SET started_at=now()-interval '99 days' WHERE slug=$1", [
      slug,
    ])
  })
})
