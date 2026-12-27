import { EndingKeepsake, SoloMemory, type StoryProgress, ToldBefore } from '@ep/contracts'
import type { Pool } from 'pg'
import { z } from 'zod'
import { withUserScope } from './postgres.ts'

/** How a story ended for somebody the last time, and what its characters still remember. */
export const PastEnding = z.object({
  ending: z.string(),
  title: z.string(),
  told: ToldBefore.optional(),
  memory: z.array(SoloMemory).optional(),
  keepsake: EndingKeepsake.optional(),
  tone: z.enum(['good', 'bad', 'funny', 'secret']).optional(),
  storyTitle: z.string().optional(),
})
export type PastEnding = z.infer<typeof PastEnding>

export const StoredKeepsake = z.object({
  asset: z.string(),
  name: z.string(),
  endingTitle: z.string(),
  tone: z.enum(['good', 'bad', 'funny', 'secret']),
  storyTitle: z.string().optional(),
  unlockedAt: z.string(),
})
export type StoredKeepsake = z.infer<typeof StoredKeepsake>

export type ProgressRow = {
  story: string
  endings: string[]
  last: PastEnding
  keepsakes: Record<string, StoredKeepsake>
  updatedAt: string
}

export const storyProgress = (pool: Pool) => ({
  async finish(user: string, story: string, last: PastEnding): Promise<void> {
    const keepsakeEntry = last.keepsake
      ? {
          [last.ending]: {
            asset: last.keepsake.asset,
            name: last.keepsake.name,
            endingTitle: last.title,
            tone: last.tone ?? 'good',
            ...(last.storyTitle && { storyTitle: last.storyTitle }),
            unlockedAt: new Date().toISOString(),
          },
        }
      : {}
    await withUserScope(pool, user, (db) =>
      db.query(
        `INSERT INTO story_progress(user_id,story,endings,last,keepsakes) VALUES($1,$2,ARRAY[$3],$4,$5::jsonb)
         ON CONFLICT(user_id,story) DO UPDATE SET last=EXCLUDED.last,updated_at=now(),
           endings=CASE WHEN $3=ANY(story_progress.endings) THEN story_progress.endings
             ELSE story_progress.endings||$3 END,
           keepsakes=COALESCE(story_progress.keepsakes,'{}'::jsonb)||EXCLUDED.keepsakes`,
        [user, story, last.ending, last, JSON.stringify(keepsakeEntry)],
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
  async detailed(user: string, limit = 100): Promise<ProgressRow[]> {
    const { rows } = await withUserScope(pool, user, (db) =>
      db.query<{
        story: string
        endings: string[]
        last: unknown
        keepsakes: unknown
        updated_at: Date
      }>(
        'SELECT story,endings,last,keepsakes,updated_at FROM story_progress WHERE user_id=$1 ORDER BY updated_at DESC LIMIT $2',
        [user, limit],
      ),
    )
    return rows.map((row) => {
      const rawKeepsakes =
        row.keepsakes && typeof row.keepsakes === 'object'
          ? (row.keepsakes as Record<string, unknown>)
          : {}
      const keepsakes: Record<string, StoredKeepsake> = {}
      for (const [key, value] of Object.entries(rawKeepsakes)) {
        const parsed = StoredKeepsake.safeParse(value)
        if (parsed.success) keepsakes[key] = parsed.data
      }
      return {
        story: row.story,
        endings: row.endings,
        last: PastEnding.parse(row.last),
        keepsakes,
        updatedAt: row.updated_at.toISOString(),
      }
    })
  },
})
export type StoryProgressStore = ReturnType<typeof storyProgress>
