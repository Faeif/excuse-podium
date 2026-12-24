import {
  CreatedStory,
  type ListedPage,
  type ListedStory,
  partyStory,
  type ReviewDecision,
  type ReviewItem,
  type StoryListing,
  type StoryReport,
} from '@ep/contracts'
import type { Pool, PoolClient } from 'pg'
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

interface Wanted {
  locale: string
  after: { at: string; slug: string } | null
  withAdult: boolean
}

export async function listedStories(pool: Pool, wanted: Wanted): Promise<ListedPage> {
  const { locale, after, withAdult } = wanted
  const { rows } = await pool.query(
    `SELECT l.slug,v.story,
       to_char(l.decided_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at,
       (SELECT count(*)::int FROM story_plays p WHERE p.slug=l.slug::text) AS plays
     FROM story_listings l JOIN created_story_versions v ON v.slug=l.slug AND v.version=l.version
     WHERE l.state='listed' AND v.story->>'locale'=$1
       AND ($2 OR COALESCE(v.story->>'adult','false')='false')
       AND ($3::timestamptz IS NULL OR (l.decided_at,l.slug)<($3::timestamptz,$4::uuid))
     ORDER BY l.decided_at DESC,l.slug DESC LIMIT ${PAGE_SIZE + 1}`,
    [locale, withAdult, after?.at ?? null, after?.slug ?? null],
  )
  const page = rows.slice(0, PAGE_SIZE)
  const last = rows.length > PAGE_SIZE ? page.at(-1) : undefined
  return {
    stories: page.map(({ slug, story, plays }) => toCard(slug, CreatedStory.parse(story), plays)),
    next: last ? `${last.at}_${last.slug}` : null,
  }
}

function toCard(slug: string, story: CreatedStory, plays: number): ListedStory {
  const { locale, title, tagline, scenes, cast, adult } = story
  return {
    slug,
    locale,
    title,
    tagline,
    backdrop: scenes[0]?.backdrop as string,
    portrait: cast[0]?.portrait as string,
    adult: adult ?? false,
    party: partyStory(slug, story) !== null,
    plays,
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
