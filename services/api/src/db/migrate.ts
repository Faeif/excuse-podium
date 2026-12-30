import { createHash } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'

const DEFAULT_MIGRATIONS_DIR = fileURLToPath(new URL('../../../../migrations', import.meta.url))
// Fixed 32-bit advisory lock ID for transaction-scoped migration serialization (PgBouncer-safe)
const MIGRATION_ADVISORY_LOCK_ID = 739104218

export type MigrationResult = {
  applied: string[]
  skipped: string[]
}

function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

export function resolveMigrationUrl(
  env: Record<string, string | undefined>,
  warn: (message: string) => void = (msg) => console.warn(msg),
): string {
  const unpooled = env.DATABASE_URL_UNPOOLED?.trim()
  if (unpooled) return unpooled
  const pooled = env.DATABASE_URL?.trim()
  if (pooled) {
    if (pooled.includes('-pooler.')) {
      warn(
        'db:migrate falling back to pooled DATABASE_URL; set DATABASE_URL_UNPOOLED for direct DDL migrations',
      )
    }
    return pooled
  }
  throw new Error('DATABASE_URL_UNPOOLED or DATABASE_URL is required to run migrations')
}

export async function runMigrations(
  pool: Pool,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<MigrationResult> {
  const files = (await readdir(migrationsDir))
    .filter((name) => name.endsWith('.sql'))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))

  const client = await pool.connect()
  const applied: string[] = []
  const skipped: string[] = []
  let rollbackFailed = false

  try {
    // Serialize schema_migrations bootstrap inside a transaction-scoped advisory lock (PgBouncer-safe)
    await client.query('BEGIN')
    try {
      await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_ADVISORY_LOCK_ID])
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          filename TEXT PRIMARY KEY,
          checksum TEXT,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `)
      await client.query('ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum TEXT')
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {
        rollbackFailed = true
      })
      throw err
    }

    for (const filename of files) {
      const sql = await readFile(join(migrationsDir, filename), 'utf8')
      const checksum = sha256(sql)

      await client.query('BEGIN')
      try {
        await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_ADVISORY_LOCK_ID])
        await client.query("SET LOCAL lock_timeout = '5s'")
        await client.query("SET LOCAL statement_timeout = '30s'")

        const existing = await client.query<{ filename: string; checksum?: string | null }>(
          'SELECT filename, checksum FROM schema_migrations WHERE filename = $1',
          [filename],
        )
        const appliedRow = existing.rows[0]
        if (appliedRow) {
          if (appliedRow.checksum && appliedRow.checksum !== checksum) {
            throw new Error(
              `Migration checksum drift detected for ${filename}: recorded=${appliedRow.checksum} current=${checksum}`,
            )
          }
          await client.query('COMMIT')
          skipped.push(filename)
          continue
        }

        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)', [
          filename,
          checksum,
        ])
        await client.query('COMMIT')
        applied.push(filename)
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {
          rollbackFailed = true
        })
        throw err
      }
    }
    return { applied, skipped }
  } finally {
    client.release(rollbackFailed)
  }
}

async function main() {
  if (
    process.env.NODE_ENV !== 'production' &&
    !process.env.DATABASE_URL &&
    !process.env.DATABASE_URL_UNPOOLED
  ) {
    const rootEnv = resolve(fileURLToPath(new URL('../../../../.env', import.meta.url)))
    if (existsSync(rootEnv)) {
      try {
        process.loadEnvFile(rootEnv)
      } catch {
        // Ignore unreadable local .env when env vars are supplied directly
      }
    }
  }
  const pool = new Pool({
    connectionString: resolveMigrationUrl(process.env),
    max: 1,
    connectionTimeoutMillis: 15_000,
    query_timeout: 30_000,
  })
  pool.on('error', (err) => {
    console.error('migration pool error', err)
  })
  try {
    const result = await runMigrations(pool)
    console.log(JSON.stringify(result))
  } finally {
    await pool.end()
  }
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  }
}

if (isMainModule()) {
  main().catch((err: unknown) => {
    console.error(err)
    process.exit(1)
  })
}
