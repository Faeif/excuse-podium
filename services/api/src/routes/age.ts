import { type Age, Birthday } from '@ep/contracts'
import type { Context, Hono } from 'hono'
import type { Pool, PoolClient } from 'pg'
import { withUserScope } from '../adapters/postgres.ts'
import { AppError } from '../lib/errors.ts'

const TODAY = "(now() AT TIME ZONE 'Asia/Bangkok')::date"

async function readAge(db: PoolClient, user: string): Promise<Age['age']> {
  const { rows } = await db.query(
    `SELECT born <= ${TODAY} - interval '18 years' AS adult FROM birthdays WHERE user_id=$1`,
    [user],
  )
  if (!rows[0]) return 'unknown'
  return rows[0].adult ? 'adult' : 'minor'
}

export async function isAdult(pool: Pool, user: string | null): Promise<boolean> {
  if (!user) return false
  return (await withUserScope(pool, user, (db) => readAge(db, user))) === 'adult'
}

/** Lets only people through who said they are 18 or older. */
export async function requireAdult(pool: Pool, user: string | null): Promise<void> {
  if (!(await isAdult(pool, user))) throw new AppError(403, 'ADULTS_ONLY')
}

export function registerAgeRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { pool, getUserId }: { pool: Pool; getUserId: (req: Request) => Promise<string | null> },
): void {
  const signedIn = async (c: Context) => {
    const user = await getUserId(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    return user
  }
  app.get('/api/age', async (c) => {
    const user = await signedIn(c)
    const age = await withUserScope(pool, user, (db) => readAge(db, user))
    return c.json({ age } satisfies Age)
  })
  /** The first answer stays, or a second try would open everything. */
  app.put('/api/age', async (c) => {
    const user = await signedIn(c)
    const given = Birthday.safeParse(await c.req.json().catch(() => null))
    if (!given.success) throw new AppError(400, 'BAD_REQUEST')
    const age = await withUserScope(pool, user, async (db) => {
      await db.query(
        `INSERT INTO birthdays(user_id,born) SELECT $1,$2::date
         WHERE $2::date BETWEEN '1900-01-01' AND ${TODAY} ON CONFLICT DO NOTHING`,
        [user, given.data.born],
      )
      return readAge(db, user)
    })
    if (age === 'unknown') throw new AppError(400, 'BAD_REQUEST')
    return c.json({ age } satisfies Age)
  })
}
