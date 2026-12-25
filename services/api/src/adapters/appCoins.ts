import type { AppCoins } from '@ep/contracts'
import type { PoolClient } from 'pg'

const TODAY = `to_char(now() AT TIME ZONE 'Asia/Bangkok','YYYY-MM-DD')`
const USED = `CASE WHEN day=${TODAY} THEN used ELSE 0 END`

/** What the connected apps may spend in a day, and what of it is gone. */
export async function readAppCoins(db: PoolClient, user: string): Promise<AppCoins> {
  const { rows } = await db.query<AppCoins>(
    `SELECT per_day AS "perDay",${USED} AS used FROM connector_coins WHERE user_id=$1`,
    [user],
  )
  return rows[0] ?? { perDay: 0, used: 0 }
}

export const allowAppCoins = (db: PoolClient, user: string, perDay: number) =>
  db.query(
    `INSERT INTO connector_coins(user_id,per_day) VALUES($1,$2)
     ON CONFLICT (user_id) DO UPDATE SET per_day=EXCLUDED.per_day`,
    [user, perDay],
  )

/** Counts coins before they are spent. False when that is more than the person allows today. */
export async function takeAppCoins(db: PoolClient, user: string, coins: number): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE connector_coins SET used=${USED}+$2,day=${TODAY}
     WHERE user_id=$1 AND ${USED}+$2<=per_day`,
    [user, coins],
  )
  return Boolean(rowCount)
}

/** For what did not turn out. */
export const returnAppCoins = (db: PoolClient, user: string, coins: number) =>
  db.query(
    `UPDATE connector_coins SET used=GREATEST(0,used-$2) WHERE user_id=$1 AND day=${TODAY}`,
    [user, coins],
  )
