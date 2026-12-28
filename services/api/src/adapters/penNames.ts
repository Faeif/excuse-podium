import type { CreatorPage, CreatorRanking, Locale, PenName, StoryStanding } from '@ep/contracts'
import type { Pool } from 'pg'
import { AppError } from '../lib/errors.ts'

const FRAME = 'marquee' as const
const inLocale = (pen: PenName, locale: Locale) => {
  const { id, face } = pen
  return locale === 'th'
    ? { id, face, frame: FRAME, name: pen.nameTh, greeting: pen.greetingTh }
    : { id, face, frame: FRAME, name: pen.nameEn, greeting: pen.greetingEn }
}

/** The totals are what players really did, like those of anybody else. */
export async function readPenName(
  pool: Pool,
  pen: PenName,
  locale: Locale,
  user: string | null,
): Promise<Omit<CreatorPage, 'stories' | 'gift'>> {
  const { rows } = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM pen_name_followers WHERE pen_name=$1) AS followers,
       EXISTS (SELECT 1 FROM pen_name_followers WHERE pen_name=$1 AND user_id=$2) AS "isFollowing",
       (SELECT count(*)::int FROM story_plays WHERE slug=ANY($3::text[])) AS plays,
       (SELECT count(*)::int FROM catalog_hearts WHERE story=ANY($3::text[])) AS hearts`,
    [pen.id, user, pen.stories],
  )
  return {
    ...inLocale(pen, locale),
    about: locale === 'th' ? pen.aboutTh : pen.aboutEn,
    home: pen.home,
    pinned: null,
    isMine: false,
    ...rows[0],
  }
}

export async function readCatalogStanding(
  pool: Pool,
  pen: PenName,
  story: string,
  locale: Locale,
  user: string | null,
): Promise<StoryStanding> {
  const { rows } = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM pen_name_followers WHERE pen_name=$1) AS followers,
       EXISTS (SELECT 1 FROM pen_name_followers WHERE pen_name=$1 AND user_id=$2) AS "isFollowing",
       (SELECT count(*)::int FROM catalog_hearts WHERE story=$3) AS hearts,
       EXISTS (SELECT 1 FROM catalog_hearts WHERE story=$3 AND user_id=$2) AS "isHearted"`,
    [pen.id, user, story],
  )
  const { followers, ...standing } = rows[0]
  return {
    ...standing,
    creator: { ...inLocale(pen, locale), followers },
    isMine: false,
    gift: null,
  }
}

const FOLLOW = ['pen_name_followers', 'pen_name'] as const
const HEART = ['catalog_hearts', 'story'] as const

const setMark =
  ([table, column]: typeof FOLLOW | typeof HEART) =>
  async (pool: Pool, what: string, user: string, isOn: boolean): Promise<void> => {
    await pool.query(
      isOn
        ? `INSERT INTO ${table}(${column},user_id) VALUES($1,$2) ON CONFLICT DO NOTHING`
        : `DELETE FROM ${table} WHERE ${column}=$1 AND user_id=$2`,
      [what, user],
    )
  }
export const setPenNameFollowing = setMark(FOLLOW)
export const setCatalogHeart = setMark(HEART)

export async function followedPenNames(pool: Pool, user: string): Promise<string[]> {
  const { rows } = await pool.query(
    'SELECT pen_name FROM pen_name_followers WHERE user_id=$1 ORDER BY created_at DESC',
    [user],
  )
  return rows.map(({ pen_name }) => pen_name)
}

export async function rankPenNames(
  pool: Pool,
  penNames: readonly PenName[],
  locale: Locale,
): Promise<CreatorRanking> {
  const { rows } = await pool.query(
    'SELECT pen_name AS id,count(*)::int AS followers FROM pen_name_followers GROUP BY 1',
  )
  const followers = new Map<string, number>(rows.map((row) => [row.id, row.followers]))
  return penNames
    .map((pen) => {
      const { greeting: _, ...known } = inLocale(pen, locale)
      return { ...known, stories: pen.stories.length, followers: followers.get(pen.id) ?? 0 }
    })
    .toSorted((a, b) => b.followers - a.followers || b.stories - a.stories)
}

export function penNameOf(penNames: readonly PenName[], story: string | undefined): PenName {
  const pen = penNames.find(({ stories }) => story !== undefined && stories.includes(story))
  if (!pen) throw new AppError(404, 'NOT_FOUND')
  return pen
}
