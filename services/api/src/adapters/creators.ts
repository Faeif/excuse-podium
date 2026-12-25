import type {
  CreatorPage,
  CreatorProfile,
  CreatorRanking,
  OwnCreator,
  PopularStories,
  StoryStanding,
} from '@ep/contracts'
import type { CommunityRules } from '@ep/scenarios'
import type { Pool } from 'pg'
import { AppError } from '../lib/errors.ts'

const PROFILE = 'id,name,face,greeting,about,home,frame,pinned'
const FOLLOWERS = '(SELECT count(*)::int FROM creator_followers f WHERE f.creator_id=c.id)'
const FOLLOWED =
  'EXISTS (SELECT 1 FROM creator_followers f WHERE f.creator_id=c.id AND f.user_id=$2)'

export async function readOwnCreator(pool: Pool, user: string): Promise<OwnCreator> {
  const { rows } = await pool.query(`SELECT ${PROFILE} FROM creators WHERE user_id=$1`, [user])
  return rows[0] ?? null
}

/** Only a story of their own can be pinned; anything else is left out. */
export async function saveCreator(
  pool: Pool,
  user: string,
  { name, face, greeting, about, home, frame, pinned }: CreatorProfile,
): Promise<OwnCreator> {
  const { rows } = await pool.query(
    `INSERT INTO creators(user_id,name,face,greeting,about,home,frame,pinned)
     VALUES($1,$2,$3,$4,$6,$7,$8,(SELECT slug FROM story_listings WHERE slug=$5 AND author_id=$1))
     ON CONFLICT (user_id) DO UPDATE SET name=EXCLUDED.name,face=EXCLUDED.face,
       greeting=EXCLUDED.greeting,about=EXCLUDED.about,home=EXCLUDED.home,frame=EXCLUDED.frame,
       pinned=EXCLUDED.pinned
     RETURNING ${PROFILE}`,
    [user, name, face, greeting, pinned, about, home, frame],
  )
  return rows[0]
}

/** Plays and hearts count only for stories on the public page: the rest are nobody's business. */
export async function readCreator(
  pool: Pool,
  id: string,
  user: string | null,
): Promise<Omit<CreatorPage, 'stories' | 'gift'>> {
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
