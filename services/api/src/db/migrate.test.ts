import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Pool } from 'pg'
import { describe, expect, test } from 'vitest'
import { resolveMigrationUrl, runMigrations } from './migrate.ts'

function createFakePool(failOnSql?: string) {
  const applied = new Set<string>()
  const log: string[] = []
  let pending: string | null = null

  const client = {
    async query(sql: string, params?: unknown[]) {
      const text = sql.trim()
      if (text.startsWith('SELECT filename')) {
        return { rows: [...applied].map((filename) => ({ filename })) }
      }
      if (text === 'COMMIT') {
        if (pending) applied.add(pending)
        pending = null
      } else if (text === 'ROLLBACK') {
        pending = null
      } else if (text.startsWith('INSERT INTO schema_migrations')) {
        pending = String(params?.[0])
      } else if (failOnSql && text.includes(failOnSql)) {
        throw new Error('boom sql')
      }
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') log.push(text)
      return { rows: [] }
    },
    release() {},
  }
  return { pool: { connect: async () => client } as unknown as Pool, applied, log }
}

describe('db/migrate', () => {
  test('prefers DATABASE_URL_UNPOOLED and fails when both URLs are missing', () => {
    expect(
      resolveMigrationUrl({
        DATABASE_URL_UNPOOLED: 'postgres://unpooled',
        DATABASE_URL: 'postgres://pooled',
      }),
    ).toBe('postgres://unpooled')
    expect(
      resolveMigrationUrl({ DATABASE_URL_UNPOOLED: ' ', DATABASE_URL: 'postgres://pooled' }),
    ).toBe('postgres://pooled')
    expect(() => resolveMigrationUrl({})).toThrow('DATABASE_URL_UNPOOLED or DATABASE_URL')
  })

  test('applies migrations idempotently and rolls back failed SQL', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ep-migrate-'))
    try {
      await writeFile(join(dir, '001_first.sql'), 'CREATE TABLE t1 (id INT);')
      const fake = createFakePool()
      expect(await runMigrations(fake.pool, dir)).toEqual({
        applied: ['001_first.sql'],
        skipped: [],
      })
      expect(await runMigrations(fake.pool, dir)).toEqual({
        applied: [],
        skipped: ['001_first.sql'],
      })
      await writeFile(join(dir, '002_bad.sql'), 'CREATE TABLE BAD_TABLE (id INT);')
      const failing = createFakePool('BAD_TABLE')
      await expect(runMigrations(failing.pool, dir)).rejects.toThrow('boom sql')
      expect(failing.log).toContain('ROLLBACK')
      expect(failing.applied.has('002_bad.sql')).toBe(false)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
