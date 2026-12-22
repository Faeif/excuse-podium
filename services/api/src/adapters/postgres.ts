import { Pool, type PoolClient } from 'pg'
import type { Logger } from '../lib/logger.ts'

export function createPgPool(connectionString: string, logger?: Logger) {
  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 3_000,
    query_timeout: 5_000,
  })
  pool.on('error', (err) => {
    logger?.error({ err }, 'pg pool idle client error')
  })
  return pool
}

export async function checkPostgres(
  pool: Pool,
  logger?: Logger,
): Promise<{ ok: boolean; rttMs: number }> {
  const start = performance.now()
  try {
    await pool.query('SELECT 1')
    return { ok: true, rttMs: Math.round(performance.now() - start) }
  } catch (err) {
    logger?.warn({ err }, 'postgres readiness probe failed')
    return { ok: false, rttMs: Math.round(performance.now() - start) }
  }
}

export async function isTableRlsForced(pool: Pool, tableName: string): Promise<boolean> {
  const res = await pool.query<{ ready: boolean }>(
    `SELECT (c.relrowsecurity AND c.relforcerowsecurity) AS ready
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = $1`,
    [tableName],
  )
  return Boolean(res.rows[0]?.ready)
}

async function withScopedTransaction<T>(
  pool: Pool,
  settings: ReadonlyArray<readonly [string, string]>,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect()
  let rollbackFailed = false
  try {
    await client.query('BEGIN')
    for (const [key, value] of settings) {
      // is_local = true ensures PgBouncer transaction pooling never leaks tenant context across requests
      await client.query('SELECT set_config($1, $2, true)', [key, value])
    }
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {
      rollbackFailed = true
    })
    throw err
  } finally {
    client.release(rollbackFailed)
  }
}

export async function withUserScope<T>(
  pool: Pool,
  userId: string,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const normalized = userId.trim()
  if (!normalized) throw new Error('withUserScope requires a non-empty userId')
  return withScopedTransaction(pool, [['app.current_user_id', normalized]], fn)
}

export async function withDmScope<T>(
  pool: Pool,
  roomCode: string,
  playerId: string,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const normalizedRoom = roomCode.trim()
  const normalizedPlayer = playerId.trim()
  if (!normalizedRoom || !normalizedPlayer) {
    throw new Error('withDmScope requires non-empty roomCode and playerId')
  }
  return withScopedTransaction(
    pool,
    [
      ['app.current_room_code', normalizedRoom],
      ['app.current_player_id', normalizedPlayer],
    ],
    fn,
  )
}

export async function withMatchScope<T>(
  pool: Pool,
  scope: { hostUserId?: string; matchId?: string },
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const settings: Array<readonly [string, string]> = []
  if (scope.hostUserId?.trim()) {
    settings.push(['app.current_user_id', scope.hostUserId.trim()])
  }
  if (scope.matchId?.trim()) {
    settings.push(['app.current_match_id', scope.matchId.trim()])
  }
  if (settings.length === 0) {
    throw new Error('withMatchScope requires hostUserId or matchId')
  }
  return withScopedTransaction(pool, settings, fn)
}
