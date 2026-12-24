import { randomUUID } from 'node:crypto'
import { Hono } from 'hono'
import { Pool } from 'pg'
import { expect, test } from 'vitest'
import { loadScenarios } from '../../../packages/scenarios/src/index.ts'
import { withUserScope } from '../src/adapters/postgres.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { AppError } from '../src/lib/errors.ts'
import { deleteAllUserAccountData } from '../src/routes/account.ts'
import { MAX_EPISODES_PER_USER, registerEpisodeRoutes } from '../src/routes/episodes.ts'

const url = process.env.TEST_DATABASE_URL
const local = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)
test.skipIf(!local)(
  'owner-only episodes, concurrent template remixes and account erasure',
  async () => {
    const pool = new Pool({ connectionString: url, max: 5 })
    const owner = randomUUID(),
      other = randomUUID()
    const app = new Hono<{ Variables: { requestId: string } }>()
    app.onError((e, c) => {
      if (e instanceof AppError) return c.json({ error: e.code }, e.status)
      throw e
    })
    registerEpisodeRoutes(app, { pool, getAuthUserId: async (req) => req.headers.get('user') })
    const call = (
      user: string,
      method = 'GET',
      path = '',
      data?: unknown,
      key: string = randomUUID(),
    ) =>
      app.request(`/api/episodes${path}`, {
        method,
        headers: { user, 'Content-Type': 'application/json', 'X-Idempotency-Key': key },
        body: JSON.stringify(data),
      })
    const stage = loadScenarios().stages[0]
    if (!stage) throw new Error('Missing stage')
    const draft = {
      ...stage.spec,
      shareSlug: randomUUID(),
      status: 'draft',
      format: 'storytelling',
      secrets: ['secret'],
      hiddenLore: 'hidden',
      secretEndings: ['hidden'],
    }
    try {
      await runMigrations(pool)
      expect((await call('')).status).toBe(401)
      await withUserScope(pool, owner, async (db) => {
        await db.query(
          "INSERT INTO matches(room_code, stage_id,host_user_id,winner_name,winner_score,player_count) VALUES('TEST',$1,$2,'Winner',1,1)",
          [draft.id, owner],
        )
        await db.query(
          "INSERT INTO ending_unlocks(user_id,stage_id,ending_key) VALUES($1,$2,'ending')",
          [owner, draft.id],
        )
      })
      expect(await (await call(owner)).json()).toMatchObject({
        history: [{ stage_id: draft.id }],
        endings: [{ ending_key: 'ending' }],
      })
      expect(await (await call(other)).json()).toMatchObject({ history: [], endings: [] })
      const key = randomUUID()
      const created = await call(owner, 'POST', '', draft, key)
      expect(created.status).toBe(201)
      const { id } = await created.json()
      expect(await (await call(owner, 'POST', '', draft, key)).json()).toMatchObject({ id })
      const path = `/${id}`
      for (const method of ['GET', 'PUT', 'DELETE'])
        expect((await call(other, method, path, method === 'PUT' ? draft : undefined)).status).toBe(
          403,
        )
      expect((await call(other, 'POST', `${path}/remix`)).status).toBe(403)
      expect((await call(owner, 'PUT', path, { ...draft, status: 'published' })).status).toBe(200)
      const remix = () => call(other, 'POST', `${path}/remix`)
      for (const r of await Promise.all([remix(), remix()])) {
        expect(r.status).toBe(201)
        const clone = await r.json()
        expect(clone.episode.status).toBe('draft')
        for (const field of ['secrets', 'hiddenLore', 'secretEndings'])
          expect(clone.episode).not.toHaveProperty(field)
      }
      expect(await (await call(owner, 'GET', path)).json()).toMatchObject({ remixCount: 1 })
      const text = {
        locale: 'th',
        title: 'หมูไหม้วันครบรอบ',
        tagline: 'กลิ่นแรงกว่าคำแก้ตัว',
        situation: 'คุณลืมวันครบรอบกลางร้านหมูกระทะ',
        cast: Object.fromEntries(draft.cast.map((c) => [c.id, { name: 'มิ้น', bio: 'จำทุกวันที่' }])),
        blockTitles: {},
      }
      const written = { ...draft, text, status: 'published' }
      const shared = () => app.request(`/api/shared-episodes/${draft.shareSlug}`)
      expect(
        (await call(owner, 'PUT', path, { ...written, text: { ...text, cast: {} } })).status,
      ).toBe(400)
      expect(
        (await call(owner, 'PUT', path, { ...written, text: { ...text, title: 'ลามก' } })).status,
      ).toBe(422)
      expect((await call(owner, 'PUT', path, written)).status).toBe(200)
      const seen = await (await shared()).json()
      expect(seen.text.title).toBe(text.title)
      for (const field of ['secrets', 'hiddenLore', 'secretEndings', 'authorId'])
        expect(seen).not.toHaveProperty(field)
      expect((await call(owner, 'PUT', path, { ...written, status: 'draft' })).status).toBe(200)
      expect((await shared()).status).toBe(404)
      expect(
        (await call(owner, 'PUT', path, { ...draft, status: 'published', remixPolicy: 'off' }))
          .status,
      ).toBe(200)
      expect((await remix()).status).toBe(403)
      expect((await call(owner, 'DELETE', path)).status).toBe(204)
      expect((await deleteAllUserAccountData(pool, other)).customEpisodes).toBe(2)
      expect(await (await call(other)).json()).toMatchObject({ episodes: [] })
      const add = () => call(other, 'POST', '', { ...draft, shareSlug: randomUUID() })
      const added = await Promise.all(Array.from({ length: MAX_EPISODES_PER_USER + 5 }, add))
      expect(added.filter((r) => r.status === 201)).toHaveLength(MAX_EPISODES_PER_USER)
      expect(added.filter((r) => r.status === 409)).toHaveLength(5)
      await deleteAllUserAccountData(pool, other)
    } finally {
      await withUserScope(pool, owner, async (db) => {
        await db.query('DELETE FROM matches WHERE host_user_id=$1', [owner])
        await db.query('DELETE FROM ending_unlocks WHERE user_id=$1', [owner])
      })
      await pool.end()
    }
  },
  // Around sixty requests against a real database, which a busy computer does not finish in 5 seconds.
  30_000,
)
