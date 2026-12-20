import { Pool } from 'pg'

export function createPgPool(connectionString: string) {
  return new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 3_000,
  })
}

export async function checkPostgres(pool: Pool): Promise<{ ok: boolean; rttMs: number }> {
  const start = performance.now()
  try {
    await pool.query('SELECT 1')
    return { ok: true, rttMs: Math.round(performance.now() - start) }
  } catch {
    return { ok: false, rttMs: Math.round(performance.now() - start) }
  }
}
