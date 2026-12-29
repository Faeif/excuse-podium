import type { Pool } from 'pg'
import { MAX_WHISPERS_PER_SCENE } from '../domain/liveTalk.ts'
import { isTableRlsForced, withDmScope } from './postgres.ts'

export interface DmPersistedMessage {
  id: string
  sender: 'player' | 'npc'
  text: string
  createdAt: string
}

export interface DmPersistedThread {
  targetCharacterId: string
  turnsUsed: number
  unlockedCardTitle: string | null
  messages: DmPersistedMessage[]
}

export interface DmHistorySnapshot {
  roomCode: string
  sceneId: string
  whispersRemaining: number
  suspicionRisk: number
  jealousyAlert: string | null
  threads: DmPersistedThread[]
}

export interface AppendDmTurnInput {
  turnId: string
  roomCode: string
  playerId: string
  sceneId: string
  targetCharacterId: string
  playerMessage: string
  npcReply: string | null
  unlockedCardTitle: string | null
  suspicionDelta: number
  gossipLeakLine: string | null
}

export interface DmHistoryStore {
  appendTurn(input: AppendDmTurnInput, now?: Date): Promise<boolean>
  getHistory(params: {
    roomCode: string
    playerId: string
    sceneId: string
  }): Promise<DmHistorySnapshot>
}

export const DM_HISTORY_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS dm_messages (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  scene_id TEXT NOT NULL,
  target_character_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('player', 'npc')),
  text TEXT NOT NULL,
  unlocked_card_title TEXT,
  suspicion_delta INTEGER NOT NULL DEFAULT 0,
  gossip_leak_line TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS dm_messages_lookup_idx
  ON dm_messages (room_code, player_id, scene_id, created_at ASC);

ALTER TABLE dm_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE dm_messages FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'dm_messages' AND policyname = 'dm_messages_player_isolation'
  ) THEN
    CREATE POLICY dm_messages_player_isolation ON dm_messages
      FOR ALL
      USING (
        room_code = NULLIF(current_setting('app.current_room_code', true), '')
        AND player_id = NULLIF(current_setting('app.current_player_id', true), '')
      )
      WITH CHECK (
        room_code = NULLIF(current_setting('app.current_room_code', true), '')
        AND player_id = NULLIF(current_setting('app.current_player_id', true), '')
      );
  END IF;
