import type { CreatedStory, SoloTurnResponse, StoryPlays } from '@ep/contracts'
import type { Pool, PoolClient } from 'pg'

/** Counting may never hold up the story. */
const SAVE_TIMEOUT_MS = 500
/** Someone who has been quiet for this long has left. */
const LEFT_AFTER = '30 minutes'

interface Turn {
  play: string
  slug: string
  version: number | undefined
  isStart: boolean
  at: string
  next: SoloTurnResponse['next']
}

async function save(pool: Pool, { play, slug, version, isStart, at, next }: Turn) {
  if (isStart) {
    await pool.query('INSERT INTO story_plays(id,slug,version,node) VALUES($1,$2,$3,$4)', [
      play,
      slug,
      version ?? null,
      at,
    ])
    return
  }
  await pool.query(
    `UPDATE story_plays SET node=$3,ending=$4,turns=turns+1,updated_at=now()
     WHERE id=$1 AND slug=$2 AND ending IS NULL`,
    [play, slug, at, next.kind === 'ending' ? next.id : null],
  )
}

export async function recordTurn(pool: Pool, turn: Turn): Promise<void> {
  let timer: NodeJS.Timeout | undefined
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('counting took too long')), SAVE_TIMEOUT_MS)
  })
  await Promise.race([save(pool, turn), tooLong]).finally(() => clearTimeout(timer))
}

export async function countPlays(
  db: PoolClient,
  slug: string,
  { scenes, endings }: CreatedStory,
): Promise<StoryPlays> {
  const { rows } = await db.query<{
    node: string
    ending: string | null
    left: boolean
    n: number
  }>(
    `SELECT CASE WHEN ending IS NULL THEN node ELSE '' END AS node, ending,
      updated_at < now() - $2::interval AS left, count(*)::int AS n
     FROM story_plays WHERE slug=$1 GROUP BY 1,2,3`,
    [slug, LEFT_AFTER],
  )
  const remixers = await db.query('SELECT count(*)::int AS n FROM story_remixers WHERE slug=$1', [
    slug,
  ])
  const total = (wanted: (row: (typeof rows)[number]) => boolean) =>
    rows.filter(wanted).reduce((sum, { n }) => sum + n, 0)
  return {
    plays: total(() => true),
    finished: total(({ ending }) => ending !== null),
    remixes: remixers.rows[0].n,
    endings: endings
      .map(({ id, title }) => ({
        id,
        name: title,
        count: total(({ ending }) => ending === `e-${id}`),
      }))
      .filter(({ count }) => count > 0),
    stops: scenes
      .map(({ id, name }) => ({
        id,
        name,
        count: total(({ node, ending, left }) => left && ending === null && node === `q-${id}`),
      }))
      .filter(({ count }) => count > 0),
  }
}
