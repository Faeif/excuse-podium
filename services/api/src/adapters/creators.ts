import { randomInt } from 'node:crypto'
import {
  type CreatorHomeLayout,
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
import { withUserScope } from './postgres.ts'

const PROFILE_LEGACY = 'id,name,face,greeting,about,home,frame,pinned'
const PROFILE_V2 = `id,name,handle,face,avatar_asset_id AS "avatarAssetId",banner_asset_id AS "bannerAssetId",greeting,about,home,frame,pinned,links,COALESCE(show_likes,true) AS "showLikes"`
const PROFILE_V3 = `${PROFILE_V2},COALESCE(handle_is_auto,false) AS "handleIsAuto",COALESCE(home_layout,'{"showLetters":true,"showPosts":true,"showPopular":true,"showPinned":true}'::jsonb) AS "homeLayout"`
const FOLLOWERS = '(SELECT count(*)::int FROM creator_followers f WHERE f.creator_id=c.id)'
const FOLLOWING = '(SELECT count(*)::int FROM creator_followers f WHERE f.user_id=c.user_id)'
const FOLLOWED =
  'EXISTS (SELECT 1 FROM creator_followers f WHERE f.creator_id=c.id AND f.user_id=$2)'
const HANDLE_COOLDOWN_DAYS = 14
const HANDLE_ADJECTIVES = [
  'neon',
  'star',
  'turbo',
  'pixel',
  'lucky',
  'cosmic',
  'sunny',
  'swift',
  'velvet',
  'crispy',
] as const
const HANDLE_NOUNS = [
  'cat',
  'fox',
  'owl',
  'panda',
  'shiba',
  'tiger',
  'otter',
  'koala',
  'mochi',
  'spark',
] as const

const DEFAULT_HOME_LAYOUT: CreatorHomeLayout = {
  showLetters: true,
  showPosts: true,
  showPopular: true,
  showPinned: true,
}

function generateFriendlyAutoHandle(): string {
  const adj = HANDLE_ADJECTIVES[randomInt(HANDLE_ADJECTIVES.length)] ?? 'star'
  const noun = HANDLE_NOUNS[randomInt(HANDLE_NOUNS.length)] ?? 'fox'
  const digits = randomInt(100, 9999)
  return `${adj}_${noun}_${digits}`
}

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
  if (typeof row.handleIsAuto === 'boolean') out.handleIsAuto = row.handleIsAuto
  if (row.homeLayout && typeof row.homeLayout === 'object') {
    out.homeLayout = { ...DEFAULT_HOME_LAYOUT, ...(row.homeLayout as Record<string, unknown>) }
  }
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
    if (rows[0] && (!excludeUserId || rows[0].user_id !== excludeUserId)) {
      const suffix = randomInt(10, 99)
      const base = handle.slice(0, 20)
      return { handle, available: false, reason: 'taken', suggestion: `${base}_${suffix}` }
    }
    // Check 30-day anti-impersonation handle holds
    try {
      const hold = await pool.query<{ user_id: string }>(
        `SELECT user_id FROM creator_handle_holds
         WHERE lower(handle) = lower($1) AND expires_at > now() LIMIT 1`,
        [handle],
      )
      if (hold.rows[0] && (!excludeUserId || hold.rows[0].user_id !== excludeUserId)) {
        const suffix = randomInt(10, 99)
        const base = handle.slice(0, 20)
        return { handle, available: false, reason: 'taken', suggestion: `${base}_${suffix}` }
      }
    } catch (holdErr) {
      if ((holdErr as { code?: string } | null)?.code !== '42P01') throw holdErr
    }
    return { handle, available: true, reason: 'ok' }
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42703') {
      return { handle, available: true, reason: 'ok' }
    }
    throw error
  }
}

export async function readOwnCreator(pool: Pool, user: string): Promise<OwnCreator> {
  try {
    const { rows } = await pool.query(`SELECT ${PROFILE_V3} FROM creators WHERE user_id=$1`, [user])
    return rows[0] ? (cleanCreatorRow(rows[0]) as OwnCreator) : null
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    if (code === '42703') {
      try {
        const { rows } = await pool.query(`SELECT ${PROFILE_V2} FROM creators WHERE user_id=$1`, [
          user,
        ])
        return rows[0] ? (cleanCreatorRow(rows[0]) as OwnCreator) : null
      } catch (e2) {
        if ((e2 as { code?: string } | null)?.code === '42703') {
          const { rows } = await pool.query(
            `SELECT ${PROFILE_LEGACY} FROM creators WHERE user_id=$1`,
            [user],
          )
          return rows[0] ?? null
        }
        throw e2
      }
    }
    throw error
  }
}

