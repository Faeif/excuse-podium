import {
  type CreatorPage,
  type CreatorProfile,
  type CreatorRanking,
  HandleSchema,
  isReservedHandle,
  type OwnCreator,
  type PopularStories,
  type StoryStanding,
} from '@ep/contracts'
import type { CommunityRules } from '@ep/scenarios'
import type { Pool } from 'pg'
import { AppError } from '../lib/errors.ts'

const PROFILE_LEGACY = 'id,name,face,greeting,about,home,frame,pinned'
const PROFILE_V2 = `id,name,handle,face,avatar_asset_id AS "avatarAssetId",banner_asset_id AS "bannerAssetId",greeting,about,home,frame,pinned,links,COALESCE(show_likes,true) AS "showLikes"`
const FOLLOWERS = '(SELECT count(*)::int FROM creator_followers f WHERE f.creator_id=c.id)'
const FOLLOWED =
  'EXISTS (SELECT 1 FROM creator_followers f WHERE f.creator_id=c.id AND f.user_id=$2)'
const HANDLE_COOLDOWN_DAYS = 14

function cleanCreatorRow(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {
    id: row.id,
    name: row.name,
    face: row.face,
    greeting: row.greeting,
    about: row.about ?? '',
    home: row.home ?? null,
    frame: row.frame ?? 'marquee',
    pinned: row.pinned ?? null,
  }
  if (row.handle !== undefined) out.handle = row.handle
  if (row.avatarAssetId !== undefined) out.avatarAssetId = row.avatarAssetId
  if (row.bannerAssetId !== undefined) out.bannerAssetId = row.bannerAssetId
  if (row.links && typeof row.links === 'object' && Object.keys(row.links).length > 0) {
    out.links = row.links
  }
  if (typeof row.showLikes === 'boolean') out.showLikes = row.showLikes
  return out
}

export async function checkHandleAvailability(
  pool: Pool,
  rawHandle: string,
  excludeUserId?: string | null,
): Promise<{
  handle: string
  available: boolean
  reason: 'ok' | 'invalid' | 'reserved' | 'taken'
  suggestion?: string
}> {
  const parsed = HandleSchema.safeParse(rawHandle)
  if (!parsed.success) {
    return { handle: rawHandle.trim().toLowerCase(), available: false, reason: 'invalid' }
  }
  const handle = parsed.data
  if (isReservedHandle(handle)) {
    return { handle, available: false, reason: 'reserved', suggestion: `${handle}_ep` }
  }
  try {
    const { rows } = await pool.query<{ user_id: string }>(
      `SELECT user_id FROM creators WHERE lower(handle) = lower($1) LIMIT 1`,
      [handle],
    )
    if (!rows[0] || (excludeUserId && rows[0].user_id === excludeUserId)) {
      return { handle, available: true, reason: 'ok' }
    }
    const suffix = Math.floor(10 + Math.random() * 89)
    const base = handle.slice(0, 20)
    return { handle, available: false, reason: 'taken', suggestion: `${base}_${suffix}` }
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42703') {
      return { handle, available: true, reason: 'ok' }
    }
    throw error
  }
}

export async function readOwnCreator(pool: Pool, user: string): Promise<OwnCreator> {
  try {
    const { rows } = await pool.query(`SELECT ${PROFILE_V2} FROM creators WHERE user_id=$1`, [user])
    return rows[0] ? (cleanCreatorRow(rows[0]) as OwnCreator) : null
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42703') {
      const { rows } = await pool.query(`SELECT ${PROFILE_LEGACY} FROM creators WHERE user_id=$1`, [
        user,
      ])
      return rows[0] ?? null
    }
    throw error
  }
}

export async function findCreatorIdByHandle(pool: Pool, rawHandle: string): Promise<string | null> {
  const parsed = HandleSchema.safeParse(rawHandle)
  if (!parsed.success) return null
  try {
    const { rows } = await pool.query<{ id: string }>(
      `SELECT id FROM creators WHERE lower(handle) = lower($1) LIMIT 1`,
      [parsed.data],
    )
    return rows[0]?.id ?? null
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42703') return null
    throw error
  }
}

