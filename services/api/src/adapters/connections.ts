import type { ConnectedApp } from '@ep/contracts'
import type { Pool, PoolClient } from 'pg'

const siteOf = (address: string) => (URL.canParse(address) ? new URL(address).host : address)

interface ConsentRow {
  id: string
  clientId: string
  name: string | null
  redirectUris: string[]
  scopes: string[]
  createdAt: Date
}

const CONSENTS = `SELECT c.id, c."clientId", c.scopes, c."createdAt", a.name, a."redirectUris"
  FROM "oauthConsent" c JOIN "oauthClient" a ON a."clientId"=c."clientId" WHERE c."userId"=$1`

export async function listApps(pool: Pool, user: string): Promise<ConnectedApp[]> {
  const { rows } = await pool.query<ConsentRow>(`${CONSENTS} ORDER BY c."createdAt" DESC`, [user])
  return rows.map(({ id, clientId, name, redirectUris, scopes, createdAt }) => {
    const site = siteOf(redirectUris[0] ?? clientId)
    return {
      id,
      name: name ?? site,
      site,
      since: createdAt.toISOString(),
      canEdit: scopes.includes('stories:write'),
    }
  })
}

/** Checked on every call, so that disconnecting an app works at once and not when its token ends. */
export async function isStillConnected(pool: Pool, user: string, clientId: string) {
  const { rowCount } = await pool.query(
    'SELECT 1 FROM "oauthConsent" WHERE "userId"=$1 AND "clientId"=$2',
    [user, clientId],
  )
  return Boolean(rowCount)
}

/** Forgets the permission and everything the app could sign in with again. */
export async function disconnectApp(pool: Pool, user: string, id: string): Promise<boolean> {
  const { rows } = await pool.query<{ clientId: string }>(
    'DELETE FROM "oauthConsent" WHERE id=$1 AND "userId"=$2 RETURNING "clientId"',
    [id, user],
  )
  if (!rows[0]) return false
  await pool.query('DELETE FROM "oauthRefreshToken" WHERE "userId"=$1 AND "clientId"=$2', [
    user,
    rows[0].clientId,
  ])
  return true
}

const THIS_MONTH = `to_char(now() AT TIME ZONE 'Asia/Bangkok','YYYY-MM')`

/** Counts one change, or says that this month's are used up. */
export async function countEdit(
  db: PoolClient,
  user: string,
  limit: number | null,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `INSERT INTO connector_usage AS u (user_id,month,edits) VALUES($1,${THIS_MONTH},1)
     ON CONFLICT (user_id,month) DO UPDATE SET edits=u.edits+1 WHERE $2::int IS NULL OR u.edits<$2`,
    [user, limit],
  )
  return Boolean(rowCount)
}

export async function editsThisMonth(db: PoolClient, user: string): Promise<number> {
  const { rows } = await db.query<{ edits: number }>(
    `SELECT edits FROM connector_usage WHERE user_id=$1 AND month=${THIS_MONTH}`,
    [user],
  )
  return rows[0]?.edits ?? 0
}