/**
 * Privacy-safe zero-friction auto-provisioning: creates a creator profile using the user's
 * display name (NEVER their email prefix!) and a random friendly @handle (`handle_is_auto = true`)
 * so `/me` lands directly on their canonical `/@handle` page with 1 free first-time claim.
 */
export async function ensureOwnCreator(pool: Pool, user: string): Promise<OwnCreator> {
  const existing = await readOwnCreator(pool, user)
  if (existing) {
    if (existing.handle) return existing
    // Backfill privacy-safe auto handle on legacy creator row without a handle
    for (let i = 0; i < 6; i++) {
      const autoHandle = generateFriendlyAutoHandle()
      try {
        const { rows } = await pool.query(
          `UPDATE creators SET handle=$2::text, handle_is_auto=true WHERE user_id=$1 AND handle IS NULL RETURNING ${PROFILE_V3}`,
          [user, autoHandle],
        )
        if (rows[0]) return cleanCreatorRow(rows[0]) as OwnCreator
        break
      } catch (err) {
        const code = (err as { code?: string } | null)?.code
        if (code === '23505') continue
        if (code === '42703') return existing
        throw err
      }
    }
    return (await readOwnCreator(pool, user)) ?? existing
  }

  let displayName = 'Player'
  try {
    const u = await pool.query<{ name: string | null }>(`SELECT name FROM "user" WHERE id=$1`, [
      user,
    ])
    const candidate = (u.rows[0]?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24)
    if (candidate.length >= 2) displayName = candidate
  } catch {
    // fallback to Player when Better Auth user table isn't initialized in isolated unit tests
  }

  for (let i = 0; i < 6; i++) {
    const autoHandle = generateFriendlyAutoHandle()
    try {
      const { rows } = await pool.query(
        `INSERT INTO creators(user_id,name,handle,handle_is_auto,face,greeting,about,frame)
         VALUES($1,$2,$3::text,true,'avatar.f1-creator','ยินดีต้อนรับสู่เวทีของฉัน!','','marquee')
         ON CONFLICT (user_id) DO NOTHING
         RETURNING ${PROFILE_V3}`,
        [user, displayName, autoHandle],
      )
      if (rows[0]) return cleanCreatorRow(rows[0]) as OwnCreator
      return readOwnCreator(pool, user)
    } catch (err) {
      const code = (err as { code?: string } | null)?.code
      if (code === '23505') continue
      if (code === '42703') return null
      throw err
    }
  }
  return readOwnCreator(pool, user)
}