/** Only a story of their own can be pinned; anything else is left out. */
export async function saveCreator(
  pool: Pool,
  user: string,
  profile: CreatorProfile,
): Promise<OwnCreator> {
  const { name, face, greeting, about, home, frame, pinned } = profile
  const nextHandle = profile.handle ?? null
  if (nextHandle && isReservedHandle(nextHandle)) {
    throw new AppError(409, 'BAD_REQUEST')
  }
  try {
    // Enforce 14-day handle change cooldown if changing an existing handle.
    if (nextHandle !== null) {
      const cur = await pool.query<{ handle: string | null; handle_changed_at: Date | null }>(
        `SELECT handle, handle_changed_at FROM creators WHERE user_id=$1 LIMIT 1`,
        [user],
      )
      const prev = cur.rows[0]
      if (
        prev?.handle &&
        prev.handle.toLowerCase() !== nextHandle.toLowerCase() &&
        prev.handle_changed_at &&
        Date.now() - prev.handle_changed_at.getTime() < HANDLE_COOLDOWN_DAYS * 24 * 60 * 60_000
      ) {
        throw new AppError(429, 'RATE_LIMITED')
      }
    }
    const { rows } = await pool.query(
      `INSERT INTO creators(user_id,name,handle,handle_changed_at,face,avatar_asset_id,banner_asset_id,greeting,about,home,frame,pinned,links,show_likes)
       VALUES($1,$2,$9,CASE WHEN $9 IS NOT NULL THEN now() ELSE NULL END,$3,$10,$11,$4,$6,$7,$8,
         (SELECT slug FROM story_listings WHERE slug=$5 AND author_id=$1),$12,$13)
       ON CONFLICT (user_id) DO UPDATE SET
         name=EXCLUDED.name,
         handle=COALESCE(EXCLUDED.handle, creators.handle),
         handle_changed_at=CASE
           WHEN EXCLUDED.handle IS NOT NULL AND lower(EXCLUDED.handle) IS DISTINCT FROM lower(creators.handle)
           THEN now() ELSE creators.handle_changed_at END,
         face=EXCLUDED.face,
         avatar_asset_id=CASE WHEN $14 THEN EXCLUDED.avatar_asset_id ELSE creators.avatar_asset_id END,
         banner_asset_id=CASE WHEN $15 THEN EXCLUDED.banner_asset_id ELSE creators.banner_asset_id END,
         greeting=EXCLUDED.greeting,about=EXCLUDED.about,home=EXCLUDED.home,frame=EXCLUDED.frame,
         pinned=EXCLUDED.pinned,
         links=CASE WHEN $16 THEN EXCLUDED.links ELSE creators.links END,
         show_likes=COALESCE($13, creators.show_likes)
       RETURNING ${PROFILE_V2}`,
      [
        user,
        name,
        face,
        greeting,
        pinned,
        about,
        home,
        frame,
        nextHandle,
        profile.avatarAssetId ?? null,
        profile.bannerAssetId ?? null,
        JSON.stringify(profile.links ?? {}),
        profile.showLikes ?? true,
        profile.avatarAssetId !== undefined,
        profile.bannerAssetId !== undefined,
        profile.links !== undefined,
      ],
    )
    return rows[0] ? (cleanCreatorRow(rows[0]) as OwnCreator) : null
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    if (code === '23505') throw new AppError(409, 'BAD_REQUEST')
    if (code === '42703') {
      const { rows } = await pool.query(
        `INSERT INTO creators(user_id,name,face,greeting,about,home,frame,pinned)
         VALUES($1,$2,$3,$4,$6,$7,$8,(SELECT slug FROM story_listings WHERE slug=$5 AND author_id=$1))
         ON CONFLICT (user_id) DO UPDATE SET name=EXCLUDED.name,face=EXCLUDED.face,
           greeting=EXCLUDED.greeting,about=EXCLUDED.about,home=EXCLUDED.home,frame=EXCLUDED.frame,
           pinned=EXCLUDED.pinned
         RETURNING ${PROFILE_LEGACY}`,
        [user, name, face, greeting, pinned, about, home, frame],
      )
      return rows[0]
    }
    throw error
  }
}

/** Plays and hearts count only for stories on the public page: the rest are nobody's business. */
export async function readCreator(
  pool: Pool,
  id: string,
  user: string | null,
): Promise<Omit<CreatorPage, 'stories' | 'gift'>> {
  try {
    const { rows } = await pool.query(
      `SELECT c.id,c.name,c.handle,c.face,c.avatar_asset_id AS "avatarAssetId",c.banner_asset_id AS "bannerAssetId",
         c.greeting,c.about,c.home,c.frame,c.pinned,c.links,COALESCE(c.show_likes,true) AS "showLikes",
         ${FOLLOWERS} AS followers,
         ${FOLLOWED} AS "isFollowing", c.user_id IS NOT DISTINCT FROM $2 AS "isMine",
         (SELECT count(*)::int FROM story_plays p JOIN story_listings l ON p.slug=l.slug::text
           WHERE l.author_id=c.user_id AND l.state='listed') AS plays,
         (SELECT count(*)::int FROM story_hearts h JOIN story_listings l ON h.slug=l.slug
           WHERE l.author_id=c.user_id AND l.state='listed') AS hearts
       FROM creators c WHERE c.id=$1`,
      [id, user],
    )
    if (!rows[0]) throw new AppError(404, 'NOT_FOUND')
    const base = cleanCreatorRow(rows[0])
    return {
      ...base,
      followers: rows[0].followers,
      isFollowing: rows[0].isFollowing,
      isMine: rows[0].isMine,
      plays: rows[0].plays,
      hearts: rows[0].hearts,
    } as Omit<CreatorPage, 'stories' | 'gift'>
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42703') {
      const { rows } = await pool.query(
        `SELECT c.id,c.name,c.face,c.greeting,c.about,c.home,c.frame,c.pinned,${FOLLOWERS} AS followers,
           ${FOLLOWED} AS "isFollowing", c.user_id IS NOT DISTINCT FROM $2 AS "isMine",
           (SELECT count(*)::int FROM story_plays p JOIN story_listings l ON p.slug=l.slug::text
             WHERE l.author_id=c.user_id AND l.state='listed') AS plays,
           (SELECT count(*)::int FROM story_hearts h JOIN story_listings l ON h.slug=l.slug
             WHERE l.author_id=c.user_id AND l.state='listed') AS hearts
         FROM creators c WHERE c.id=$1`,
        [id, user],
      )
      if (!rows[0]) throw new AppError(404, 'NOT_FOUND')
      return rows[0]
    }
    throw error
  }
}

