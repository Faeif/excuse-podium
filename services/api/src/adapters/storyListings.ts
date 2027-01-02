import {
  CreatedStory,
  compileCreatedStory,
  coverOf,
  type ListedPage,
  type ListedStory,
  partyStory,
  playMinutes,
  type ReviewDecision,
  type ReviewItem,
  type StoryListing,
  type StoryReport,
} from '@ep/contracts'
import type { CommunityRules } from '@ep/scenarios'
import type { Pool, PoolClient } from 'pg'
import { genresApart } from '../domain/genresApart.ts'
import { AppError } from '../lib/errors.ts'

const PAGE_SIZE = 24
const QUEUE_SIZE = 50
/** This many different people take a story off the page until somebody has looked at it. */
const REPORTS_TO_HIDE = 3

const NEWEST = `SELECT story_id,author_id,slug,version FROM created_story_versions
  WHERE slug=$1 ORDER BY version DESC LIMIT 1`
/** Reports nobody has dealt with yet. */
const OPEN_REPORTS = `FROM story_reports r WHERE r.slug=l.slug
  AND r.created_at > COALESCE(l.decided_at,'-infinity')`

const listingOf = async (db: PoolClient, slug: string): Promise<StoryListing> => {
  const { rows } = await db.query('SELECT state,reason FROM story_listings WHERE slug=$1', [slug])
  return rows[0] ?? { state: 'link', reason: null }
}

/** The link name of a story its creator has published. */
async function publishedSlug(db: PoolClient, user: string, id: string): Promise<string> {
  const { rows } = await db.query(
    'SELECT slug FROM created_stories WHERE id=$1 AND author_id=$2 AND version IS NOT NULL',
    [id, user],
  )
  if (!rows[0]) throw new AppError(404, 'NOT_FOUND')
  return rows[0].slug
}

export const readListing = async (db: PoolClient, user: string, id: string) =>
  listingOf(db, await publishedSlug(db, user, id))

/** A version that was turned down has to change before it can be asked for again. */
export async function askForListing(db: PoolClient, user: string, id: string) {
  const slug = await publishedSlug(db, user, id)
  await db.query(
    `INSERT INTO story_listings(slug,story_id,author_id,version,state)
     SELECT slug,story_id,author_id,version,'waiting' FROM (${NEWEST}) newest
     ON CONFLICT (slug) DO UPDATE
       SET state='waiting',reason=NULL,version=EXCLUDED.version,asked_at=now()
       WHERE story_listings.state='link'`,
    [slug],
  )
  return listingOf(db, slug)
}

export async function leaveListing(db: PoolClient, user: string, id: string) {
  const slug = await publishedSlug(db, user, id)
  await db.query(
    "UPDATE story_listings SET state='link' WHERE slug=$1 AND state IN ('waiting','listed')",
    [slug],
  )
  return listingOf(db, slug)
}

/** Nobody has looked at a new version, so it waits its turn again. */
export async function relist(db: PoolClient, slug: string, version: number): Promise<void> {
  const { rows } = await db.query(
    `UPDATE story_listings SET version=$2,asked_at=now(),
       state=CASE state WHEN 'listed' THEN 'waiting' WHEN 'refused' THEN 'link' ELSE state END
     WHERE slug=$1 RETURNING state`,
    [slug, version],
  )
  if (rows[0]?.state === 'blocked') throw new AppError(422, 'CONTENT_REFUSED')
}

export interface Wanted {
  locale: string
  /** Where the page before stopped. Everybody's order stays as it was at `asOf` while they scroll. */
  after: { asOf: string; score: number; slug: string } | null
  withAdult: boolean
  sort: 'hot' | 'new'
  genre?: string | undefined
  creator?: string | undefined
  /** Only creators this person follows. */
  follower?: string | undefined
}

/**
 * A story starts high because it is new and sinks with time, unless people finish and like it.
 * shortcut: works out every listed story on each request, keep the scores when there are thousands.
 */
const RANKED = `SELECT l.slug,l.version,l.author_id,p.plays,p.turns,h.hearts,t.as_of,
    (CASE WHEN $6='new' THEN extract(epoch FROM l.decided_at)
     ELSE (1+p.plays*$7::float8+p.finished*$8::float8+h.hearts*$9::float8)
       / power(extract(epoch FROM t.as_of-l.decided_at)::float8/3600+2,$10::float8) END)::float8 AS score
  FROM story_listings l
  CROSS JOIN (SELECT COALESCE($3::timestamptz,now()) AS as_of) t
  CROSS JOIN LATERAL (SELECT count(*)::int AS plays,
      COALESCE(SUM(GREATEST(turns,1)),0)::int AS turns,
      count(ending) FILTER (WHERE updated_at<=t.as_of)::int AS finished
    FROM story_plays WHERE slug=l.slug::text AND started_at<=t.as_of) p
  CROSS JOIN LATERAL (SELECT count(*)::int AS hearts
    FROM story_hearts WHERE slug=l.slug AND created_at<=t.as_of) h
  WHERE l.state='listed' AND l.decided_at<=t.as_of`