export async function findCreatorIdByHandle(pool: Pool, rawHandle: string): Promise<string | null> {
  const parsed = HandleSchema.safeParse(rawHandle)
  if (!parsed.success) return null
  try {
    const { rows } = await pool.query<{ id: string }>(
      `SELECT id FROM creators WHERE lower(handle) = lower($1) LIMIT 1`,
      [parsed.data],
    )
    if (rows[0]?.id) return rows[0].id
    // Check 30-day old-handle redirect table so links to previous @handles keep working!
    try {
      const held = await pool.query<{ creator_id: string }>(
        `SELECT creator_id FROM creator_handle_holds
         WHERE lower(handle) = lower($1) AND expires_at > now() LIMIT 1`,
        [parsed.data],
      )
      return held.rows[0]?.creator_id ?? null
    } catch (holdErr) {
      if ((holdErr as { code?: string } | null)?.code === '42P01') return null
      throw holdErr
    }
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
    let prevHandle: string | null = null
    let prevCreatorId: string | null = null
    let prevIsAuto = false
    if (nextHandle !== null) {
      const cur = await pool
        .query<{
          id: string
          handle: string | null
          handle_changed_at: Date | null
          handle_is_auto: boolean | null
        }>(
          `SELECT id, handle, handle_changed_at, COALESCE(handle_is_auto, false) AS handle_is_auto
           FROM creators WHERE user_id=$1 LIMIT 1`,
          [user],
        )
        .catch(async (err) => {
          if ((err as { code?: string } | null)?.code === '42703') {
            return pool.query<{
              id: string
              handle: string | null
              handle_changed_at: Date | null
              handle_is_auto: boolean | null
            }>(
              `SELECT id, handle, handle_changed_at, false AS handle_is_auto FROM creators WHERE user_id=$1 LIMIT 1`,
              [user],
            )
          }
          throw err
        })
      const prev = cur.rows[0]
      prevHandle = prev?.handle ?? null
      prevCreatorId = prev?.id ?? null
      prevIsAuto = Boolean(prev?.handle_is_auto)
      // Enforce 14-day cooldown ONLY after the user has already claimed a non-auto handle!
      if (
        prevHandle &&
        !prevIsAuto &&
        prevHandle.toLowerCase() !== nextHandle.toLowerCase() &&
        prev?.handle_changed_at &&
        Date.now() - prev.handle_changed_at.getTime() < HANDLE_COOLDOWN_DAYS * 24 * 60 * 60_000
      ) {
        throw new AppError(429, 'RATE_LIMITED')
      }
      // Reject claiming a handle currently held by another creator's 30-day hold
      try {
        const held = await pool.query<{ user_id: string }>(
          `SELECT user_id FROM creator_handle_holds
           WHERE lower(handle) = lower($1) AND expires_at > now() LIMIT 1`,
          [nextHandle],
        )
        if (held.rows[0] && held.rows[0].user_id !== user) {
          throw new AppError(409, 'BAD_REQUEST')
        }
      } catch (holdErr) {
        if ((holdErr as { code?: string } | null)?.code !== '42P01') throw holdErr
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO creators(
         user_id,name,handle,handle_changed_at,handle_is_auto,
         face,avatar_asset_id,banner_asset_id,greeting,about,home,frame,pinned,links,show_likes,home_layout
       )
       VALUES(
         $1::text,$2::text,$9::text,
         CASE WHEN $9::text IS NOT NULL THEN now() ELSE NULL END,
         false,
         $3::text,$10::text,$11::text,$4::text,$6::text,$7::text,$8::text,
         (SELECT slug FROM story_listings WHERE slug=$5::uuid AND author_id=$1::text),
         $12::jsonb,$13::boolean,$17::jsonb
       )
       ON CONFLICT (user_id) DO UPDATE SET
         name=EXCLUDED.name,
         handle=COALESCE(EXCLUDED.handle, creators.handle),
         handle_is_auto=CASE
           WHEN EXCLUDED.handle IS NOT NULL THEN false
           ELSE creators.handle_is_auto END,
         handle_changed_at=CASE
           WHEN EXCLUDED.handle IS NOT NULL AND lower(EXCLUDED.handle) IS DISTINCT FROM lower(creators.handle)
           THEN now() ELSE creators.handle_changed_at END,
         face=EXCLUDED.face,
         avatar_asset_id=CASE WHEN $14::boolean THEN EXCLUDED.avatar_asset_id ELSE creators.avatar_asset_id END,
         banner_asset_id=CASE WHEN $15::boolean THEN EXCLUDED.banner_asset_id ELSE creators.banner_asset_id END,
         greeting=EXCLUDED.greeting,about=EXCLUDED.about,home=EXCLUDED.home,frame=EXCLUDED.frame,
         pinned=EXCLUDED.pinned,
         links=CASE WHEN $16::boolean THEN EXCLUDED.links ELSE creators.links END,
         show_likes=COALESCE($13::boolean, creators.show_likes),
         home_layout=CASE WHEN $18::boolean THEN EXCLUDED.home_layout ELSE creators.home_layout END
       RETURNING ${PROFILE_V3}`,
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
        JSON.stringify(profile.homeLayout ?? DEFAULT_HOME_LAYOUT),
        profile.homeLayout !== undefined,
      ],
    )
    const saved = rows[0] ? (cleanCreatorRow(rows[0]) as OwnCreator) : null
    // Put previous claimed handle on 30-day anti-impersonation hold + redirect
    if (
      saved &&
      prevHandle &&
      !prevIsAuto &&
      nextHandle &&
      prevHandle.toLowerCase() !== nextHandle.toLowerCase()
    ) {
      await withUserScope(pool, user, (db) =>
        db.query(
          `INSERT INTO creator_handle_holds(handle, creator_id, user_id, expires_at)
           VALUES($1::text, $2::uuid, $3::text, now() + interval '30 days')
           ON CONFLICT (handle) DO UPDATE SET creator_id=EXCLUDED.creator_id, user_id=EXCLUDED.user_id, expires_at=EXCLUDED.expires_at`,
          [prevHandle.toLowerCase(), prevCreatorId ?? saved.id, user],
        ),
      ).catch(() => {})
    }
    return saved
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    if (code === '23505') throw new AppError(409, 'BAD_REQUEST')
    if (code === '42703') {
      const { rows } = await pool.query(
        `INSERT INTO creators(user_id,name,face,greeting,about,home,frame,pinned)
         VALUES($1,$2,$3,$4,$6,$7,$8,(SELECT slug FROM story_listings WHERE slug=$5::uuid AND author_id=$1))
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
         COALESCE(c.handle_is_auto,false) AS "handleIsAuto",
         COALESCE(c.home_layout,'{"showLetters":true,"showPosts":true,"showPopular":true,"showPinned":true}'::jsonb) AS "homeLayout",
         ${FOLLOWERS} AS followers,
         ${FOLLOWING} AS following,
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
      following: rows[0].following,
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
