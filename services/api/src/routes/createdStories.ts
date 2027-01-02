import { isDeepStrictEqual } from 'node:util'
import {
  CreatedStory,
  clipsIn,
  compileCreatedStory,
  coverOf,
  DRAFT_VERSION,
  findStoryProblems,
  ownPicturesIn,
  type PartyStory,
  type PlanLimits,
  partyStory,
  playMinutes,
  type SavedStory,
  type StoryCard,
  type StoryPoster,
  voicesIn,
} from '@ep/contracts'
import { withoutPicturesOfOthers } from '@ep/contracts/story-edit'
import type { Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import { withUserScope } from '../adapters/postgres.ts'
import { relist } from '../adapters/storyListings.ts'
import { countPlays, recordTurn } from '../adapters/storyPlays.ts'
import { callOpenRouterChat } from '../domain/aiGateway.ts'
import type { WalletStore } from '../domain/billing.ts'
import { findClonedVoices, voicesFor } from '../domain/clonedVoices.ts'
import { findClips } from '../domain/ownClips.ts'
import { findOwn } from '../domain/ownPictures.ts'
import { evaluateLorebookEntries, generateSoulChatReply } from '../domain/soulChatEngine.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import type { Bulkhead } from '../lib/bulkhead.ts'
import { AppError } from '../lib/errors.ts'
import type { AccountRouteDeps } from './account.ts'
import { requireAdult } from './age.ts'

/** Older versions go, and only someone who stopped halfway through one of them has to start over. */
const VERSIONS_KEPT = 20
const MAX_STORY_BYTES = 3_000_000
/** Each one has an AI read the whole story. */
const PUBLISHES_PER_HOUR = 20
const HOUR_MS = 60 * 60_000

const uuid = (input: unknown) => {
  const parsed = z.uuid().safeParse(input)
  if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
  return parsed.data
}

const savedStory = (row: Record<string, unknown>): SavedStory => ({
  id: row.id as string,
  slug: row.slug as string,
  draft: CreatedStory.parse(row.draft),
  finished: row.finished as boolean,
  version: row.version as number | null,
})

async function readStory(c: Context): Promise<CreatedStory> {
  const story = CreatedStory.safeParse(await c.req.json().catch(() => null))
  if (!story.success) throw new AppError(400, 'BAD_REQUEST')
  return story.data
}

export async function addStory(
  db: PoolClient,
  user: string,
  key: string,
  draft: CreatedStory,
  limit: number | null,
) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,2))', [user])
  const prior = await db.query(
    'SELECT * FROM created_stories WHERE author_id=$1 AND request_key=$2',
    [user, key],
  )
  if (prior.rows[0]) return savedStory(prior.rows[0])
  const { rows } = await db.query(
    'SELECT count(*)::int AS total FROM created_stories WHERE author_id=$1',
    [user],
  )
  if (limit !== null && rows[0].total >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
  const added = await db.query(
    'INSERT INTO created_stories(author_id,request_key,draft,prompt_week) VALUES($1,$2,$3,$4) RETURNING *',
    [user, key, draft, draft.promptWeek ?? null],
  )
  return savedStory(added.rows[0])
}

export async function listStories(db: PoolClient, user: string): Promise<StoryCard[]> {
  const { rows } = await db.query(
    `SELECT id,slug,finished,version,updated_at,draft->>'title' AS title,
      COALESCE(draft->'cover'->>'backdrop',draft->'scenes'->0->>'backdrop') AS backdrop,
      (SELECT count(*)::int FROM story_plays p WHERE p.slug=s.slug::text) AS plays,
      (SELECT count(*)::int FROM story_hearts h WHERE h.slug=s.slug) AS hearts,
      COALESCE((SELECT state FROM story_listings l WHERE l.slug=s.slug),'link') AS listing
     FROM created_stories s WHERE author_id=$1 ORDER BY updated_at DESC`,
    [user],
  )
  return rows.map(({ updated_at, ...card }) => ({ ...card, updatedAt: updated_at.toISOString() }))
}

/** Changes the newest version of a story, whoever changed it last. Nothing back when it is not theirs. */
export async function changeStory<Result extends { ok: boolean; story?: CreatedStory }>(
  db: PoolClient,
  user: string,
  id: string,
  change: (story: CreatedStory) => Result,
): Promise<Result | null> {
  const { rows } = await db.query(
    'SELECT draft FROM created_stories WHERE id=$1 AND author_id=$2 FOR UPDATE',
    [id, user],
  )
  if (!rows[0]) return null
  const result = change(CreatedStory.parse(rows[0].draft))
  if (result.ok && result.story)
    await db.query(
      'UPDATE created_stories SET draft=$3,prompt_week=$4,rev=rev+1,updated_at=now() WHERE id=$1 AND author_id=$2',
      [id, user, result.story, result.story.promptWeek ?? null],
    )
  return result
}

