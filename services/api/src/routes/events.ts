import { CreatorEventJoinRequest, Slug } from '@ep/contracts'
import type { Hono } from 'hono'
import type { Pool } from 'pg'
import { withUserScope } from '../adapters/postgres.ts'
import { AppError } from '../lib/errors.ts'

export interface CreatorEventsRouteDeps {
  pool?: Pool | undefined
  getUserId?: ((req: Request) => Promise<string | null>) | undefined
}

interface EventRow {
  id: string
  slug: string
  i18n_json: Record<string, { title?: string; subtitle?: string }>
  banner_url: string | null
  starts_at: Date
  ends_at: Date
  rules_json: {
    minNodes?: number
    minCast?: number
    minEndings?: number
    requiredTag?: string
    minTurnsPerStory?: number
    minUniquePlayers?: number
    minTurnsPerPlayer?: number
  }
  max_stories_per_user: number
  reward_coins: number
  continuity_multiplier: number
  active: boolean
}

function formatEvent(row: EventRow) {
  return {
    id: row.id,
    slug: row.slug,
    i18n: row.i18n_json ?? {},
    bannerUrl: row.banner_url,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    rules: row.rules_json ?? {},
    maxStoriesPerUser: row.max_stories_per_user,
    rewardCoins: row.reward_coins,
    continuityMultiplier: row.continuity_multiplier,
    active: row.active,
  }
}

export function registerCreatorEventsRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: CreatorEventsRouteDeps,
): void {
  app.get('/api/events', async (c) => {
    if (!deps.pool) {
      return c.json({ events: [] })
    }
    const { rows } = await deps.pool.query<EventRow>(
      `SELECT * FROM creator_events
       WHERE active = true
       ORDER BY ends_at DESC
       LIMIT 20`,
    )
    return c.json({ events: rows.map(formatEvent) })
  })

  app.get('/api/events/:slug', async (c) => {
    const parsed = Slug.safeParse(c.req.param('slug'))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!deps.pool) throw new AppError(404, 'NOT_FOUND')
    const { rows } = await deps.pool.query<EventRow>(
      'SELECT * FROM creator_events WHERE slug = $1 LIMIT 1',
      [parsed.data],
    )
    const event = rows[0]
    if (!event) throw new AppError(404, 'NOT_FOUND')

    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) {
      return c.json({ event: formatEvent(event), myEntries: [], myBadges: [] })
    }
    const pool = deps.pool
    const extra = await withUserScope(pool, userId, async (db) => {
      const { rows: entryRows } = await db.query(
        `SELECT story_id, status, verified_turns, verified_unique_players, criteria_json, joined_at
         FROM creator_event_entries
         WHERE event_id = $1 AND user_id = $2
         ORDER BY joined_at DESC`,
        [event.id, userId],
      )
      const { rows: badgeRows } = await db.query(
        `SELECT badge_id, frame_id, granted_at
         FROM user_badges
         WHERE user_id = $1
         ORDER BY granted_at DESC`,
        [userId],
      )
      return { myEntries: entryRows, myBadges: badgeRows }
    })
    return c.json({ event: formatEvent(event), ...extra })
  })

  app.post('/api/events/:slug/join', async (c) => {
    const slugParsed = Slug.safeParse(c.req.param('slug'))
    if (!slugParsed.success) throw new AppError(400, 'BAD_REQUEST')
    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const body = CreatorEventJoinRequest.safeParse(await c.req.json().catch(() => null))
    if (!body.success) throw new AppError(400, 'BAD_REQUEST')
    if (!deps.pool) throw new AppError(503, 'INTERNAL_ERROR')

    const pool = deps.pool
    const { rows: evRows } = await pool.query<EventRow>(
      'SELECT * FROM creator_events WHERE slug = $1 AND active = true LIMIT 1',
      [slugParsed.data],
    )
    const event = evRows[0]
    if (!event) throw new AppError(404, 'NOT_FOUND')
    const now = Date.now()
    if (now < event.starts_at.getTime() || now > event.ends_at.getTime()) {
      return c.json({ error: 'EVENT_CLOSED' }, 409)
    }

    const result = await withUserScope(pool, userId, async (db) => {
      const { rows: countRows } = await db.query<{ cnt: number }>(
        'SELECT count(*)::int AS cnt FROM creator_event_entries WHERE event_id = $1 AND user_id = $2',
        [event.id, userId],
      )
      if ((countRows[0]?.cnt ?? 0) >= event.max_stories_per_user) {
        return { ok: false as const, error: 'MAX_ENTRIES_REACHED' }
      }
      // Verify live plays & engaged sessions from story_plays (privacy-preserving anonymous sessions)
      const minTurnsPerPlayer = event.rules_json?.minTurnsPerPlayer ?? 3
      const { rows: playRows } = await db.query<{ turns: number; unique_players: number }>(
        `SELECT
           COALESCE(SUM(GREATEST(turns, 0)), 0)::int AS turns,
           COUNT(DISTINCT CASE WHEN turns >= $2 THEN id END)::int AS unique_players
         FROM story_plays
         WHERE slug = $1`,
        [body.data.storyId, minTurnsPerPlayer],
      )
      const verifiedTurns = Number(playRows[0]?.turns ?? 0)
      const verifiedUniquePlayers = Number(playRows[0]?.unique_players ?? 0)

      await db.query(
        `INSERT INTO creator_event_entries (
           event_id, user_id, story_id, status, verified_turns, verified_unique_players
         ) VALUES ($1,$2,$3,'joined',$4,$5)
         ON CONFLICT (event_id, story_id) DO NOTHING`,
        [event.id, userId, body.data.storyId, verifiedTurns, verifiedUniquePlayers],
      )
      await db.query(
        `INSERT INTO user_badges (user_id, badge_id, frame_id, event_id)
         VALUES ($1, 'creator_debut', 'frame_gold_debut', $2)
         ON CONFLICT (user_id, badge_id) DO NOTHING`,
        [userId, event.id],
      )
      return { ok: true as const, verifiedTurns, verifiedUniquePlayers }
    })

    if (!result.ok) return c.json({ error: result.error }, 409)
    return c.json(result, 201)
  })

  app.get('/api/my-badges', async (c) => {
    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (!deps.pool) return c.json({ badges: [] })
    const badges = await withUserScope(deps.pool, userId, async (db) => {
      const { rows } = await db.query(
        `SELECT badge_id, frame_id, event_id, granted_at
         FROM user_badges
         WHERE user_id = $1
         ORDER BY granted_at DESC`,
        [userId],
      )
      return rows
    })
    return c.json({ badges })
  })
}
