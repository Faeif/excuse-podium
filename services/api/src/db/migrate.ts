import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'

const DEFAULT_MIGRATIONS_DIR = fileURLToPath(new URL('../../../../migrations', import.meta.url))

export type MigrationResult = {
  applied: string[]
  skipped: string[]
}

export function resolveMigrationUrl(env: Record<string, string | undefined>): string {
  const unpooled = env.DATABASE_URL_UNPOOLED?.trim()
  if (unpooled) return unpooled
  const pooled = env.DATABASE_URL?.trim()
  if (pooled) return pooled
  throw new Error('DATABASE_URL_UNPOOLED or DATABASE_URL is required to run migrations')
}

export async function runMigrations(
  pool: Pool,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<MigrationResult> {
  const files = (await readdir(migrationsDir))
    .filter((name) => name.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b))

  const client = await pool.connect()
  const applied: string[] = []
  const skipped: string[] = []

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)

    const existing = await client.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations',
    )
    const appliedSet = new Set(existing.rows.map((row) => row.filename))

    for (const filename of files) {
      if (appliedSet.has(filename)) {
        skipped.push(filename)
        continue
      }
      const sql = await readFile(join(migrationsDir, filename), 'utf8')
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query(
          'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING',
          [filename],
        )
        await client.query('COMMIT')
        applied.push(filename)
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      }
    }
    return { applied, skipped }
  } finally {
    client.release()
  }
}

async function main() {
  if (process.env.NODE_ENV !== 'production') {
    const rootEnv = resolve(fileURLToPath(new URL('../../../../.env', import.meta.url)))
    if (existsSync(rootEnv)) {
      process.loadEnvFile(rootEnv)
    }
  }
  const pool = new Pool({
    connectionString: resolveMigrationUrl(process.env),
    max: 1,
    connectionTimeoutMillis: 5_000,
    query_timeout: 30_000,
  })
  try {
    const result = await runMigrations(pool)
    console.log(JSON.stringify(result))
  } finally {
    await pool.end()
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isEntrypoint) {
  main().catch((err: unknown) => {
    console.error(err)
    process.exit(1)
  })
}
