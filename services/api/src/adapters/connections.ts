import { AppDeed, type ConnectedApp } from '@ep/contracts'
import type { Pool, PoolClient } from 'pg'
import { withUserScope } from './postgres.ts'

const siteOf = (address: string) => (URL.canParse(address) ? new URL(address).host : address)

export interface Deed {
  did: AppDeed
  story: string | null
}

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
  const [{ rows }, last] = await Promise.all([
    pool.query<ConsentRow>(`${CONSENTS} ORDER BY c."createdAt" DESC`, [user]),
    withUserScope(pool, user, (db) => lastDeeds(db, user)),
  ])
  return rows.map(({ id, clientId, name, redirectUris, scopes, createdAt }) => {
    const site = siteOf(redirectUris[0] ?? clientId)
    return {
      id,
      name: name ?? site,
      site,
      since: createdAt.toISOString(),
      canEdit: scopes.includes('stories:write'),
      last: last.get(clientId) ?? null,
    }
  })
}

/** Nothing for this long, and an app is no longer said to be at work. */
const AT_WORK = `interval '45 seconds'`

async function lastDeeds(db: PoolClient, user: string) {
  const { rows } = await db.query(
    `SELECT a.client_id, a.at, a.did, a.at > now() - ${AT_WORK} AS "isAtWork",
            s.id, s.draft->>'title' AS title
     FROM connector_activity a
     LEFT JOIN created_stories s ON s.id=a.story_id AND s.author_id=a.user_id
     WHERE a.user_id=$1`,
    [user],
  )
  return new Map<string, ConnectedApp['last']>(
    rows.map(({ client_id, at, did, isAtWork, id, title }) => [
      client_id,
      {
        at: at.toISOString(),
        did: AppDeed.nullable().catch(null).parse(did),
        isAtWork,
        story: id ? { id, title } : null,
      },
    ]),
  )
}

export const noteDeed = (
  pool: Pool,
  { user, clientId, did, story }: Deed & { user: string; clientId: string },
) =>
  withUserScope(pool, user, (db) =>
    db.query(
      `INSERT INTO connector_activity(user_id,client_id,did,story_id) VALUES($1,$2,$3,$4)
       ON CONFLICT (user_id,client_id) DO UPDATE
       SET at=now(), did=EXCLUDED.did, story_id=EXCLUDED.story_id`,
      [user, clientId, did, story],
    ),
  )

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
  const { clientId } = rows[0]
  await withUserScope(pool, user, (db) =>
    db.query('DELETE FROM connector_activity WHERE user_id=$1 AND client_id=$2', [user, clientId]),
  )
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