const revisionOf = (row: Record<string, unknown>) => `"${row.rev}"`
/** A proxy that compresses the answer marks its revision as weak. */
const revisionIn = (header: string | undefined) => header?.replace(/^W\//, '')

/** The story as saved, and whether it is out already just like this. */
async function readyToPublish(db: PoolClient, user: string, id: string) {
  const { rows } = await db.query(
    `SELECT s.*, v.story IS NOT DISTINCT FROM s.draft AS unchanged FROM created_stories s
     LEFT JOIN created_story_versions v ON v.slug=s.slug AND v.version=s.version
     WHERE s.id=$1 AND s.author_id=$2 FOR UPDATE OF s`,
    [id, user],
  )
  const row = rows[0]
  if (!row) throw new AppError(404, 'NOT_FOUND')
  const saved = savedStory(row)
  const auditCleared = Boolean(row.ai_audit_passed) && row.audit_rev === row.rev
  if (
    !row.unchanged &&
    ((!saved.finished && !auditCleared) || findStoryProblems(saved.draft).length > 0)
  ) {
    throw new AppError(422, 'BAD_REQUEST')
  }
  return { saved, isOut: row.unchanged as boolean }
}

/** Publishing the same draft twice changes nothing. */
async function publish(
  db: PoolClient,
  user: string,
  id: string,
  checked: CreatedStory,
  artists: readonly string[],
): Promise<SavedStory> {
  const { saved, isOut } = await readyToPublish(db, user, id)
  if (isOut) return saved
  // Saved again while it was being checked, so this is not the story that passed.
  if (!isDeepStrictEqual(saved.draft, checked)) throw new AppError(409, 'BAD_REQUEST')
  const version = (saved.version ?? 0) + 1
  await db.query(
    'INSERT INTO created_story_versions(story_id,author_id,slug,version,story,artists) VALUES($1,$2,$3,$4,$5,$6)',
    [id, user, saved.slug, version, saved.draft, artists],
  )
  await db.query('DELETE FROM created_story_versions WHERE slug=$1 AND version<=$2', [
    saved.slug,
    version - VERSIONS_KEPT,
  ])
  await db.query('UPDATE created_stories SET version=$2 WHERE id=$1', [id, version])
  await relist(db, saved.slug, version)
  return { ...saved, version }
}

/** The newest version, or the exact one a player started with. Not when a reviewer has blocked it. */
export async function findPublishedStory(pool: Pool, slug: string, version?: number) {
  const { rows } = await pool.query(
    `SELECT story,version,artists,author_id FROM created_story_versions
     WHERE slug=$1 AND ($2::int IS NULL OR version=$2)
       AND NOT EXISTS (SELECT 1 FROM story_listings WHERE slug=$1 AND state='blocked')
     ORDER BY version DESC LIMIT 1`,
    [slug, version ?? null],
  )
  if (!rows[0]) return null
  const story = CreatedStory.parse(rows[0].story)
  return {
    story,
    version: rows[0].version as number,
    artists: rows[0].artists as string[],
    voices: await voicesFor(pool, rows[0].author_id, story.cast),
  }
}

/** The story in the shape a room plays, if it asks its players anything. */
export async function findPartyStory(pool: Pool, slug: string): Promise<PartyStory | null> {
  if (!z.uuid().safeParse(slug).success) return null
  const published = await findPublishedStory(pool, slug)
  return published && partyStory(slug, published.story)
}

const findDraft = (pool: Pool, user: string, slug: string) =>
  withUserScope(pool, user, async (db) => {
    const { rows } = await db.query(
      'SELECT draft FROM created_stories WHERE slug=$1 AND author_id=$2',
      [slug, user],
    )
    return rows[0] ? CreatedStory.parse(rows[0].draft) : null
  })

const markFinished = (pool: Pool, user: string, slug: string) =>
  withUserScope(pool, user, (db) =>
    db.query('UPDATE created_stories SET finished=true WHERE slug=$1 AND author_id=$2', [
      slug,
      user,
    ]),
  )

/** Finds the story a solo player means. Drafts are only for the person who writes them. */
export function createdStorySource(
  pool: Pool,
  getUserId: (req: Request) => Promise<string | null>,
) {
  return {
    async find(req: Request, slug: string, version?: number) {
      if (!z.uuid().safeParse(slug).success) return null
      if (version !== DRAFT_VERSION) {
        const published = await findPublishedStory(pool, slug, version)
        if (published?.story.adult) await requireAdult(pool, await getUserId(req))
        return published
      }
      const user = await getUserId(req)
      const story = user && (await findDraft(pool, user, slug))
      if (!story || findStoryProblems(story).length > 0) return null
      return { story, version, voices: await voicesFor(pool, user, story.cast) }
    },
    /** The cloned voices of whoever asks, among those a character may have. */
    async voicesOf(req: Request, cast: Parameters<typeof voicesFor>[2]) {
      const user = await getUserId(req)
      return user ? voicesFor(pool, user, cast) : []
    },
    /** For someone about to change it into their own. Its creator has to allow that. */
    async copy(user: string, slug: string): Promise<CreatedStory | null> {
      if (!z.uuid().safeParse(slug).success) return null
      const published = await findPublishedStory(pool, slug)
      if (!published?.story.remix) return null
      const { story } = published
      if (story.adult) await requireAdult(pool, user)
      const own = await withUserScope(pool, user, async (db) => [
        ...(await findOwn(db, user, ownPicturesIn(story))),
        ...(await findClips(db, user, clipsIn(story))),
        ...(await findClonedVoices(db, user, voicesIn(story.cast))).map((id) => ({ id })),
      ])
      await withUserScope(pool, user, (db) =>
        db.query('INSERT INTO story_remixers(slug,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [
          slug,
          user,
        ]),
      )
      const kept = withoutPicturesOfOthers(
        story,
        own.map(({ id }) => id),
      )
      return { ...kept, basedOn: { slug, title: story.title } }
    },
    /** The part its creator wrote to go on from here, if it is out. */
    async nextPart(slug: string) {
      if (!z.uuid().safeParse(slug).success) return undefined
      const { rows } = await pool.query(
        `SELECT slug FROM created_story_versions
         WHERE story->'follows'->>'story'=$1 AND story ? 'follows'
           AND author_id=(SELECT author_id FROM created_story_versions WHERE slug=$2 LIMIT 1)
         ORDER BY version DESC LIMIT 1`,
        [slug, slug],
      )
      const next = rows[0] && (await findPublishedStory(pool, rows[0].slug))
      if (next?.story.follows?.story !== slug) return undefined
      const { title, tagline, follows } = next.story
      const { backdrop } = coverOf(next.story)
      return { id: rows[0].slug as string, title, line: tagline, part: follows.part, backdrop }
    },
    recordTurn: (turn: Parameters<typeof recordTurn>[1]) => recordTurn(pool, turn),
    async finishDraft(req: Request, slug: string) {
      const user = await getUserId(req)
      if (user) await markFinished(pool, user, slug)
    },
  }
}
export type CreatedStorySource = ReturnType<typeof createdStorySource>