const PAGE = `SELECT r.slug,r.version,r.plays,r.turns,r.hearts,r.score::text AS score,v.story,
    to_char(r.as_of AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS as_of,
    CASE WHEN c.id IS NOT NULL
      THEN json_build_object('id',c.id,'name',c.name,'face',c.face,'frame',c.frame) END AS creator
  FROM (${RANKED}) r
  JOIN created_story_versions v ON v.slug=r.slug AND v.version=r.version
  LEFT JOIN creators c ON c.user_id=r.author_id
  WHERE v.story->>'locale'=$1
    AND ($2 OR COALESCE(v.story->>'adult','false')='false')
    AND ($4::float8 IS NULL OR (r.score,r.slug)<($4::float8,$5::uuid))
    AND ($11::text IS NULL OR v.story->>'genre'=$11)
    AND ($12::uuid IS NULL OR c.id=$12)
    AND ($13::text IS NULL OR EXISTS
      (SELECT 1 FROM creator_followers f WHERE f.creator_id=c.id AND f.user_id=$13))
  ORDER BY r.score DESC,r.slug DESC LIMIT ${PAGE_SIZE + 1}`

export async function listedStories(
  pool: Pool,
  { locale, after, withAdult, sort, genre, creator, follower }: Wanted,
  { play, finish, heart, gravity }: CommunityRules['ranking'],
): Promise<ListedPage> {
  const place = [after?.asOf, after?.score, after?.slug]
  const worth = [play, finish, heart, gravity]
  const { rows } = await pool.query(PAGE, [
    ...[locale, withAdult, ...place, sort, ...worth],
    ...[genre, creator, follower],
  ])
  const page = rows.slice(0, PAGE_SIZE)
  const last = rows.length > PAGE_SIZE ? page.at(-1) : undefined
  const stories = page.map(toCard)
  return {
    stories: sort === 'hot' ? genresApart(stories) : stories,
    next: last ? `${last.as_of}_${last.score}_${last.slug}` : null,
  }
}

/**
 * All published (non-blocked) stories belonging to a specific creator for their `/@handle` profile.
 * Unlike `listedStories`, this does NOT hide freshly published works behind manual global-feed
 * approval (`story_listings.state='listed'`) or drop stories written in another locale.
 */
export async function creatorPublishedStories(
  pool: Pool,
  { creator, withAdult }: { creator: string; withAdult: boolean },
): Promise<ListedStory[]> {
  const { rows } = await pool.query<ListedRow>(
    `SELECT latest.slug, latest.version, latest.story,
       COALESCE(p.plays, 0)::int AS plays,
       COALESCE(p.turns, 0)::int AS turns,
       COALESCE(h.hearts, 0)::int AS hearts,
       json_build_object('id', c.id, 'name', c.name, 'face', c.face, 'frame', c.frame) AS creator
     FROM creators c
     JOIN LATERAL (
       SELECT DISTINCT ON (v.slug) v.slug, v.version, v.story, v.published_at
       FROM created_story_versions v
       WHERE v.author_id = c.user_id
       ORDER BY v.slug, v.version DESC
     ) latest ON true
     LEFT JOIN story_listings l ON l.slug = latest.slug
     LEFT JOIN LATERAL (
       SELECT
         COUNT(*)::int AS plays,
         COALESCE(SUM(GREATEST(turns, 1)), 0)::int AS turns
       FROM story_plays
       WHERE slug = latest.slug::text
     ) p ON true
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS hearts
       FROM story_hearts
       WHERE slug = latest.slug
     ) h ON true
     WHERE c.id = $1
       AND COALESCE(l.state, 'link') <> 'blocked'
       AND ($2 OR COALESCE(latest.story->>'adult', 'false') = 'false')
     ORDER BY latest.published_at DESC
     LIMIT 48`,
    [creator, withAdult],
  )
  const out: ListedStory[] = []
  for (const row of rows) {
    try {
      out.push(toCard(row))
    } catch {
      // Skip legacy/malformed draft versions without crashing the profile page
    }
  }
  return out
}