/** Who the presents for this creator go to. */
export async function accountOf(pool: Pool, creator: string): Promise<string> {
  const { rows } = await pool.query('SELECT user_id FROM creators WHERE id=$1', [creator])
  if (!rows[0]) throw new AppError(404, 'NOT_FOUND')
  return rows[0].user_id
}

export async function setFollowing(
  pool: Pool,
  creator: string,
  user: string,
  isOn: boolean,
): Promise<void> {
  await accountOf(pool, creator)
  await pool.query(
    isOn
      ? `INSERT INTO creator_followers(creator_id,user_id)
         SELECT id,$2 FROM creators WHERE id=$1 AND user_id<>$2 ON CONFLICT DO NOTHING`
      : 'DELETE FROM creator_followers WHERE creator_id=$1 AND user_id=$2',
    [creator, user],
  )
}

/** Nobody can like their own story, or one that is not out. */
export async function setHeart(
  pool: Pool,
  slug: string,
  user: string,
  isOn: boolean,
): Promise<void> {
  await pool.query(
    isOn
      ? `INSERT INTO story_hearts(slug,user_id)
         SELECT DISTINCT slug,$2 FROM created_story_versions WHERE slug=$1 AND author_id<>$2
         ON CONFLICT DO NOTHING`
      : 'DELETE FROM story_hearts WHERE slug=$1 AND user_id=$2',
    [slug, user],
  )
}

export async function readStanding(
  pool: Pool,
  slug: string,
  user: string | null,
): Promise<Omit<StoryStanding, 'gift'>> {
  const { rows } = await pool.query(
    `SELECT v.author_id IS NOT DISTINCT FROM $2 AS "isMine",
       CASE WHEN c.id IS NOT NULL THEN json_build_object('id',c.id,'name',c.name,'face',c.face,'frame',c.frame,
         'greeting',c.greeting,'followers',${FOLLOWERS}) END AS creator,
       ${FOLLOWED} AS "isFollowing",
       (SELECT count(*)::int FROM story_hearts h WHERE h.slug=v.slug) AS hearts,
       EXISTS (SELECT 1 FROM story_hearts h WHERE h.slug=v.slug AND h.user_id=$2) AS "isHearted"
     FROM created_story_versions v LEFT JOIN creators c ON c.user_id=v.author_id
     WHERE v.slug=$1 AND NOT EXISTS
       (SELECT 1 FROM story_listings l WHERE l.slug=v.slug AND l.state='blocked')
     ORDER BY v.version DESC LIMIT 1`,
    [slug, user],
  )
  if (!rows[0]) throw new AppError(404, 'NOT_FOUND')
  return rows[0]
}

export async function rankCreators(
  pool: Pool,
  locale: string,
  { creatorsShown }: CommunityRules,
): Promise<CreatorRanking> {
  const { rows } = await pool.query(
    `SELECT c.id,c.name,c.face,c.frame,s.stories,${FOLLOWERS} AS followers FROM creators c
     JOIN (SELECT l.author_id,count(*)::int AS stories,
         sum((SELECT count(*) FROM story_hearts h WHERE h.slug=l.slug)) AS hearts
       FROM story_listings l JOIN created_story_versions v ON v.slug=l.slug AND v.version=l.version
       WHERE l.state='listed' AND v.story->>'locale'=$1
         AND COALESCE(v.story->>'adult','false')='false'
       GROUP BY 1) s ON s.author_id=c.user_id
     ORDER BY s.hearts+${FOLLOWERS} DESC,s.stories DESC,c.created_at DESC LIMIT $2`,
    [locale, creatorsShown],
  )
  return rows
}

/** Stories of the game that were played most lately. Those of players have a page of their own. */
export async function popularStories(
  pool: Pool,
  { days, atLeast, stories }: CommunityRules['popular'],
): Promise<PopularStories> {
  const { rows } = await pool.query(
    `SELECT slug AS id,count(*)::int AS plays FROM story_plays
     WHERE started_at>now()-make_interval(days=>$1) AND version IS NULL
     GROUP BY slug HAVING count(*)>=$2 ORDER BY 2 DESC,1 LIMIT $3`,
    [days, atLeast, stories],
  )
  return rows
}