function toPoster(slug: string, story: CreatedStory, artists: string[]): StoryPoster {
  const { locale, title, tagline, synopsis, mood, cast, endings, remix, adult, basedOn } = story
  const { follows } = story
  return {
    ...(follows && {
      part: { number: follows.part, after: follows.story, title: follows.title },
    }),
    slug,
    locale,
    title,
    tagline,
    synopsis: synopsis ?? '',
    mood: mood ?? null,
    minutes: playMinutes(compileCreatedStory(story)),
    ...coverOf(story),
    cast: cast.map(({ id, name, portrait, about }) => ({ id, name, portrait, about })),
    endings: endings.length,
    party: partyStory(slug, story) !== null,
    remix,
    adult: adult ?? false,
    basedOn,
    artists,
  }
}

type Deps = Pick<AccountRouteDeps, 'pool' | 'getAuthUserId'> & {
  createEnabled: boolean
  limitsOf: (user: string) => Promise<PlanLimits>
  /** Why a story may not go out to everyone, or nothing. */
  whyNot: (story: CreatedStory, requestId: string) => Promise<string | null>
  /** Checks the pictures somebody brought themselves, and says who drew them. */
  clearPictures: (user: string, story: CreatedStory, requestId: string) => Promise<string[]>
  rateLimiter?: RateLimiterStore | undefined
  publicReadBulkhead?: Bulkhead | undefined
  openRouterApiKey?: string | undefined
  fetchFn?: typeof fetch
  walletStore?: Pick<WalletStore, 'holdAiCoins' | 'settleAiCoins'> | undefined
}