END $$;
`

interface StoredDmRow {
  id: string
  target_character_id: string
  sender: 'player' | 'npc'
  text: string
  unlocked_card_title: string | null
  suspicion_delta: number
  gossip_leak_line: string | null
  created_at: Date
}

function buildSnapshotFromRows(
  roomCode: string,
  sceneId: string,
  rows: readonly StoredDmRow[],
): DmHistorySnapshot {
  const byTarget = new Map<string, DmPersistedThread>()
  let suspicionTotal = 0
  let latestAlert: string | null = null

  for (const row of rows) {
    let thread = byTarget.get(row.target_character_id)
    if (!thread) {
      thread = {
        targetCharacterId: row.target_character_id,
        turnsUsed: 0,
        unlockedCardTitle: null,
        messages: [],
      }
      byTarget.set(row.target_character_id, thread)
    }

    thread.messages.push({
      id: row.id,
      sender: row.sender,
      text: row.text,
      createdAt: row.created_at.toISOString(),
    })

    if (row.sender === 'player') {
      thread.turnsUsed += 1
      suspicionTotal += Math.max(0, row.suspicion_delta)
    }
    if (row.unlocked_card_title) {
      thread.unlockedCardTitle = row.unlocked_card_title
    }
    if (row.gossip_leak_line) {
      latestAlert = row.gossip_leak_line
    }
  }

  const threads = [...byTarget.values()]
  return {
    roomCode,
    sceneId,
    whispersRemaining: Math.max(0, MAX_WHISPERS_PER_SCENE - threads.length),
    suspicionRisk: Math.max(0, Math.min(100, suspicionTotal)),
    jealousyAlert: latestAlert,
    threads,
  }
}

export class InMemoryDmHistoryStore implements DmHistoryStore {
  private readonly rowsByKey = new Map<string, StoredDmRow[]>()

  private key(roomCode: string, playerId: string, sceneId: string): string {
    return `${roomCode}:${playerId}:${sceneId}`
  }

  async appendTurn(input: AppendDmTurnInput, now = new Date()): Promise<boolean> {
    const k = this.key(input.roomCode, input.playerId, input.sceneId)
    const list = this.rowsByKey.get(k) ?? []
    list.push({
      id: `${input.turnId}-p`,
      target_character_id: input.targetCharacterId,
      sender: 'player',
      text: input.playerMessage,
      unlocked_card_title: null,
      suspicion_delta: input.suspicionDelta,
      gossip_leak_line: input.gossipLeakLine,
      created_at: now,
    })
    if (input.npcReply) {
      list.push({
        id: `${input.turnId}-n`,
        target_character_id: input.targetCharacterId,
        sender: 'npc',
        text: input.npcReply,
        unlocked_card_title: input.unlockedCardTitle,
        suspicion_delta: 0,
        gossip_leak_line: null,
        created_at: new Date(now.getTime() + 1),
      })
    }
    this.rowsByKey.set(k, list)
    return true
  }

  async getHistory(params: {
    roomCode: string
    playerId: string
    sceneId: string
  }): Promise<DmHistorySnapshot> {
    const rows =
      this.rowsByKey.get(this.key(params.roomCode, params.playerId, params.sceneId)) ?? []
    return buildSnapshotFromRows(params.roomCode, params.sceneId, rows)
  }
}

export class PostgresDmHistoryStore implements DmHistoryStore {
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
        const alreadyHardened = await isTableRlsForced(this.pool, 'dm_messages').catch(() => false)
        if (!alreadyHardened) {
          await this.pool.query(DM_HISTORY_SCHEMA_SQL)
        }
      })().catch((err) => {
        this.schemaReady = null
        throw err
      })
    }
    return this.schemaReady
  }

  async appendTurn(input: AppendDmTurnInput, now = new Date()): Promise<boolean> {
    await this.ensureSchema()
    return withDmScope(this.pool, input.roomCode, input.playerId, async (client) => {
      await client.query(
        `INSERT INTO dm_messages (
          id, room_code, player_id, scene_id, target_character_id,
          sender, text, unlocked_card_title, suspicion_delta, gossip_leak_line, created_at
        )
        VALUES ($1, $2, $3, $4, $5, 'player', $6, NULL, $7, $8, $9)
        ON CONFLICT (id) DO NOTHING`,
        [
          `${input.turnId}-p`,
          input.roomCode,
          input.playerId,
          input.sceneId,
          input.targetCharacterId,
          input.playerMessage,
          input.suspicionDelta,
          input.gossipLeakLine,
          now,
        ],
      )

      if (input.npcReply) {
        await client.query(
          `INSERT INTO dm_messages (
            id, room_code, player_id, scene_id, target_character_id,
            sender, text, unlocked_card_title, suspicion_delta, gossip_leak_line, created_at
          )
          VALUES ($1, $2, $3, $4, $5, 'npc', $6, $7, 0, NULL, $8)
          ON CONFLICT (id) DO NOTHING`,
          [
            `${input.turnId}-n`,
            input.roomCode,
            input.playerId,
            input.sceneId,
            input.targetCharacterId,
            input.npcReply,
            input.unlockedCardTitle,
            new Date(now.getTime() + 1),
          ],
        )
      }
      return true
    })
  }

  async getHistory(params: {
    roomCode: string
    playerId: string
    sceneId: string
  }): Promise<DmHistorySnapshot> {
    await this.ensureSchema()
    return withDmScope(this.pool, params.roomCode, params.playerId, async (client) => {
      const res = await client.query<StoredDmRow>(
        `SELECT id, target_character_id, sender, text,
                unlocked_card_title, suspicion_delta, gossip_leak_line, created_at
         FROM dm_messages
         WHERE room_code = $1 AND player_id = $2 AND scene_id = $3
         ORDER BY created_at ASC, id ASC
         LIMIT 300`,
        [params.roomCode, params.playerId, params.sceneId],
      )
      return buildSnapshotFromRows(params.roomCode, params.sceneId, res.rows)
    })
  }
}