type ListedRow = Pick<ListedStory, 'slug' | 'plays' | 'turns' | 'hearts' | 'creator'> & {
  version: number
  story: unknown
}
type StaticCard = Omit<ListedStory, 'plays' | 'turns' | 'hearts' | 'creator'>

/** Published (slug, version) rows are immutable, so compiled card metadata is cached O(1). */
const CARD_CACHE_LIMIT = 512
const cardCache = new Map<string, StaticCard>()

function staticCardOf(slug: string, version: number, kept: unknown): StaticCard {
  const key = `${slug}:${version}`
  const hit = cardCache.get(key)
  if (hit) {
    cardCache.delete(key)
    cardCache.set(key, hit)
    return hit
  }
  const story = CreatedStory.parse(kept)
  const { locale, title, tagline, mood, adult, genre } = story
  const card: StaticCard = {
    slug,
    locale,
    title,
    tagline,
    mood: mood ?? null,
    minutes: playMinutes(compileCreatedStory(story)),
    ...coverOf(story),
    adult: adult ?? false,
    party: partyStory(slug, story) !== null,
    genre: genre ?? null,
  }
  if (cardCache.size >= CARD_CACHE_LIMIT) {
    const oldest = cardCache.keys().next().value
    if (oldest) cardCache.delete(oldest)
  }
  cardCache.set(key, card)
  return card
}

function toCard({
  slug,
  version,
  plays,
  turns,
  hearts,
  creator,
  story: kept,
}: ListedRow): ListedStory {
  return {
    ...staticCardOf(slug, version, kept),
    creator,
    plays,
    turns: Number(turns ?? 0),
    hearts,
  }
}

/** Each person counts once per story, however often they press. */
export async function reportStory(
  db: PoolClient,
  slug: string,
  reporter: string,
  { kind, note }: StoryReport,
): Promise<void> {
  const { rowCount } = await db.query(
    `INSERT INTO story_listings(slug,story_id,author_id,version,state)
     SELECT slug,story_id,author_id,version,'link' FROM (${NEWEST}) newest
     ON CONFLICT (slug) DO UPDATE SET slug=EXCLUDED.slug`,
    [slug],
  )
  if (!rowCount) throw new AppError(404, 'NOT_FOUND')
  await db.query(
    'INSERT INTO story_reports(slug,reporter,kind,note) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
    [slug, reporter, kind, note ?? null],
  )
  await db.query(
    `UPDATE story_listings l SET state='waiting',asked_at=now()
     WHERE slug=$1 AND state='listed' AND (SELECT count(*) ${OPEN_REPORTS})>=${REPORTS_TO_HIDE}`,
    [slug],
  )
}

/** Stories somebody reported come first. */
export async function reviewQueue(pool: Pool): Promise<ReviewItem[]> {
  const { rows } = await pool.query(
    `SELECT * FROM (
       SELECT l.slug,v.version,l.state,v.story,l.asked_at,
         COALESCE((SELECT json_agg(json_build_object('kind',r.kind,'note',r.note)) ${OPEN_REPORTS}),'[]')
           AS reports
       FROM story_listings l JOIN LATERAL (
         SELECT version,story FROM created_story_versions WHERE slug=l.slug ORDER BY version DESC LIMIT 1
       ) v ON true
       WHERE l.state<>'blocked'
     ) q WHERE state='waiting' OR json_array_length(reports)>0
     ORDER BY json_array_length(reports) DESC,asked_at LIMIT ${QUEUE_SIZE}`,
  )
  return rows.map(({ asked_at: _, story, ...item }) => ({
    ...item,
    story: CreatedStory.parse(story),
  }))
}

const STATE_AFTER = { list: 'listed', refuse: 'refused', block: 'blocked' } as const

/** Fails when the story changed since the reviewer read it, or its creator took it back. */
export async function decide(
  db: PoolClient,
  reviewer: string,
  slug: string,
  { version, decision, reason }: ReviewDecision,
): Promise<void> {
  const newest = await db.query(NEWEST, [slug])
  if (newest.rows[0]?.version !== version) throw new AppError(409, 'BAD_REQUEST')
  const { rowCount } = await db.query(
    `UPDATE story_listings SET state=COALESCE($2,state),reason=$3,version=$4,
       decided_at=now(),decided_by=$5
     WHERE slug=$1 AND ($2 IS DISTINCT FROM 'listed' OR state='waiting')`,
    [slug, decision === 'keep' ? null : STATE_AFTER[decision], reason ?? null, version, reviewer],
  )
  if (!rowCount) throw new AppError(409, 'BAD_REQUEST')
}