export function registerCreatedStoryRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  {
    pool,
    getAuthUserId,
    createEnabled,
    limitsOf,
    whyNot,
    clearPictures,
    rateLimiter: providedLimiter,
    publicReadBulkhead,
    openRouterApiKey,
    fetchFn = fetch,
    walletStore,
  }: Deps,
): void {
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
  const runPublic = <T>(fn: () => Promise<T>) =>
    publicReadBulkhead ? publicReadBulkhead.run(fn) : fn()
  async function creatorOf(c: Context) {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    return user
  }
  async function asCreator<T>(c: Context, run: (db: PoolClient, user: string) => Promise<T>) {
    const user = await creatorOf(c)
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    return withUserScope(pool, user, (db) => run(db, user))
  }
  const found = <T>(row: T | undefined): T => {
    if (!row) throw new AppError(404, 'NOT_FOUND')
    return row
  }
  const limitBody = bodyLimit({
    maxSize: MAX_STORY_BYTES,
    onError: () => {
      throw new AppError(413, 'BAD_REQUEST')
    },
  })

  app.get('/api/my-stories', async (c) => c.json(await asCreator(c, listStories)))
  app.post('/api/my-stories', limitBody, async (c) => {
    if (!createEnabled) throw new AppError(403, 'FORBIDDEN')
    const key = uuid(c.req.header('X-Idempotency-Key'))
    const draft = await readStory(c)
    const { stories } = await limitsOf(await creatorOf(c))
    c.header('ETag', '"1"')
    const added = await asCreator(c, (db, user) => addStory(db, user, key, draft, stories))
    return c.json(added, 201)
  })
  app.get('/api/my-stories/:id', async (c) => {
    const id = uuid(c.req.param('id'))
    const row = await asCreator(c, async (db, user) => {
      const { rows } = await db.query(
        'SELECT * FROM created_stories WHERE id=$1 AND author_id=$2',
        [id, user],
      )
      return found(rows[0])
    })
    c.header('ETag', revisionOf(row))
    if (revisionIn(c.req.header('If-None-Match')) === revisionOf(row)) return c.body(null, 304)
    return c.json(savedStory(row))
  })
  app.get('/api/my-stories/:id/plays', async (c) => {
    const id = uuid(c.req.param('id'))
    const plays = await asCreator(c, async (db, user) => {
      const { rows } = await db.query(
        'SELECT slug,draft FROM created_stories WHERE id=$1 AND author_id=$2',
        [id, user],
      )
      const { slug, draft } = found(rows[0])
      return countPlays(db, slug, CreatedStory.parse(draft))
    })
    return c.json(plays)
  })
  app.put('/api/my-stories/:id', limitBody, async (c) => {
    const id = uuid(c.req.param('id'))
    const draft = await readStory(c)
    const expected = revisionIn(c.req.header('If-Match'))
    const row = await asCreator(c, async (db, user) => {
      const { rows } = await db.query(
        'SELECT rev FROM created_stories WHERE id=$1 AND author_id=$2 FOR UPDATE',
        [id, user],
      )
      // Somebody's AI app or another tab changed it since, and this would wipe that out.
      if (expected && expected !== revisionOf(found(rows[0])))
        throw new AppError(412, 'BAD_REQUEST')
      const changed = await db.query(
        'UPDATE created_stories SET draft=$3,prompt_week=$4,rev=rev+1,updated_at=now() WHERE id=$1 AND author_id=$2 RETURNING *',
        [id, user, draft, draft.promptWeek ?? null],
      )
      return found(changed.rows[0])
    })
    c.header('ETag', revisionOf(row))
    return c.json(savedStory(row))
  })
  app.patch('/api/my-stories/:id/canvas-layout', limitBody, async (c) => {
    const id = uuid(c.req.param('id'))
    const LayoutSchema = z
      .object({
        layout: z
          .record(
            z.string().min(1).max(80),
            z.object({ x: z.number().finite(), y: z.number().finite() }).strict(),
          )
          .refine((v) => Object.keys(v).length <= 500),
      })
      .strict()
    const parsed = LayoutSchema.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const row = await asCreator(c, async (db, user) => {
      // Atomic JSONB patch on draft->canvasLayout ONLY so free-drag NEVER overwrites live MCP text edits!
      const { rows } = await db.query(
        `UPDATE created_stories
         SET draft = jsonb_set(draft, '{canvasLayout}', $3::jsonb, true),
             updated_at = now()
         WHERE id = $1 AND author_id = $2
         RETURNING id, rev`,
        [id, user, JSON.stringify(parsed.data.layout)],
      )
      return found(rows[0])
    })
    return c.json({ ok: true, id: row.id as string, rev: row.rev as number })
  })
  app.patch('/api/my-stories/:id/world', limitBody, async (c) => {
    const id = uuid(c.req.param('id'))
    const WorldPatchSchema = z
      .object({
        premise: z.string().max(7500),
        expectedRev: z.number().int().min(0).optional(),
      })
      .strict()
    const parsed = WorldPatchSchema.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const synopsis = parsed.data.premise.slice(0, 3750)
    const row = await asCreator(c, async (db, user) => {
      // Section-scoped delta autosave with optional optimistic concurrency guard (409 on stale rev).
      const { rows } = await db.query(
        `UPDATE created_stories
         SET draft = CASE
           WHEN draft ? 'saga' THEN
             jsonb_set(
               jsonb_set(draft, '{synopsis}', to_jsonb($3::text), true),
               '{saga,worldBible,premise}', to_jsonb($4::text), true
             )
           ELSE jsonb_set(draft, '{synopsis}', to_jsonb($3::text), true)
         END,
             rev = rev + 1,
             updated_at = now()
         WHERE id = $1 AND author_id = $2
           AND ($5::int IS NULL OR rev = $5::int)
         RETURNING id, rev`,
        [id, user, synopsis, parsed.data.premise, parsed.data.expectedRev ?? null],
      )
      if (!rows[0] && parsed.data.expectedRev !== undefined) {
        throw new AppError(409, 'BAD_REQUEST')
      }
      return found(rows[0])
    })
    return c.json({ ok: true, id: row.id as string, rev: row.rev as number })
  })
  app.delete('/api/my-stories/:id', async (c) => {
    const id = uuid(c.req.param('id'))
    await asCreator(c, async (db, user) => {
      const { rows } = await db.query(
        'DELETE FROM created_stories WHERE id=$1 AND author_id=$2 RETURNING id',
        [id, user],
      )
      found(rows[0])
    })
    return c.body(null, 204)
  })
  app.post('/api/my-stories/:id/publish', async (c) => {
    if (!createEnabled) throw new AppError(403, 'FORBIDDEN')
    const id = uuid(c.req.param('id'))
    const { saved, isOut, user } = await asCreator(c, async (db, user) => ({
      ...(await readyToPublish(db, user, id)),
      user,
    }))
    if (isOut) return c.json(saved)
    await enforceLimit(rateLimiter, 'story-publish', user, PUBLISHES_PER_HOUR, HOUR_MS)
    if (saved.draft.adult && pool) await requireAdult(pool, user)
    // Asked in between two transactions, so a slow AI never keeps a connection busy.
    const why = await whyNot(saved.draft, c.get('requestId'))
    if (why) throw new AppError(422, why === 'adult' ? 'ADULTS_ONLY' : 'CONTENT_REFUSED')
    const artists = await clearPictures(user, saved.draft, c.get('requestId'))
    return c.json(await asCreator(c, (db) => publish(db, user, id, saved.draft, artists)))
  })
  app.get('/api/shared-stories/:slug', async (c) => {
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const slug = z.uuid().safeParse(c.req.param('slug'))
    const published = slug.success
      ? await runPublic(() => findPublishedStory(pool, slug.data))
      : null
    if (!slug.success || !published) throw new AppError(404, 'NOT_FOUND')
    return c.json(toPoster(slug.data, published.story, published.artists))
  })

  // Real 0-Coin Live AI Draft Preview (Replaces fake echo replies inside Studio iPhone & Desktop Preview!)
  const PreviewReplyBody = z
    .object({
      locale: z.enum(['th', 'en', 'ja', 'ko', 'zh-TW', 'es', 'pt-BR', 'vi', 'id']).default('th'),
      threadKind: z.enum(['soul_rp', 'episode_dm']).default('soul_rp'),
      storyTitle: z.string().min(1).max(120),
      characterName: z.string().min(1).max(80),
      characterBio: z.string().max(10000).default(''),
      activeSceneText: z.string().max(1500).optional(),
      playerName: z.string().max(60).optional(),
      reduceProtagonistSpeech: z.boolean().default(true),
      oocDirectives: z.array(z.string().max(400)).max(12).optional(),
      lorebook: z
        .array(
          z
            .object({
              id: z.string().max(64),
              title: z.string().max(80),
              keywords: z.array(z.string().max(60)).max(12),
              content: z.string().max(1024),
              isSecret: z.boolean().optional(),
              probability: z.number().min(0).max(100).optional(),
              enabled: z.boolean().default(true),
              priority: z.number().int().min(0).max(100).default(10),
              stickyTurns: z.number().int().min(0).max(20).default(0),
              cooldownTurns: z.number().int().min(0).max(20).default(0),
            })
            .passthrough(),
        )
        .max(100)
        .optional(),
      history: z
        .array(
          z
            .object({
              sender: z.enum(['player', 'character']),
              body: z.string().max(800),
            })
            .strict(),
        )
        .max(8)
        .default([]),
      playerText: z.string().min(1).max(400),
    })
    .strict()

  app.post('/api/my-stories/preview-reply', async (c) => {
    const user = await creatorOf(c)
    await enforceLimit(rateLimiter, 'preview-reply', user, 30, HOUR_MS)
    const parsed = PreviewReplyBody.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const d = parsed.data
    if (checkSafeText(d.playerText)) throw new AppError(422, 'CONTENT_REFUSED')
    if (!openRouterApiKey) throw new AppError(503, 'INTERNAL_ERROR')

    const activeLore =
      d.lorebook && d.lorebook.length > 0
        ? evaluateLorebookEntries(
            d.lorebook,
            `${d.history.map((h) => h.body).join('\n')}\n${d.playerText}`,
            { turn: d.history.length, stickyUntil: {}, cooldownUntil: {} },
          ).active
        : undefined

    const bio = [d.characterBio, d.activeSceneText ? `Current Scene: ${d.activeSceneText}` : '']
      .filter(Boolean)
      .join('\n\n')
    const res = await generateSoulChatReply(
      {
        locale: d.locale === 'th' ? 'th' : 'en',
        threadKind: d.threadKind,
        modelTier: 'economy',
        characterName: d.characterName,
        characterBio: bio || d.storyTitle,
        storyTitle: d.storyTitle,
        playerName: d.playerName || (d.locale === 'th' ? 'คุณ' : 'You'),
        memoryLines: [],
        reduceProtagonistSpeech: d.reduceProtagonistSpeech,
        ...(activeLore && activeLore.length > 0 ? { loreEntries: activeLore } : {}),
        ...(d.oocDirectives && d.oocDirectives.length > 0
          ? { oocDirectives: d.oocDirectives }
          : {}),
        history: d.history,
        playerText: d.playerText,
      },
      { apiKey: openRouterApiKey, fetchFn },
    )
    if (!res || res.bubbles.length === 0) {
      throw new AppError(503, 'INTERNAL_ERROR')
    }
    return c.json({
      bubbles: res.bubbles,
      mood: res.meta.mood ?? 'neutral',
      choices: res.meta.choices ?? [],
      modelUsed: res.modelUsed,
    })
  })

  // Public Souls Discovery Feed (/souls Khui-AI-style portrait cards — 100% real published Souls!)
  app.get('/api/souls', async (c) => {
    if (!pool) return c.json({ items: [] })
    const sort = c.req.query('sort') ?? 'popular'
    const orderSql =
      sort === 'newest'
        ? 's.updated_at DESC'
        : sort === 'trending'
          ? 'hearts DESC, plays DESC, s.updated_at DESC'
          : 'plays DESC, hearts DESC, s.updated_at DESC'
    const items = await runPublic(async () => {
      const { rows } = await pool.query<{
        slug: string
        story: unknown
        plays: number
        hearts: number
        updated_at: Date
      }>(
        `SELECT s.slug, v.story, s.updated_at,
           (SELECT count(*)::int FROM story_plays p WHERE p.slug = s.slug::text) AS plays,
           (SELECT count(*)::int FROM story_hearts h WHERE h.slug = s.slug) AS hearts
         FROM created_stories s
         JOIN created_story_versions v ON v.slug = s.slug AND v.version = s.version
         LEFT JOIN story_listings l ON l.slug = s.slug
         WHERE COALESCE(l.state, 'link') <> 'removed'
           AND (
             v.story->>'format' = 'chat-rp'
             OR COALESCE((v.story->'presentation'->>'isSoulOnly')::boolean, false) = true
           )
         ORDER BY ${orderSql}
         LIMIT 60`,
      )
      return rows.flatMap((row) => {
        const parsed = CreatedStory.safeParse(row.story)
        if (!parsed.success) return []
        const st = parsed.data
        const lead = st.cast[0]
        const greeting =
          st.soulConfig?.openingScenes?.[0]?.greeting?.trim() ||
          st.scenes[0]?.lines?.[0]?.say?.trim() ||
          st.tagline
        return [
          {
            id: row.slug,
            storySlug: row.slug,
            title: st.title,
            characterId: lead?.id ?? 'lead',
            characterName: lead?.name ?? st.title,
            portrait: lead?.portrait ?? coverOf(st).portrait ?? 'cast.astra.selena.neutral',
            backdrop: coverOf(st).backdrop,
            tagline: st.tagline,
            greeting: greeting.slice(0, 220),
            flag: st.soulConfig?.flagLevel ?? 'green',
            rating: st.soulConfig?.contentRating ?? 'pg',
            tags: st.soulConfig?.tags ?? st.tags ?? [],
            genre: st.genre ?? 'romance',
            plays: Number(row.plays ?? 0),
            hearts: Number(row.hearts ?? 0),
            updatedAt: row.updated_at.toISOString(),
            isCommunity: true,
          },
        ]
      })
    })
    return c.json({ items })
  })

  // Creator Story Translations: Inspect ($0), Manual Edit ($0), and 1-Click AI Localization (15 coins/locale or 60 coins for all 8)
  const ALL_TRANSLATION_LOCALES = [
    'th',
    'en',
    'ja',
    'ko',
    'zh-TW',
    'es',
    'pt-BR',
    'vi',
    'id',
  ] as const

  app.get('/api/my-stories/:id/translations', async (c) => {
    const id = uuid(c.req.param('id'))
    const items = await asCreator(c, async (db, user) => {
      const own = await db.query('SELECT id FROM created_stories WHERE id=$1 AND author_id=$2', [
        id,
        user,
      ])
      found(own.rows[0])
      const { rows } = await db.query<{
        locale: string
        title: string
        tagline: string
        payload: Record<string, unknown>
        source: string
        status: string
        updated_at: Date
      }>(
        `SELECT DISTINCT ON (locale) locale, title, tagline, payload, source, status, updated_at
         FROM story_translations
         WHERE story_id = $1 AND author_id = $2
         ORDER BY locale, version DESC, updated_at DESC`,
        [id, user],
      )
      return rows.map((r) => ({
        locale: r.locale,
        title: r.title,
        tagline: r.tagline,
        payload: r.payload ?? {},
        source: r.source,
        status: r.status,
        updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
      }))
    })
    return c.json({ items })
  })

  const SaveTranslationBody = z
    .object({
      title: z.string().min(1).max(160),
      tagline: z.string().max(280).default(''),
      synopsis: z.string().max(4000).optional(),
      openingLine: z.string().max(600).optional(),
    })
    .strict()

  app.put('/api/my-stories/:id/translations/:locale', async (c) => {
    const id = uuid(c.req.param('id'))
    const targetLocale = z.enum(ALL_TRANSLATION_LOCALES).safeParse(c.req.param('locale'))
    if (!targetLocale.success) throw new AppError(400, 'BAD_REQUEST')
    const parsed = SaveTranslationBody.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const d = parsed.data
    const payload = {
      ...(d.synopsis !== undefined ? { synopsis: d.synopsis } : {}),
      ...(d.openingLine !== undefined ? { openingLine: d.openingLine } : {}),
    }
    const saved = await asCreator(c, async (db, user) => {
      const own = await db.query<{ version: number | null }>(
        'SELECT version FROM created_stories WHERE id=$1 AND author_id=$2',
        [id, user],
      )
      const storyRow = found(own.rows[0])
      const ver = storyRow.version ?? 0
      await db.query(
        `INSERT INTO story_translations (story_id, version, locale, author_id, title, tagline, payload, source, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'creator', 'published')
         ON CONFLICT (story_id, version, locale)
         DO UPDATE SET title=EXCLUDED.title, tagline=EXCLUDED.tagline, payload=story_translations.payload || EXCLUDED.payload, source='creator', updated_at=now()`,
        [id, ver, targetLocale.data, user, d.title, d.tagline, JSON.stringify(payload)],
      )
      return { locale: targetLocale.data, title: d.title, tagline: d.tagline, payload }
    })
    return c.json(saved)
  })

  const TranslateRequestBody = z
    .object({
      locales: z.array(z.enum(ALL_TRANSLATION_LOCALES)).min(1).max(8),
    })
    .strict()

  app.post('/api/my-stories/:id/translate', async (c) => {
    const id = uuid(c.req.param('id'))
    const user = await creatorOf(c)
    if (!pool || !openRouterApiKey) throw new AppError(503, 'INTERNAL_ERROR')
    await enforceLimit(rateLimiter, 'story-translate', user, 15, HOUR_MS)
    const parsed = TranslateRequestBody.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const storyRow = await asCreator(c, async (db, u) => {
      const { rows } = await db.query<{ draft: unknown; version: number | null }>(
        'SELECT draft, version FROM created_stories WHERE id=$1 AND author_id=$2',
        [id, u],
      )
      return found(rows[0])
    })
    const draft = CreatedStory.parse(storyRow.draft)
    const targets = [...new Set(parsed.data.locales)].filter((loc) => loc !== draft.locale)
    if (targets.length === 0) return c.json({ translated: [], coinsCharged: 0 })

    // Pricing: 15 coins per language, capped at 60 coins bundle for 4+ / all 8 languages
    const quotedCoins = Math.min(60, targets.length * 15)
    const holdKey = `translate:${id}:${Date.now()}`
    if (walletStore && quotedCoins > 0) {
      const held = await walletStore.holdAiCoins(user, holdKey, quotedCoins)
      if (held < quotedCoins) {
        if (held > 0) await walletStore.settleAiCoins(user, holdKey, 0)
        return c.json({ error: 'INSUFFICIENT_COINS', required: quotedCoins, available: held }, 402)
      }
    }

    const openingLine =
      draft.soulConfig?.openingScenes?.[0]?.greeting ||
      draft.scenes[0]?.lines?.[0]?.say ||
      draft.tagline
    const sourcePack = {
      title: draft.title,
      tagline: draft.tagline,
      synopsis: (draft.synopsis ?? '').slice(0, 1800),
      openingLine: openingLine.slice(0, 500),
      endings: draft.endings
        .slice(0, 10)
        .map((e) => ({ id: e.id, title: e.title, text: e.text.slice(0, 220) })),
      scenes: draft.scenes.slice(0, 12).map((s) => ({
        id: s.id,
        name: s.name,
        lines: s.lines.slice(0, 6).map((l) => l.say.slice(0, 220)),
      })),
    }

    const translated: Array<{
      locale: string
      title: string
      tagline: string
      payload: Record<string, unknown>
    }> = []

    try {
      for (const loc of targets) {
        const res = await callOpenRouterChat(
          {
            feature: 'story_translate',
            title: 'Excuse Podium Story Localization',
            models: ['google/gemini-3.1-flash-lite', 'openai/gpt-4o-mini'],
            temperature: 0.3,
            maxTokens: 3200,
            timeoutMs: 35_000,
            responseFormat: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `You are a native literary & visual novel translator. Translate the JSON fields naturally into locale="${loc}" preserving dramatic tone, honorifics, and character voice. Return STRICT JSON with exact keys: { "title", "tagline", "synopsis", "openingLine", "endings": [{"id","title","text"}], "scenes": [{"id","name","lines":[]}] }.`,
              },
              { role: 'user', content: JSON.stringify(sourcePack) },
            ],
          },
          { apiKey: openRouterApiKey, fetchFn },
        )
        if (!res?.text) continue
        try {
          const clean = res.text
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim()
          const obj = JSON.parse(clean) as Record<string, unknown>
          const title =
            typeof obj.title === 'string' && obj.title.trim()
              ? obj.title.trim().slice(0, 160)
              : draft.title
          const tagline =
            typeof obj.tagline === 'string' ? obj.tagline.trim().slice(0, 280) : draft.tagline
          const payload = {
            synopsis: typeof obj.synopsis === 'string' ? obj.synopsis.trim().slice(0, 4000) : '',
            openingLine:
              typeof obj.openingLine === 'string' ? obj.openingLine.trim().slice(0, 600) : '',
            endings: Array.isArray(obj.endings) ? obj.endings : [],
            scenes: Array.isArray(obj.scenes) ? obj.scenes : [],
          }
          const ver = storyRow.version ?? 0
          await withUserScope(pool, user, (db) =>
            db.query(
              `INSERT INTO story_translations (story_id, version, locale, author_id, title, tagline, payload, source, status)
               VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'ai', 'published')
               ON CONFLICT (story_id, version, locale)
               DO UPDATE SET title=EXCLUDED.title, tagline=EXCLUDED.tagline, payload=EXCLUDED.payload, source='ai', updated_at=now()`,
              [id, ver, loc, user, title, tagline, JSON.stringify(payload)],
            ),
          )
          translated.push({ locale: loc, title, tagline, payload })
        } catch {
          // skip malformed locale JSON
        }
      }

      const settled = translated.length > 0 ? Math.min(60, translated.length * 15) : 0
      if (walletStore && quotedCoins > 0) {
        await walletStore.settleAiCoins(user, holdKey, settled).catch(() => undefined)
      }
      return c.json({ translated, coinsCharged: settled })
    } catch (err) {
      if (walletStore && quotedCoins > 0) {
        await walletStore.settleAiCoins(user, holdKey, 0).catch(() => undefined)
      }
      throw err
    }
  })
}
