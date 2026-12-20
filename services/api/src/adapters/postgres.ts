import { Pool } from 'pg'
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
