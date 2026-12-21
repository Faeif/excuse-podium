import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Pool } from 'pg'
import { describe, expect, test, vi } from 'vitest'
import { resolveMigrationUrl, runMigrations } from './migrate.ts'

function createFakePool(opts?: { failOnSql?: string; failRollback?: boolean }) {
  const applied = new Map<string, string | null>()
  const log: string[] = []
  let releasedWithErr: unknown = null

  const client = {
    async query(sql: string, params?: unknown[]) {
      const text = sql.trim()
      log.push(text)
      if (text.startsWith('SELECT filename, checksum FROM schema_migrations')) {
        const name = String(params?.[0] ?? '')
        return applied.has(name)
          ? { rows: [{ filename: name, checksum: applied.get(name) ?? null }] }
          : { rows: [] }
      }
      if (text.startsWith('INSERT INTO schema_migrations')) {
        applied.set(String(params?.[0]), params?.[1] ? String(params[1]) : null)
        return { rows: [] }
      }
      if (text === 'ROLLBACK' && opts?.failRollback) {
        throw new Error('rollback connection dead')
      }
      if (opts?.failOnSql && text.includes(opts.failOnSql)) {
        throw new Error('boom sql')
      }
      return { rows: [] }
    },
    release(err?: unknown) {
      releasedWithErr = err ?? false
    },
  }
  return {
    pool: { connect: async () => client } as unknown as Pool,
    applied,
    log,
    getReleasedWithErr: () => releasedWithErr,
  }
}

describe('db/migrate', () => {
  test('prefers DATABASE_URL_UNPOOLED, warns on pooled fallback, and fails when missing', () => {
    const warn = vi.fn()
    expect(
      resolveMigrationUrl(
        { DATABASE_URL_UNPOOLED: 'postgres://unpooled', DATABASE_URL: 'postgres://pooled' },
        warn,
      ),
    ).toBe('postgres://unpooled')
    expect(warn).not.toHaveBeenCalled()

    expect(
      resolveMigrationUrl(
        { DATABASE_URL_UNPOOLED: ' ', DATABASE_URL: 'postgres://ep-foo-pooler.neon.tech/db' },
        warn,
      ),
    ).toBe('postgres://ep-foo-pooler.neon.tech/db')
    expect(warn).toHaveBeenCalledOnce()

    expect(() => resolveMigrationUrl({}, warn)).toThrow('DATABASE_URL_UNPOOLED or DATABASE_URL')
  })

  test('acquires transaction-scoped advisory lock, detects checksum drift, and preserves root error on rollback failure', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ep-migrate-'))
    try {
      await writeFile(join(dir, '001_first.sql'), 'CREATE TABLE t1 (id INT);')
      await writeFile(join(dir, '002_second.sql'), 'CREATE TABLE t2 (id INT);')
      const fake = createFakePool()
      expect(await runMigrations(fake.pool, dir)).toEqual({
        applied: ['001_first.sql', '002_second.sql'],
        skipped: [],
      })
      expect(fake.log.some((q) => q.includes('pg_advisory_xact_lock'))).toBe(true)
      expect(await runMigrations(fake.pool, dir)).toEqual({
        applied: [],
        skipped: ['001_first.sql', '002_second.sql'],
      })

      // Editing an already-applied migration must throw checksum drift
      await writeFile(join(dir, '001_first.sql'), 'CREATE TABLE t1 (id BIGINT);')
      await expect(runMigrations(fake.pool, dir)).rejects.toThrow('checksum drift')

      // Root SQL error must NOT be masked even if ROLLBACK itself fails
      await writeFile(join(dir, '001_first.sql'), 'CREATE TABLE t1 (id INT);')
      await writeFile(join(dir, '003_bad.sql'), 'CREATE TABLE BAD_TABLE (id INT);')
      const failing = createFakePool({ failOnSql: 'BAD_TABLE', failRollback: true })
      await expect(runMigrations(failing.pool, dir)).rejects.toThrow('boom sql')
      expect(failing.getReleasedWithErr()).toBe(true)
      expect(failing.applied.has('003_bad.sql')).toBe(false)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  test('001_game_tables.sql enforces 0..1000 integer scores, idempotency, and FK indexes', async () => {
    const sqlPath = fileURLToPath(
      new URL('../../../../migrations/001_game_tables.sql', import.meta.url),
    )
    const sql = await readFile(sqlPath, 'utf8')
    expect(sql).toContain('idempotency_key TEXT UNIQUE')
    expect(sql).toContain(
      'winner_score INTEGER NOT NULL CHECK (winner_score >= 0 AND winner_score <= 1000)',
    )
    expect(sql).toContain(
      'final_score INTEGER NOT NULL DEFAULT 0 CHECK (final_score >= 0 AND final_score <= 1000)',
    )
    expect(sql).toContain('ending_unlocks_match_id_idx')
  })
})
