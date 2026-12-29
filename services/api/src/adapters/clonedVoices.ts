import type { Pool } from 'pg'
import { isTableRlsForced, withUserScope } from './postgres.ts'

export type ClonedVoiceStatus = 'not_computed' | 'processing' | 'ready' | 'failed'

export interface ClonedVoiceRecord {
  voiceId: string
  userId: string
  name: string
  status: ClonedVoiceStatus
  errorMessage: string | null
  consentConfirmed: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateClonedVoiceInput {
  voiceId: string
  userId: string
  name: string
  status: ClonedVoiceStatus
  errorMessage?: string | null
  consentConfirmed: boolean
}

export interface ClonedVoiceStore {
  listByUser(userId: string): Promise<ClonedVoiceRecord[]>
  getByUserAndId(userId: string, voiceId: string): Promise<ClonedVoiceRecord | null>
  create(input: CreateClonedVoiceInput, now?: Date): Promise<ClonedVoiceRecord>
  updateStatus(
    userId: string,
    voiceId: string,
    status: ClonedVoiceStatus,
    errorMessage?: string | null,
    now?: Date,
  ): Promise<ClonedVoiceRecord | null>
  delete(userId: string, voiceId: string): Promise<boolean>
}

export const CLONED_VOICES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS cloned_voices (
  voice_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('not_computed', 'processing', 'ready', 'failed')),
  error_message TEXT,
  consent_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cloned_voices_user_created_idx
  ON cloned_voices (user_id, created_at DESC);

ALTER TABLE cloned_voices ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloned_voices FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'cloned_voices' AND policyname = 'cloned_voices_user_isolation'
  ) THEN
    CREATE POLICY cloned_voices_user_isolation ON cloned_voices
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
      WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));
  END IF;
END $$;
`

interface ClonedVoiceRow {
  voice_id: string
  user_id: string
  name: string
  status: ClonedVoiceStatus
  error_message: string | null
  consent_confirmed: boolean
  created_at: Date
  updated_at: Date
}

function rowToRecord(row: ClonedVoiceRow): ClonedVoiceRecord {
  return {
    voiceId: row.voice_id,
    userId: row.user_id,
    name: row.name,
    status: row.status,
    errorMessage: row.error_message,
    consentConfirmed: row.consent_confirmed,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

export class InMemoryClonedVoiceStore implements ClonedVoiceStore {
  private readonly records = new Map<string, ClonedVoiceRecord>()

  async listByUser(userId: string): Promise<ClonedVoiceRecord[]> {
    return [...this.records.values()]
      .filter((r) => r.userId === userId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  }

  async getByUserAndId(userId: string, voiceId: string): Promise<ClonedVoiceRecord | null> {
    const rec = this.records.get(voiceId)
    if (!rec || rec.userId !== userId) return null
    return rec
  }

  async create(input: CreateClonedVoiceInput, now = new Date()): Promise<ClonedVoiceRecord> {
    const iso = now.toISOString()
    const record: ClonedVoiceRecord = {
      voiceId: input.voiceId,
      userId: input.userId,
      name: input.name,
      status: input.status,
      errorMessage: input.errorMessage ?? null,
      consentConfirmed: input.consentConfirmed,
      createdAt: iso,
      updatedAt: iso,
    }
    this.records.set(record.voiceId, record)
    return record
  }

  async updateStatus(
    userId: string,
    voiceId: string,
    status: ClonedVoiceStatus,
    errorMessage: string | null = null,
    now = new Date(),
  ): Promise<ClonedVoiceRecord | null> {
    const existing = this.records.get(voiceId)
    if (!existing || existing.userId !== userId) return null
    const updated: ClonedVoiceRecord = {
      ...existing,
      status,
      errorMessage,
      updatedAt: now.toISOString(),
    }
    this.records.set(voiceId, updated)
    return updated
  }

  async delete(userId: string, voiceId: string): Promise<boolean> {
    const existing = this.records.get(voiceId)
    if (!existing || existing.userId !== userId) return false
    return this.records.delete(voiceId)
  }
}

export class PostgresClonedVoiceStore implements ClonedVoiceStore {
  private readonly pool: Pool
  private schemaReady: Promise<void> | null = null

  constructor(pool: Pool) {
    this.pool = pool
  }

  ensureSchema(): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
      return Promise.resolve()
    }
    if (!this.schemaReady) {
      this.schemaReady = (async () => {
        const alreadyHardened = await isTableRlsForced(this.pool, 'cloned_voices').catch(
          () => false,
        )
        if (!alreadyHardened) {
          await this.pool.query(CLONED_VOICES_SCHEMA_SQL)
        }
      })().catch((err) => {
        this.schemaReady = null
        throw err
      })
    }
    return this.schemaReady
  }

  async listByUser(userId: string): Promise<ClonedVoiceRecord[]> {
    await this.ensureSchema()
    return withUserScope(this.pool, userId, async (client) => {
      const res = await client.query<ClonedVoiceRow>(
        `SELECT voice_id, user_id, name, status, error_message, consent_confirmed, created_at, updated_at
         FROM cloned_voices
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 30`,
        [userId],
      )
      return res.rows.map(rowToRecord)
    })
  }

  async getByUserAndId(userId: string, voiceId: string): Promise<ClonedVoiceRecord | null> {
    await this.ensureSchema()
    return withUserScope(this.pool, userId, async (client) => {
      const res = await client.query<ClonedVoiceRow>(
        `SELECT voice_id, user_id, name, status, error_message, consent_confirmed, created_at, updated_at
         FROM cloned_voices
         WHERE user_id = $1 AND voice_id = $2`,
        [userId, voiceId],
      )
      return res.rows[0] ? rowToRecord(res.rows[0]) : null
    })
  }

  async create(input: CreateClonedVoiceInput, now = new Date()): Promise<ClonedVoiceRecord> {
    await this.ensureSchema()
    return withUserScope(this.pool, input.userId, async (client) => {
      const res = await client.query<ClonedVoiceRow>(
        `INSERT INTO cloned_voices (
          voice_id, user_id, name, status, error_message, consent_confirmed, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
        RETURNING voice_id, user_id, name, status, error_message, consent_confirmed, created_at, updated_at`,
        [
          input.voiceId,
          input.userId,
          input.name,
          input.status,
          input.errorMessage ?? null,
          input.consentConfirmed,
          now,
        ],
      )
      const row = res.rows[0]
      if (!row) throw new Error('Failed inserting cloned voice record')
      return rowToRecord(row)
    })
  }

  async updateStatus(
    userId: string,
    voiceId: string,
    status: ClonedVoiceStatus,
    errorMessage: string | null = null,
    now = new Date(),
  ): Promise<ClonedVoiceRecord | null> {
    await this.ensureSchema()
    return withUserScope(this.pool, userId, async (client) => {
      const res = await client.query<ClonedVoiceRow>(
        `UPDATE cloned_voices
         SET status = $3, error_message = $4, updated_at = $5
         WHERE user_id = $1 AND voice_id = $2
         RETURNING voice_id, user_id, name, status, error_message, consent_confirmed, created_at, updated_at`,
        [userId, voiceId, status, errorMessage, now],
      )
      return res.rows[0] ? rowToRecord(res.rows[0]) : null
    })
  }

  async delete(userId: string, voiceId: string): Promise<boolean> {
    await this.ensureSchema()
    return withUserScope(this.pool, userId, async (client) => {
      const res = await client.query(
        'DELETE FROM cloned_voices WHERE user_id = $1 AND voice_id = $2',
        [userId, voiceId],
      )
      return Boolean(res.rowCount && res.rowCount > 0)
    })
  }
}
