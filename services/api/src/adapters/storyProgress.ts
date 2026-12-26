import { SoloMemory, type StoryProgress, ToldBefore } from '@ep/contracts'
import type { Pool } from 'pg'
import { z } from 'zod'
import { withUserScope } from './postgres.ts'

/** How a story ended for somebody the last time, and what its characters still remember. */
export const PastEnding = z.object({
  ending: z.string(),
  title: z.string(),
  told: ToldBefore.optional(),
  memory: z.array(SoloMemory).optional(),
})
export type PastEnding = z.infer<typeof PastEnding>

export const storyProgress = (pool: Pool) => ({
  async finish(user: string, story: string, last: PastEnding): Promise<void> {
    await withUserScope(pool, user, (db) =>
      db.query(
        `INSERT INTO story_progress(user_id,story,endings,last) VALUES($1,$2,ARRAY[$3],$4)
         ON CONFLICT(user_id,story) DO UPDATE SET last=EXCLUDED.last,updated_at=now(),
           endings=CASE WHEN $3=ANY(story_progress.endings) THEN story_progress.endings
             ELSE story_progress.endings||$3 END`,
        [user, story, last.ending, last],
      ),
    )
  },
  async last(user: string, story: string): Promise<PastEnding | null> {
    const { rows } = await withUserScope(pool, user, (db) =>
      db.query('SELECT last FROM story_progress WHERE user_id=$1 AND story=$2', [user, story]),
    )
    return rows[0] ? PastEnding.parse(rows[0].last) : null
  },
  async all(user: string): Promise<StoryProgress> {
    const { rows } = await withUserScope(pool, user, (db) =>
      db.query<StoryProgress['stories'][number]>(
        'SELECT story,endings FROM story_progress WHERE user_id=$1',
        [user],
      ),
    )
    return { stories: rows }
  },
})
export type StoryProgressStore = ReturnType<typeof storyProgress>
