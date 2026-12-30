import { createHmac } from 'node:crypto'
import {
  type AttachedStoryCard,
  CommentListResponse,
  CommentTargetKind,
  CreateCommentRequest,
  CreateLetterRequest,
  CreatePlaylistRequest,
  CreatePostRequest,
  type CreatorLetterItem,
  type CreatorPlaylistItem,
  type CreatorPostItem,
  NotificationListResponse,
  PostFeedResponse,
  ReplyLetterRequest,
  type SocialCommentItem,
  SocialReportRequest,
  saysWholeWord,
} from '@ep/contracts'
import { getCatalogEpisodeById, getUnchainedWorld } from '@ep/scenarios'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Pool } from 'pg'
import { z } from 'zod'
import commentFilter from '../../../../packages/scenarios/comment-filter.json' with { type: 'json' }
import {
  InMemoryRateLimiterStore,
  type RateLimiterStore,
  rateLimitHeaders,
} from '../adapters/distributedLimits.ts'
import { withUserScope } from '../adapters/postgres.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import type { Bulkhead } from '../lib/bulkhead.ts'
import { AppError } from '../lib/errors.ts'

const { blocked: BLOCKED_WORDS } = z
  .object({ blocked: z.array(z.string().min(1)) })
  .parse(commentFilter)

const MINUTE_MS = 60_000
const HOUR_MS = 60 * 60_000
const AUTO_HIDE_REPORTS = 3
const MAX_BODY_BYTES = 16 * 1024

export interface SocialRouteDeps {
  pool?: Pool | undefined
  getUserId?: ((req: Request) => Promise<string | null>) | undefined
  rateLimiter?: RateLimiterStore | undefined
  publicReadBulkhead?: Bulkhead | undefined
  reportSecret?: string | undefined
}

function isCleanPublicText(text: string): boolean {
  return checkSafeText(text) === null && !BLOCKED_WORDS.some((word) => saysWholeWord(text, word))
}

async function resolveActorInfo(pool: Pool, userId: string) {
  const { rows } = await pool.query<{
    id: string | null
    name: string | null
    handle: string | null
    face: string | null
    avatar_asset_id: string | null
    account_name: string | null
  }>(
    `SELECT c.id, c.name, c.handle, c.face, c.avatar_asset_id, u.name AS account_name
     FROM "user" u
     LEFT JOIN creators c ON c.user_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [userId],
  )
  const r = rows[0]
  return {
    creatorId: r?.id ?? null,
    name: r?.name ?? r?.account_name ?? 'Player',
    handle: r?.handle ?? null,
    face: r?.face ?? null,
    avatarAssetId: r?.avatar_asset_id ?? null,
  }
}

async function pushNotification(
  pool: Pool,
  opts: {
    recipientUserId: string
    actorUserId: string
    kind: 'comment' | 'reply' | 'heart' | 'post_heart' | 'follow'
    targetUrl: string
    preview: string
  },
): Promise<void> {
  if (!opts.recipientUserId || opts.recipientUserId === opts.actorUserId) return
  try {
    const actor = await resolveActorInfo(pool, opts.actorUserId)
    await withUserScope(pool, opts.recipientUserId, (db) =>
      db.query(
        `INSERT INTO notifications(user_id, actor_name, actor_handle, actor_face, actor_avatar_asset_id, kind, target_url, preview)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          opts.recipientUserId,
          actor.name.slice(0, 48),
          actor.handle,
          actor.face,
          actor.avatarAssetId,
          opts.kind,
          opts.targetUrl.slice(0, 160),
          opts.preview.slice(0, 140),
        ],
      ),
    )
  } catch {
    // Non-critical notification side-effect; never block primary write.
  }
}

async function resolveAttachedStory(
  pool: Pool,
  kind: 'catalog' | 'story' | null,
  id: string | null,
): Promise<AttachedStoryCard | null> {
  if (!kind || !id) return null
  if (kind === 'catalog') {
    const ep = getCatalogEpisodeById(id)
    if (ep) {
      return {
        kind: 'catalog',
        id,
        title: ep.titleTh,
        tagline: ep.hookTh.slice(0, 120),
        backdrop: ep.primaryBackdropId,
        href: `/stories/${id}`,
      }
    }
    const uw = getUnchainedWorld(id, 'th')
    if (uw) {
      return {
        kind: 'catalog',
        id,
        title: uw.title,
        tagline: uw.tagline.slice(0, 120),
        backdrop: uw.scenes[0]?.backdrop,
        href: `/stories/${id}`,
      }
    }
    return null
  }
  if (!z.uuid().safeParse(id).success) return null
  const { rows } = await pool.query<{ title: string; tagline: string; backdrop: string | null }>(
    `SELECT story->>'title' AS title, story->>'tagline' AS tagline,
            COALESCE(story->'cover'->>'backdrop', story->'scenes'->0->>'backdrop') AS backdrop
     FROM created_story_versions WHERE slug=$1 ORDER BY version DESC LIMIT 1`,
    [id],
  )
  const row = rows[0]
  if (!row) return null
  return {
    kind: 'story',
    id,
    title: row.title,
    tagline: row.tagline?.slice(0, 120),
    ...(row.backdrop ? { backdrop: row.backdrop } : {}),
    href: `/s/${id}`,
  }
}

async function ensureCreatorRow(pool: Pool, userId: string): Promise<string> {
  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM creators WHERE user_id=$1 LIMIT 1`,
    [userId],
  )
  if (existing.rows[0]) return existing.rows[0].id
  const userRow = await pool.query<{ name: string | null }>(
    `SELECT name FROM "user" WHERE id=$1 LIMIT 1`,
    [userId],
  )
  const displayName = (userRow.rows[0]?.name ?? 'Player').trim().slice(0, 24) || 'Player'
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO creators(user_id, name, face, greeting, about, frame)
     VALUES($1, $2, 'avatar.f1-creator', 'Hello!', '', 'marquee')
     ON CONFLICT (user_id) DO UPDATE SET name = creators.name
     RETURNING id`,
    [userId, displayName],
  )
  return inserted.rows[0]?.id ?? ''
}

export function registerSocialRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  {
    pool,
    getUserId,
    rateLimiter: providedLimiter,
    publicReadBulkhead,
    reportSecret = 'ep-social-report',
  }: SocialRouteDeps,
): void {
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
  const runPublic = <T>(fn: () => Promise<T>) =>
    publicReadBulkhead ? publicReadBulkhead.run(fn) : fn()
  const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new AppError(413, 'BAD_REQUEST')
    },
  })

  // ---------------- UNIFIED COMMENTS (catalog / story / post) ----------------
  app.get('/api/comments', async (c) => {
    if (!pool)
      return c.json(CommentListResponse.parse({ comments: [], total: 0, nextCursor: null }))
    const targetKind = CommentTargetKind.safeParse(c.req.query('targetKind'))
    const targetId = (c.req.query('targetId') ?? '').trim()
    if (!targetKind.success || !targetId || targetId.length > 80) {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const sort = c.req.query('sort') === 'top' ? 'top' : 'new'
    const cursor = c.req.query('cursor') ?? null
    const limit = Math.max(1, Math.min(40, Number(c.req.query('limit') ?? '20') || 20))
    const user = (await getUserId?.(c.req.raw)) ?? null

    let beforeIso: string | null = null
    if (cursor) {
      const d = new Date(cursor)
      if (!Number.isNaN(d.getTime())) beforeIso = d.toISOString()
    }

    const data = await runPublic(async () => {
      // Determine target owner so creator badge & moderation rights work accurately.
      let ownerUserId: string | null = null
      if (targetKind.data === 'story' && z.uuid().safeParse(targetId).success) {
        const o = await pool.query<{ author_id: string }>(
          `SELECT author_id FROM created_stories WHERE slug=$1 LIMIT 1`,
          [targetId],
        )
        ownerUserId = o.rows[0]?.author_id ?? null
      } else if (targetKind.data === 'post' && z.uuid().safeParse(targetId).success) {
        const o = await pool.query<{ author_id: string }>(
          `SELECT author_id FROM creator_posts WHERE id=$1 LIMIT 1`,
          [targetId],
        )
        ownerUserId = o.rows[0]?.author_id ?? null
      }

      const blockedSet = new Set<string>()
      if (user) {
        const b = await withUserScope(pool, user, (db) =>
          db.query<{ blocked_user_id: string }>(
            `SELECT blocked_user_id FROM user_blocks WHERE user_id=$1`,
            [user],
          ),
        ).catch(() => ({ rows: [] }))
        for (const r of b.rows) blockedSet.add(r.blocked_user_id)
      }

      const orderClause =
        sort === 'top'
          ? 'sc.is_pinned DESC, sc.hearts_count DESC, sc.created_at DESC'
          : 'sc.is_pinned DESC, sc.created_at DESC'

      const totalRes = await pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM social_comments
         WHERE target_kind=$1 AND target_id=$2 AND parent_id IS NULL AND deleted_at IS NULL AND hidden_at IS NULL`,
        [targetKind.data, targetId],
      )

      const { rows } = await pool.query<{
        id: string
        target_kind: 'catalog' | 'story' | 'post'
        target_id: string
        parent_id: string | null
        author_id: string
        body: string
        is_spoiler: boolean
        is_pinned: boolean
        hearts_count: number
        replies_count: number
        created_at: Date
        creator_id: string | null
        author_name: string | null
        author_handle: string | null
        author_face: string | null
        author_avatar_asset_id: string | null
        author_frame: string | null
        account_name: string | null
        is_hearted: boolean
        endings_found: number
      }>(
        `SELECT sc.id, sc.target_kind, sc.target_id, sc.parent_id, sc.author_id, sc.body,
                sc.is_spoiler, sc.is_pinned, sc.hearts_count, sc.replies_count, sc.created_at,
                c.id AS creator_id, c.name AS author_name, c.handle AS author_handle,
                c.face AS author_face, c.avatar_asset_id AS author_avatar_asset_id, c.frame AS author_frame,
                u.name AS account_name,
                EXISTS(SELECT 1 FROM social_comment_hearts h WHERE h.comment_id=sc.id AND h.user_id=$3) AS is_hearted,
                COALESCE((SELECT cardinality(sp.endings) FROM story_progress sp WHERE sp.user_id=sc.author_id AND sp.story=sc.target_id), 0)::int AS endings_found
         FROM social_comments sc
         LEFT JOIN creators c ON c.user_id = sc.author_id
         LEFT JOIN "user" u ON u.id = sc.author_id
         WHERE sc.target_kind=$1 AND sc.target_id=$2 AND sc.parent_id IS NULL
           AND sc.deleted_at IS NULL AND sc.hidden_at IS NULL
           AND ($4::timestamptz IS NULL OR sc.created_at < $4::timestamptz)
         ORDER BY ${orderClause}
         LIMIT $5`,
        [targetKind.data, targetId, user ?? '', beforeIso, limit + 1],
      )

      const hasMore = rows.length > limit
      const topRows = rows.slice(0, limit).filter((r) => !blockedSet.has(r.author_id))
      const topIds = topRows.map((r) => r.id)

      const repliesByParent = new Map<string, SocialCommentItem[]>()
      if (topIds.length > 0) {
        const repRes = await pool.query<(typeof rows)[number]>(
          `SELECT sc.id, sc.target_kind, sc.target_id, sc.parent_id, sc.author_id, sc.body,
                  sc.is_spoiler, sc.is_pinned, sc.hearts_count, sc.replies_count, sc.created_at,
                  c.id AS creator_id, c.name AS author_name, c.handle AS author_handle,
                  c.face AS author_face, c.avatar_asset_id AS author_avatar_asset_id, c.frame AS author_frame,
                  u.name AS account_name,
                  EXISTS(SELECT 1 FROM social_comment_hearts h WHERE h.comment_id=sc.id AND h.user_id=$2) AS is_hearted,
                  0::int AS endings_found
           FROM social_comments sc
           LEFT JOIN creators c ON c.user_id = sc.author_id
           LEFT JOIN "user" u ON u.id = sc.author_id
           WHERE sc.parent_id = ANY($1::uuid[]) AND sc.deleted_at IS NULL AND sc.hidden_at IS NULL
           ORDER BY sc.created_at ASC
           LIMIT 120`,
          [topIds, user ?? ''],
        )
        for (const r of repRes.rows) {
          if (blockedSet.has(r.author_id) || !r.parent_id) continue
          const list = repliesByParent.get(r.parent_id) ?? []
          list.push({
            id: r.id,
            targetKind: r.target_kind,
            targetId: r.target_id,
            parentId: r.parent_id,
            author: {
              creatorId: r.creator_id,
              name: r.author_name ?? r.account_name ?? 'Player',
              handle: r.author_handle,
              face: r.author_face,
              avatarAssetId: r.author_avatar_asset_id,
              ...(r.author_frame ? { frame: r.author_frame } : {}),
              isCreator: Boolean(ownerUserId && r.author_id === ownerUserId),
            },
            body: r.body,
            isSpoiler: r.is_spoiler,
            isPinned: r.is_pinned,
            heartsCount: r.hearts_count,
            repliesCount: 0,
            isHearted: r.is_hearted,
            isMine: Boolean(user && r.author_id === user),
            canModerate: Boolean(user && (r.author_id === user || ownerUserId === user)),
            createdAt: r.created_at.toISOString(),
          })
          repliesByParent.set(r.parent_id, list)
        }
      }

      const comments: SocialCommentItem[] = topRows.map((r) => ({
        id: r.id,
        targetKind: r.target_kind,
        targetId: r.target_id,
        parentId: null,
        author: {
          creatorId: r.creator_id,
          name: r.author_name ?? r.account_name ?? 'Player',
          handle: r.author_handle,
          face: r.author_face,
          avatarAssetId: r.author_avatar_asset_id,
          ...(r.author_frame ? { frame: r.author_frame } : {}),
          isCreator: Boolean(ownerUserId && r.author_id === ownerUserId),
          ...(r.endings_found > 0 ? { endingsFound: r.endings_found } : {}),
        },
        body: r.body,
        isSpoiler: r.is_spoiler,
        isPinned: r.is_pinned,
        heartsCount: r.hearts_count,
        repliesCount: r.replies_count,
        isHearted: r.is_hearted,
        isMine: Boolean(user && r.author_id === user),
        canModerate: Boolean(user && (r.author_id === user || ownerUserId === user)),
        createdAt: r.created_at.toISOString(),
        replies: repliesByParent.get(r.id) ?? [],
      }))

      const nextCursor = hasMore ? (topRows.at(-1)?.created_at.toISOString() ?? null) : null
      return { comments, total: totalRes.rows[0]?.n ?? comments.length, nextCursor }
    })

    return c.json(CommentListResponse.parse(data))
  })

  app.post('/api/comments', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')

    const verdict = await rateLimiter.consume('social-comment', user, 5, MINUTE_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }

    const parsed = CreateCommentRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const { targetKind, targetId, parentId = null, body, isSpoiler = false } = parsed.data
    if (!isCleanPublicText(body)) throw new AppError(422, 'CONTENT_REFUSED')

    // Enforce 1-level threading (replies cannot have child replies).
    let parentAuthorId: string | null = null
    if (parentId) {
      const p = await pool.query<{ parent_id: string | null; author_id: string }>(
        `SELECT parent_id, author_id FROM social_comments WHERE id=$1 AND deleted_at IS NULL LIMIT 1`,
        [parentId],
      )
      if (!p.rows[0] || p.rows[0].parent_id !== null) throw new AppError(400, 'BAD_REQUEST')
      parentAuthorId = p.rows[0].author_id
    }

    // Duplicate body guard within 5 minutes.
    const dup = await pool.query<{ id: string }>(
      `SELECT id FROM social_comments
       WHERE author_id=$1 AND target_kind=$2 AND target_id=$3 AND body=$4
         AND created_at > now() - interval '5 minutes' AND deleted_at IS NULL
       LIMIT 1`,
      [user, targetKind, targetId, body],
    )
    if (dup.rows[0]) throw new AppError(409, 'BAD_REQUEST')

    const inserted = await withUserScope(pool, user, async (db) => {
      const res = await db.query<{ id: string; created_at: Date }>(
        `INSERT INTO social_comments(target_kind, target_id, parent_id, author_id, body, is_spoiler)
         VALUES($1,$2,$3,$4,$5,$6)
         RETURNING id, created_at`,
        [targetKind, targetId, parentId, user, body, isSpoiler],
      )
      if (parentId) {
        await db.query(`UPDATE social_comments SET replies_count = replies_count + 1 WHERE id=$1`, [
          parentId,
        ])
      } else if (targetKind === 'post' && z.uuid().safeParse(targetId).success) {
        await db.query(`UPDATE creator_posts SET replies_count = replies_count + 1 WHERE id=$1`, [
          targetId,
        ])
      }
      return res.rows[0] as { id: string; created_at: Date }
    })

    // Fire async notifications.
    const targetUrl =
      targetKind === 'catalog'
        ? `/stories/${targetId}`
        : targetKind === 'story'
          ? `/s/${targetId}`
          : `/feed?post=${targetId}`
    if (parentAuthorId) {
      void pushNotification(pool, {
        recipientUserId: parentAuthorId,
        actorUserId: user,
        kind: 'reply',
        targetUrl,
        preview: body,
      })
    } else if (targetKind === 'story' && z.uuid().safeParse(targetId).success) {
      const owner = await pool.query<{ author_id: string }>(
        `SELECT author_id FROM created_stories WHERE slug=$1 LIMIT 1`,
        [targetId],
      )
      if (owner.rows[0]) {
        void pushNotification(pool, {
          recipientUserId: owner.rows[0].author_id,
          actorUserId: user,
          kind: 'comment',
          targetUrl,
          preview: body,
        })
      }
    } else if (targetKind === 'post' && z.uuid().safeParse(targetId).success) {
      const owner = await pool.query<{ author_id: string }>(
        `SELECT author_id FROM creator_posts WHERE id=$1 LIMIT 1`,
        [targetId],
      )
      if (owner.rows[0]) {
        void pushNotification(pool, {
          recipientUserId: owner.rows[0].author_id,
          actorUserId: user,
          kind: 'comment',
          targetUrl,
          preview: body,
        })
      }
    }

    const actor = await resolveActorInfo(pool, user)
    return c.json(
      {
        comment: {
          id: inserted.id,
          targetKind,
          targetId,
          parentId,
          author: {
            creatorId: actor.creatorId,
            name: actor.name,
            handle: actor.handle,
            face: actor.face,
            avatarAssetId: actor.avatarAssetId,
            isCreator: false,
          },
          body,
          isSpoiler,
          isPinned: false,
          heartsCount: 0,
          repliesCount: 0,
          isHearted: false,
          isMine: true,
          canModerate: true,
          createdAt: inserted.created_at.toISOString(),
          replies: [],
        },
      },
      201,
    )
  })

  app.delete('/api/comments/:id', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')

    const existing = await pool.query<{
      author_id: string
      parent_id: string | null
      target_kind: string
      target_id: string
    }>(
      `SELECT author_id, parent_id, target_kind, target_id FROM social_comments WHERE id=$1 LIMIT 1`,
      [id.data],
    )
    const row = existing.rows[0]
    if (!row) throw new AppError(404, 'NOT_FOUND')
    if (row.author_id !== user) throw new AppError(403, 'FORBIDDEN')

    await withUserScope(pool, user, async (db) => {
      await db.query(`UPDATE social_comments SET deleted_at=now() WHERE id=$1 AND author_id=$2`, [
        id.data,
        user,
      ])
    })
    if (row.parent_id) {
      await pool.query(
        `UPDATE social_comments SET replies_count = GREATEST(0, replies_count - 1) WHERE id=$1`,
        [row.parent_id],
      )
    } else if (row.target_kind === 'post' && z.uuid().safeParse(row.target_id).success) {
      await pool.query(
        `UPDATE creator_posts SET replies_count = GREATEST(0, replies_count - 1) WHERE id=$1`,
        [row.target_id],
      )
    }
    return c.json({ ok: true })
  })

  app.on(['PUT', 'DELETE'], '/api/comments/:id/heart', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')
    const isOn = c.req.method === 'PUT'

    const delta = await withUserScope(pool, user, async (db) => {
      if (isOn) {
        const ins = await db.query(
          `INSERT INTO social_comment_hearts(comment_id, user_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING comment_id`,
          [id.data, user],
        )
        return ins.rowCount ?? 0
      }
      const del = await db.query(
        `DELETE FROM social_comment_hearts WHERE comment_id=$1 AND user_id=$2`,
        [id.data, user],
      )
      return -(del.rowCount ?? 0)
    })
    if (delta !== 0) {
      await pool.query(
        `UPDATE social_comments SET hearts_count = GREATEST(0, hearts_count + $2) WHERE id=$1`,
        [id.data, delta],
      )
    }
    return c.body(null, 204)
  })

  app.patch('/api/comments/:id/pin', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')

    const target = await pool.query<{
      target_kind: string
      target_id: string
      is_pinned: boolean
    }>(
      `SELECT target_kind, target_id, is_pinned FROM social_comments WHERE id=$1 AND parent_id IS NULL AND deleted_at IS NULL LIMIT 1`,
      [id.data],
    )
    const row = target.rows[0]
    if (!row) throw new AppError(404, 'NOT_FOUND')

    let isOwner = false
    if (row.target_kind === 'story' && z.uuid().safeParse(row.target_id).success) {
      const o = await pool.query(
        `SELECT 1 FROM created_stories WHERE slug=$1 AND author_id=$2 LIMIT 1`,
        [row.target_id, user],
      )
      isOwner = o.rows.length > 0
    } else if (row.target_kind === 'post' && z.uuid().safeParse(row.target_id).success) {
      const o = await pool.query(
        `SELECT 1 FROM creator_posts WHERE id=$1 AND author_id=$2 LIMIT 1`,
        [row.target_id, user],
      )
      isOwner = o.rows.length > 0
    }
    if (!isOwner) throw new AppError(403, 'FORBIDDEN')

    const nextPinned = !row.is_pinned
    if (nextPinned) {
      await pool.query(
        `UPDATE social_comments SET is_pinned=false WHERE target_kind=$1 AND target_id=$2 AND is_pinned=true`,
        [row.target_kind, row.target_id],
      )
    }
    await pool.query(`UPDATE social_comments SET is_pinned=$2 WHERE id=$1`, [id.data, nextPinned])
    return c.json({ ok: true, isPinned: nextPinned })
  })

  // ---------------- X-STYLE CREATOR POSTS & /feed ----------------
  app.get('/api/posts', async (c) => {
    if (!pool) return c.json(PostFeedResponse.parse({ posts: [], nextCursor: null }))
    const scope = c.req.query('scope') ?? 'latest'
    const creatorId = c.req.query('creatorId') ?? null
    const cursor = c.req.query('cursor') ?? null
    const limit = Math.max(1, Math.min(30, Number(c.req.query('limit') ?? '15') || 15))
    const user = (await getUserId?.(c.req.raw)) ?? null

    let beforeIso: string | null = null
    if (cursor) {
      const d = new Date(cursor)
      if (!Number.isNaN(d.getTime())) beforeIso = d.toISOString()
    }

    const data = await runPublic(async () => {
      const blockedSet = new Set<string>()
      if (user) {
        const b = await withUserScope(pool, user, (db) =>
          db.query<{ blocked_user_id: string }>(
            `SELECT blocked_user_id FROM user_blocks WHERE user_id=$1`,
            [user],
          ),
        ).catch(() => ({ rows: [] }))
        for (const r of b.rows) blockedSet.add(r.blocked_user_id)
      }

      let whereExtra = ''
      const params: unknown[] = [user ?? '', beforeIso, limit + 1]
      if (scope === 'creator' && creatorId && z.uuid().safeParse(creatorId).success) {
        params.push(creatorId)
        whereExtra = `AND p.creator_id = $${params.length}`
      } else if (scope === 'following' && user) {
        params.push(user)
        whereExtra = `AND (p.creator_id IN (SELECT creator_id FROM creator_followers WHERE user_id = $${params.length}) OR p.author_id = $${params.length})`
      }

      const { rows } = await pool.query<{
        id: string
        creator_id: string
        author_id: string
        body: string
        kind: 'update' | 'release' | 'teaser' | 'poll'
        media_asset_ids: string[]
        attached_story_kind: 'catalog' | 'story' | null
        attached_story_id: string | null
        is_pinned: boolean
        hearts_count: number
        replies_count: number
        created_at: Date
        author_name: string
        author_handle: string | null
        author_face: string
        author_avatar_asset_id: string | null
        author_frame: string
        is_hearted: boolean
      }>(
        `SELECT p.id, p.creator_id, p.author_id, p.body, p.kind, p.media_asset_ids,
                p.attached_story_kind, p.attached_story_id, p.is_pinned,
                p.hearts_count, p.replies_count, p.created_at,
                c.name AS author_name, c.handle AS author_handle, c.face AS author_face,
                c.avatar_asset_id AS author_avatar_asset_id, c.frame AS author_frame,
                EXISTS(SELECT 1 FROM creator_post_hearts h WHERE h.post_id=p.id AND h.user_id=$1) AS is_hearted
         FROM creator_posts p
         JOIN creators c ON c.id = p.creator_id
         WHERE p.deleted_at IS NULL AND p.hidden_at IS NULL
           AND ($2::timestamptz IS NULL OR p.created_at < $2::timestamptz)
           ${whereExtra}
         ORDER BY ${scope === 'creator' ? 'p.is_pinned DESC, p.created_at DESC' : 'p.created_at DESC'}
         LIMIT $3`,
        params,
      )

      const hasMore = rows.length > limit
      const visible = rows.slice(0, limit).filter((r) => !blockedSet.has(r.author_id))

      const posts: CreatorPostItem[] = await Promise.all(
        visible.map(async (r) => ({
          id: r.id,
          creatorId: r.creator_id,
          author: {
            creatorId: r.creator_id,
            name: r.author_name,
            handle: r.author_handle,
            face: r.author_face,
            avatarAssetId: r.author_avatar_asset_id,
            frame: r.author_frame,
            isCreator: true,
          },
          body: r.body,
          kind: r.kind,
          mediaUrls: (r.media_asset_ids ?? []).slice(0, 2).map((aid) => `/api/assets/${aid}`),
          attachedStory: await resolveAttachedStory(
            pool,
            r.attached_story_kind,
            r.attached_story_id,
          ),
          isPinned: r.is_pinned,
          heartsCount: r.hearts_count,
          repliesCount: r.replies_count,
          isHearted: r.is_hearted,
          isMine: Boolean(user && r.author_id === user),
          createdAt: r.created_at.toISOString(),
        })),
      )

      const nextCursor = hasMore ? (visible.at(-1)?.created_at.toISOString() ?? null) : null
      return { posts, nextCursor }
    })

    return c.json(PostFeedResponse.parse(data))
  })

  app.post('/api/posts', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')

    const verdict = await rateLimiter.consume('social-post', user, 10, HOUR_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }

    const parsed = CreatePostRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const {
      body,
      kind,
      mediaAssetIds = [],
      attachedStoryKind = null,
      attachedStoryId = null,
    } = parsed.data
    if (!isCleanPublicText(body)) throw new AppError(422, 'CONTENT_REFUSED')

    const creatorId = await ensureCreatorRow(pool, user)
    const row = await withUserScope(pool, user, async (db) => {
      const ins = await db.query<{ id: string; created_at: Date }>(
        `INSERT INTO creator_posts(creator_id, author_id, body, kind, media_asset_ids, attached_story_kind, attached_story_id)
         VALUES($1,$2,$3,$4,$5,$6,$7)
         RETURNING id, created_at`,
        [creatorId, user, body, kind, mediaAssetIds, attachedStoryKind, attachedStoryId],
      )
      return ins.rows[0] as { id: string; created_at: Date }
    })
    await pool
      .query(`UPDATE creators SET posts_count = posts_count + 1 WHERE id=$1`, [creatorId])
      .catch(() => {})

    const actor = await resolveActorInfo(pool, user)
    const attachedStory = await resolveAttachedStory(pool, attachedStoryKind, attachedStoryId)

    return c.json(
      {
        post: {
          id: row.id,
          creatorId,
          author: {
            creatorId,
            name: actor.name,
            handle: actor.handle,
            face: actor.face,
            avatarAssetId: actor.avatarAssetId,
            isCreator: true,
          },
          body,
          kind,
          mediaUrls: mediaAssetIds.map((aid) => `/api/assets/${aid}`),
          attachedStory,
          isPinned: false,
          heartsCount: 0,
          repliesCount: 0,
          isHearted: false,
          isMine: true,
          createdAt: row.created_at.toISOString(),
        },
      },
      201,
    )
  })

  app.delete('/api/posts/:id', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')

    const res = await withUserScope(pool, user, (db) =>
      db.query(
        `UPDATE creator_posts SET deleted_at=now() WHERE id=$1 AND author_id=$2 AND deleted_at IS NULL RETURNING creator_id`,
        [id.data, user],
      ),
    )
    if (!res.rows[0]) throw new AppError(404, 'NOT_FOUND')
    return c.json({ ok: true })
  })

  app.on(['PUT', 'DELETE'], '/api/posts/:id/heart', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')
    const isOn = c.req.method === 'PUT'

    const delta = await withUserScope(pool, user, async (db) => {
      if (isOn) {
        const ins = await db.query(
          `INSERT INTO creator_post_hearts(post_id, user_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING post_id`,
          [id.data, user],
        )
        return ins.rowCount ?? 0
      }
      const del = await db.query(
        `DELETE FROM creator_post_hearts WHERE post_id=$1 AND user_id=$2`,
        [id.data, user],
      )
      return -(del.rowCount ?? 0)
    })
    if (delta !== 0) {
      const updated = await pool.query<{ author_id: string; body: string }>(
        `UPDATE creator_posts SET hearts_count = GREATEST(0, hearts_count + $2) WHERE id=$1 RETURNING author_id, body`,
        [id.data, delta],
      )
      if (delta > 0 && updated.rows[0]) {
        void pushNotification(pool, {
          recipientUserId: updated.rows[0].author_id,
          actorUserId: user,
          kind: 'post_heart',
          targetUrl: `/feed?post=${id.data}`,
          preview: updated.rows[0].body,
        })
      }
    }
    return c.body(null, 204)
  })

  // ---------------- NOTIFICATIONS, REPORTS & USER BLOCKS ----------------
  app.get('/api/notifications', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) return c.json(NotificationListResponse.parse({ notifications: [], unreadCount: 0 }))
    try {
      const res = await withUserScope(pool, user, (db) =>
        db.query<{
          id: string
          actor_name: string
          actor_handle: string | null
          actor_face: string | null
          actor_avatar_asset_id: string | null
          kind: 'comment' | 'reply' | 'heart' | 'post_heart' | 'follow'
          target_url: string
          preview: string
          read_at: Date | null
          created_at: Date
        }>(
          `SELECT id, actor_name, actor_handle, actor_face, actor_avatar_asset_id,
                  kind, target_url, preview, read_at, created_at
           FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30`,
          [user],
        ),
      )
      const notifications = res.rows.map((r) => ({
        id: r.id,
        actorName: r.actor_name,
        actorHandle: r.actor_handle,
        actorFace: r.actor_face,
        actorAvatarAssetId: r.actor_avatar_asset_id,
        kind: r.kind,
        targetUrl: r.target_url,
        preview: r.preview,
        readAt: r.read_at ? r.read_at.toISOString() : null,
        createdAt: r.created_at.toISOString(),
      }))
      const unreadCount = notifications.filter((n) => n.readAt === null).length
      return c.json(NotificationListResponse.parse({ notifications, unreadCount }))
    } catch (error) {
      if ((error as { code?: string } | null)?.code === '42P01') {
        return c.json(NotificationListResponse.parse({ notifications: [], unreadCount: 0 }))
      }
      throw error
    }
  })

  app.post('/api/notifications/read', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) return c.json({ ok: true })
    await withUserScope(pool, user, (db) =>
      db.query(`UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL`, [
        user,
      ]),
    ).catch(() => {})
    return c.json({ ok: true })
  })

  app.post('/api/social/report', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const verdict = await rateLimiter.consume('social-report', user, 12, HOUR_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }
    const parsed = SocialReportRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const { targetKind, targetId, reason } = parsed.data
    const reporterHash = createHmac('sha256', reportSecret)
      .update(`social-report:${user}`)
      .digest('hex')

    const ins = await withUserScope(pool, reporterHash, (db) =>
      db.query(
        `INSERT INTO social_reports(target_kind, target_id, reporter_hash, reason)
         VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING target_id`,
        [targetKind, targetId, reporterHash, reason],
      ),
    )
    if ((ins.rowCount ?? 0) > 0) {
      const table = targetKind === 'comment' ? 'social_comments' : 'creator_posts'
      await pool.query(
        `UPDATE ${table}
         SET reports_count = reports_count + 1,
             hidden_at = CASE WHEN reports_count + 1 >= $2 THEN COALESCE(hidden_at, now()) ELSE hidden_at END
         WHERE id = $1`,
        [targetId, AUTO_HIDE_REPORTS],
      )
    }
    return c.json({ ok: true }, 201)
  })

  app.on(['PUT', 'DELETE'], '/api/users/:userId/block', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const target = c.req.param('userId')
    if (!target || target === user || target.length > 64) throw new AppError(400, 'BAD_REQUEST')
    const isOn = c.req.method === 'PUT'
    await withUserScope(pool, user, (db) =>
      isOn
        ? db.query(
            `INSERT INTO user_blocks(user_id, blocked_user_id) VALUES($1,$2) ON CONFLICT DO NOTHING`,
            [user, target],
          )
        : db.query(`DELETE FROM user_blocks WHERE user_id=$1 AND blocked_user_id=$2`, [
            user,
            target,
          ]),
    )
    return c.body(null, 204)
  })

  // ---------------- FAN MAIL LETTERS ("Send a letter") ----------------
  app.get('/api/creators/:id/letters', async (c) => {
    const cid = z.uuid().safeParse(c.req.param('id'))
    if (!cid.success) throw new AppError(404, 'NOT_FOUND')
    if (!pool) return c.json({ letters: [] as CreatorLetterItem[] })
    const viewer = await getUserId?.(c.req.raw)
    try {
      const res = await withUserScope(pool, viewer ?? 'anon', (db) =>
        db.query<{
          id: string
          creator_id: string
          recipient_user_id: string
          sender_user_id: string
          sender_name: string
          body: string
          reply_body: string | null
          replied_at: Date | null
          is_public: boolean
          created_at: Date
        }>(
          `SELECT id, creator_id, recipient_user_id, sender_user_id, sender_name, body, reply_body, replied_at, is_public, created_at
           FROM creator_letters
           WHERE creator_id = $1::uuid
           ORDER BY created_at DESC LIMIT 30`,
          [cid.data],
        ),
      )
      const letters: CreatorLetterItem[] = res.rows.map((r) => ({
        id: r.id,
        creatorId: r.creator_id,
        senderName: r.sender_name,
        body: r.body,
        replyBody: r.reply_body,
        repliedAt: r.replied_at ? r.replied_at.toISOString() : null,
        isPublic: r.is_public,
        isMine: Boolean(viewer && (r.recipient_user_id === viewer || r.sender_user_id === viewer)),
        createdAt: r.created_at.toISOString(),
      }))
      return c.json({ letters })
    } catch (error) {
      if ((error as { code?: string } | null)?.code === '42P01') return c.json({ letters: [] })
      throw error
    }
  })

  app.post('/api/creators/:id/letters', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const cid = z.uuid().safeParse(c.req.param('id'))
    if (!cid.success) throw new AppError(404, 'NOT_FOUND')
    const verdict = await rateLimiter.consume('social-letter', user, 10, HOUR_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }
    const parsed = CreateLetterRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!isCleanPublicText(parsed.data.body)) throw new AppError(422, 'CONTENT_REFUSED')

    const target = await pool.query<{ user_id: string }>(
      `SELECT user_id FROM creators WHERE id=$1::uuid LIMIT 1`,
      [cid.data],
    )
    const recipientUserId = target.rows[0]?.user_id
    if (!recipientUserId) throw new AppError(404, 'NOT_FOUND')
    const actor = await resolveActorInfo(pool, user)
    const ins = await withUserScope(pool, user, (db) =>
      db.query<{ id: string; created_at: Date }>(
        `INSERT INTO creator_letters(creator_id, recipient_user_id, sender_user_id, sender_name, body)
         VALUES($1::uuid, $2::text, $3::text, $4::text, $5::text)
         RETURNING id, created_at`,
        [cid.data, recipientUserId, user, actor.name.slice(0, 48), parsed.data.body],
      ),
    )
    const row = ins.rows[0]
    if (!row) throw new AppError(500, 'INTERNAL_ERROR')
    void pushNotification(pool, {
      recipientUserId,
      actorUserId: user,
      kind: 'comment',
      targetUrl: `/c/${cid.data}`,
      preview: parsed.data.body,
    })
    const letter: CreatorLetterItem = {
      id: row.id,
      creatorId: cid.data,
      senderName: actor.name.slice(0, 48),
      body: parsed.data.body,
      replyBody: null,
      repliedAt: null,
      isPublic: false,
      isMine: true,
      createdAt: row.created_at.toISOString(),
    }
    return c.json({ letter }, 201)
  })

  app.patch('/api/creator-letters/:id', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')
    const parsed = ReplyLetterRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!isCleanPublicText(parsed.data.replyBody)) throw new AppError(422, 'CONTENT_REFUSED')
    const upd = await withUserScope(pool, user, (db) =>
      db.query<{ id: string; replied_at: Date; is_public: boolean }>(
        `UPDATE creator_letters
         SET reply_body=$2::text, replied_at=now(), is_public=$3::boolean
         WHERE id=$1::uuid AND recipient_user_id=$4::text
         RETURNING id, replied_at, is_public`,
        [id.data, parsed.data.replyBody, parsed.data.isPublic, user],
      ),
    )
    if (!upd.rows[0]) throw new AppError(404, 'NOT_FOUND')
    return c.json({
      id: upd.rows[0].id,
      replyBody: parsed.data.replyBody,
      repliedAt: upd.rows[0].replied_at.toISOString(),
      isPublic: upd.rows[0].is_public,
    })
  })

  app.delete('/api/creator-letters/:id', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')
    await withUserScope(pool, user, (db) =>
      db.query(
        `DELETE FROM creator_letters WHERE id=$1::uuid AND (recipient_user_id=$2::text OR sender_user_id=$2::text)`,
        [id.data, user],
      ),
    )
    return c.body(null, 204)
  })

  // ---------------- CREATOR PLAYLISTS (3-Collage Story Shelves) ----------------
  app.get('/api/creators/:id/playlists', async (c) => {
    const cid = z.uuid().safeParse(c.req.param('id'))
    if (!cid.success) throw new AppError(404, 'NOT_FOUND')
    if (!pool) return c.json({ playlists: [] as CreatorPlaylistItem[] })
    const viewer = await getUserId?.(c.req.raw)
    try {
      const res = await withUserScope(pool, viewer ?? 'anon', (db) =>
        db.query<{
          id: string
          creator_id: string
          owner_user_id: string
          title: string
          visibility: 'public' | 'private'
          created_at: Date
        }>(
          `SELECT id, creator_id, owner_user_id, title, visibility, created_at
           FROM creator_playlists
           WHERE creator_id=$1::uuid
           ORDER BY created_at DESC LIMIT 24`,
          [cid.data],
        ),
      )
      const playlistIds = res.rows.map((r) => r.id)
      const itemsByPl = new Map<
        string,
        Array<{ story_kind: 'catalog' | 'story'; story_id: string }>
      >()
      if (playlistIds.length > 0) {
        const it = await withUserScope(pool, viewer ?? 'anon', (db) =>
          db.query<{ playlist_id: string; story_kind: 'catalog' | 'story'; story_id: string }>(
            `SELECT playlist_id, story_kind, story_id
             FROM creator_playlist_items
             WHERE playlist_id = ANY($1::uuid[])
             ORDER BY position ASC, added_at DESC`,
            [playlistIds],
          ),
        )
        for (const row of it.rows) {
          const list = itemsByPl.get(row.playlist_id) ?? []
          list.push(row)
          itemsByPl.set(row.playlist_id, list)
        }
      }
      const playlists: CreatorPlaylistItem[] = await Promise.all(
        res.rows.map(async (r) => {
          const refs = itemsByPl.get(r.id) ?? []
          const resolved = (
            await Promise.all(
              refs.slice(0, 12).map(async (ref) => {
                const card = await resolveAttachedStory(pool, ref.story_kind, ref.story_id)
                if (!card) return null
                return {
                  kind: card.kind,
                  id: card.id,
                  title: card.title,
                  ...(card.backdrop ? { backdrop: card.backdrop } : {}),
                  href: card.href,
                }
              }),
            )
          ).filter((x): x is NonNullable<typeof x> => x !== null)
          return {
            id: r.id,
            creatorId: r.creator_id,
            title: r.title,
            visibility: r.visibility,
            itemsCount: refs.length,
            previewBackdrops: resolved
              .map((x) => x.backdrop)
              .filter((b): b is string => Boolean(b))
              .slice(0, 3),
            items: resolved,
            isMine: Boolean(viewer && r.owner_user_id === viewer),
            createdAt: r.created_at.toISOString(),
          }
        }),
      )
      return c.json({ playlists })
    } catch (error) {
      if ((error as { code?: string } | null)?.code === '42P01') return c.json({ playlists: [] })
      throw error
    }
  })

  app.post('/api/creators/:id/playlists', limitBody, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const cid = z.uuid().safeParse(c.req.param('id'))
    if (!cid.success) throw new AppError(404, 'NOT_FOUND')
    const own = await pool.query<{ id: string }>(
      `SELECT id FROM creators WHERE id=$1::uuid AND user_id=$2::text LIMIT 1`,
      [cid.data, user],
    )
    if (!own.rows[0]) throw new AppError(403, 'FORBIDDEN')
    const parsed = CreatePlaylistRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!isCleanPublicText(parsed.data.title)) throw new AppError(422, 'CONTENT_REFUSED')

    const created = await withUserScope(pool, user, async (db) => {
      const ins = await db.query<{ id: string; created_at: Date }>(
        `INSERT INTO creator_playlists(creator_id, owner_user_id, title, visibility)
         VALUES($1::uuid, $2::text, $3::text, $4::text)
         RETURNING id, created_at`,
        [cid.data, user, parsed.data.title, parsed.data.visibility],
      )
      const row = ins.rows[0]
      if (!row) throw new AppError(500, 'INTERNAL_ERROR')
      const items = parsed.data.items ?? []
      for (let i = 0; i < items.length; i++) {
        const item = items[i]
        if (!item) continue
        await db.query(
          `INSERT INTO creator_playlist_items(playlist_id, owner_user_id, story_kind, story_id, position)
           VALUES($1::uuid, $2::text, $3::text, $4::text, $5::int)
           ON CONFLICT DO NOTHING`,
          [row.id, user, item.kind, item.id, i],
        )
      }
      return row
    })

    const resolvedItems = (
      await Promise.all(
        (parsed.data.items ?? []).map(async (ref) => {
          const card = await resolveAttachedStory(pool, ref.kind, ref.id)
          if (!card) return null
          return {
            kind: card.kind,
            id: card.id,
            title: card.title,
            ...(card.backdrop ? { backdrop: card.backdrop } : {}),
            href: card.href,
          }
        }),
      )
    ).filter((x): x is NonNullable<typeof x> => x !== null)

    const playlist: CreatorPlaylistItem = {
      id: created.id,
      creatorId: cid.data,
      title: parsed.data.title,
      visibility: parsed.data.visibility,
      itemsCount: resolvedItems.length,
      previewBackdrops: resolvedItems
        .map((x) => x.backdrop)
        .filter((b): b is string => Boolean(b))
        .slice(0, 3),
      items: resolvedItems,
      isMine: true,
      createdAt: created.created_at.toISOString(),
    }
    return c.json({ playlist }, 201)
  })

  app.delete('/api/creator-playlists/:id', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const id = z.uuid().safeParse(c.req.param('id'))
    if (!id.success) throw new AppError(404, 'NOT_FOUND')
    await withUserScope(pool, user, (db) =>
      db.query(`DELETE FROM creator_playlists WHERE id=$1::uuid AND owner_user_id=$2::text`, [
        id.data,
        user,
      ]),
    )
    return c.body(null, 204)
  })
}
