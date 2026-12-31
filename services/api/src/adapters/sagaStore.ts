import { randomUUID } from 'node:crypto'
import type {
  CreateFrameClipRequest,
  FrameClipItem,
  ResolvedSagaFrame,
  SagaChoice,
  SagaModelTier,
  SagaPersona,
  SagaSessionState,
} from '@ep/contracts'
import { SAGA_LIMITS } from '@ep/contracts'
import type { Pool } from 'pg'
import { withUserScope } from './postgres.ts'

export interface SagaTurnRecord {
  turnIndex: number
  eventNodeId: string
  startFrame: number
  endFrame: number
  playerInput: string
  beats: ResolvedSagaFrame[]
  choices: SagaChoice[]
}

export interface SagaStore {
  getLatestSession(
    userId: string,
    storyId: string,
  ): Promise<{
    session: SagaSessionState
    frames: ResolvedSagaFrame[]
    lastChoices: SagaChoice[]
  } | null>
  getSession(
    userId: string,
    sessionId: string,
  ): Promise<{
    session: SagaSessionState
    frames: ResolvedSagaFrame[]
    lastChoices: SagaChoice[]
  } | null>
  createSession(input: {
    userId: string
    storyKind: 'catalog' | 'story'
    storyId: string
    startNodeId: string
    worldClockMin: number
    persona: SagaPersona
    modelTier: SagaModelTier
    hudMeters?: Record<string, number>
    parentSessionId?: string | null
    forkFrameIndex?: number | null
  }): Promise<SagaSessionState>
  appendTurn(input: {
    userId: string
    session: SagaSessionState
    eventNodeId: string
    playerInput: string
    frames: ResolvedSagaFrame[]
    choices: SagaChoice[]
  }): Promise<void>
  forkSession(
    userId: string,
    sessionId: string,
    frameIndex: number,
  ): Promise<{ session: SagaSessionState; frames: ResolvedSagaFrame[] } | null>
  recordMediaUnlocks(
    userId: string,
    storyId: string,
    unlocks: ReadonlyArray<{ assetId: string; category: 'character' | 'situation' | 'backdrop' }>,
  ): Promise<number>
  listMediaUnlocks(
    userId: string,
    storyId: string,
  ): Promise<Array<{ assetId: string; category: 'character' | 'situation' | 'backdrop' }>>
  createFrameClip(
    userId: string,
    input: CreateFrameClipRequest & { storyKind: 'catalog' | 'story'; storyId: string },
  ): Promise<FrameClipItem | null>
  listPublicClips(opts?: {
    creatorId?: string | undefined
    storyId?: string | undefined
    viewerUserId?: string | null | undefined
    limit?: number | undefined
  }): Promise<FrameClipItem[]>
  toggleClipHeart(
    userId: string,
    clipId: string,
    hearted: boolean,
  ): Promise<{ heartsCount: number; isHearted: boolean } | null>
}

interface SessionRow {
  id: string
  user_id: string
  story_kind: 'catalog' | 'story'
  story_id: string
  parent_session_id: string | null
  fork_frame_index: number | null
  current_node_id: string
  turns_in_node: number
  unlocked_nodes: string[]
  world_clock_min: number
  day_number: number
  exp: number
  rank_label: string
  affinities_json: Record<string, number>
  hud_meters_json?: Record<string, number>
  persona_json: SagaPersona
  memory_note: string
  model_tier: SagaModelTier
  frame_count: number
}

function rowToSession(row: SessionRow): SagaSessionState {
  return {
    sessionId: row.id,
    storyId: row.story_id,
    currentNodeId: row.current_node_id,
    turnsInNode: row.turns_in_node,
    unlockedNodes: row.unlocked_nodes ?? [],
    worldClockMin: row.world_clock_min,
    dayNumber: row.day_number,
    exp: row.exp,
    rankLabel: row.rank_label,
    affinities: row.affinities_json ?? {},
    hudMeters: row.hud_meters_json ?? {},
    persona: row.persona_json?.name ? row.persona_json : { name: 'You' },
    memoryNote: row.memory_note ?? '',
    modelTier: row.model_tier ?? 'aurora',
    frameCount: row.frame_count ?? 0,
    parentSessionId: row.parent_session_id,
    forkFrameIndex: row.fork_frame_index,
  }
}

/** Reconstructs Copy-on-Write forked frame timeline cleanly up to `maxFrame`. */
async function loadFramesChainPg(
  db: import('pg').PoolClient,
  session: SessionRow,
  maxFrame?: number,
): Promise<{ frames: ResolvedSagaFrame[]; lastChoices: SagaChoice[] }> {
  const chain: Array<{ id: string; maxFrame: number | undefined }> = []
  let cur: SessionRow | undefined = session
  let cap = maxFrame
  const guard = new Set<string>()
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id)
    chain.push({ id: cur.id, maxFrame: cap })
    if (!cur.parent_session_id || !cur.fork_frame_index) break
    cap = cur.fork_frame_index
    const parentRes: { rows: SessionRow[] } = await db.query<SessionRow>(
      'SELECT * FROM story_saga_sessions WHERE id = $1 LIMIT 1',
      [cur.parent_session_id],
    )
    cur = parentRes.rows[0]
  }
  chain.reverse()

  const frames: ResolvedSagaFrame[] = []
  let lastChoices: SagaChoice[] = []
  for (const link of chain) {
    const { rows } = await db.query<{
      beats_json: ResolvedSagaFrame[]
      choices_json: SagaChoice[]
    }>(
      `SELECT beats_json, choices_json
       FROM story_saga_turns
       WHERE session_id = $1
       ORDER BY turn_index ASC`,
      [link.id],
    )
    for (const r of rows) {
      const turnBeats = Array.isArray(r.beats_json) ? r.beats_json : []
      for (const f of turnBeats) {
        if (link.maxFrame !== undefined && f.frameIndex > link.maxFrame) continue
        frames.push(f)
      }
      if (Array.isArray(r.choices_json)) lastChoices = r.choices_json
    }
  }
  frames.sort((a, b) => a.frameIndex - b.frameIndex)
  return { frames, lastChoices }
}

export function createPostgresSagaStore(pool: Pool): SagaStore {
  return {
    async getLatestSession(userId, storyId) {
      return withUserScope(pool, userId, async (db) => {
        const { rows } = await db.query<SessionRow>(
          `SELECT * FROM story_saga_sessions
           WHERE user_id = $1 AND story_id = $2
           ORDER BY updated_at DESC
           LIMIT 1`,
          [userId, storyId],
        )
        const row = rows[0]
        if (!row) return null
        const { frames, lastChoices } = await loadFramesChainPg(db, row)
        return { session: rowToSession(row), frames, lastChoices }
      })
    },

    async getSession(userId, sessionId) {
      return withUserScope(pool, userId, async (db) => {
        const { rows } = await db.query<SessionRow>(
          'SELECT * FROM story_saga_sessions WHERE id = $1 AND user_id = $2 LIMIT 1',
          [sessionId, userId],
        )
        const row = rows[0]
        if (!row) return null
        const { frames, lastChoices } = await loadFramesChainPg(db, row)
        return { session: rowToSession(row), frames, lastChoices }
      })
    },

    async createSession(input) {
      return withUserScope(pool, input.userId, async (db) => {
        const { rows } = await db.query<SessionRow>(
          `INSERT INTO story_saga_sessions (
             user_id, story_kind, story_id, parent_session_id, fork_frame_index,
             current_node_id, unlocked_nodes, world_clock_min, hud_meters_json, persona_json, model_tier, frame_count
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12)
           RETURNING *`,
          [
            input.userId,
            input.storyKind,
            input.storyId,
            input.parentSessionId ?? null,
            input.forkFrameIndex ?? null,
            input.startNodeId,
            [input.startNodeId],
            input.worldClockMin,
            JSON.stringify(input.hudMeters ?? {}),
            JSON.stringify(input.persona),
            input.modelTier,
            input.forkFrameIndex ?? 0,
          ],
        )
        const inserted = rows[0]
        if (!inserted) throw new Error('Failed to insert story_saga_sessions row')
        return rowToSession(inserted)
      })
    },

    async appendTurn(input) {
      await withUserScope(pool, input.userId, async (db) => {
        const { rows: idxRows } = await db.query<{ next_idx: number }>(
          'SELECT COALESCE(MAX(turn_index), 0) + 1 AS next_idx FROM story_saga_turns WHERE session_id = $1',
          [input.session.sessionId],
        )
        const turnIndex = Number(idxRows[0]?.next_idx ?? 1)
        const startFrame = input.frames[0]?.frameIndex ?? input.session.frameCount
        const endFrame = input.frames.at(-1)?.frameIndex ?? startFrame

        if (input.frames.length > 0) {
          await db.query(
            `INSERT INTO story_saga_turns (
               session_id, turn_index, user_id, event_node_id, start_frame, end_frame,
               player_input, beats_json, choices_json
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb)`,
            [
              input.session.sessionId,
              turnIndex,
              input.userId,
              input.eventNodeId,
              startFrame,
              endFrame,
              input.playerInput.slice(0, 600),
              JSON.stringify(input.frames),
              JSON.stringify(input.choices),
            ],
          )
        }

        await db.query(
          `UPDATE story_saga_sessions
           SET current_node_id = $2,
               turns_in_node = $3,
               unlocked_nodes = $4,
               world_clock_min = $5,
               day_number = $6,
               exp = $7,
               rank_label = $8,
               affinities_json = $9::jsonb,
               hud_meters_json = $10::jsonb,
               persona_json = $11::jsonb,
               memory_note = $12,
               model_tier = $13,
               frame_count = $14,
               updated_at = now()
           WHERE id = $1 AND user_id = $15`,
          [
            input.session.sessionId,
            input.session.currentNodeId,
            input.session.turnsInNode,
            input.session.unlockedNodes,
            input.session.worldClockMin,
            input.session.dayNumber,
            input.session.exp,
            input.session.rankLabel,
            JSON.stringify(input.session.affinities),
            JSON.stringify(input.session.hudMeters ?? {}),
            JSON.stringify(input.session.persona),
            input.session.memoryNote,
            input.session.modelTier,
            input.session.frameCount,
            input.userId,
          ],
        )
      })
    },

    async forkSession(userId, sessionId, frameIndex) {
      return withUserScope(pool, userId, async (db) => {
        const { rows } = await db.query<SessionRow>(
          'SELECT * FROM story_saga_sessions WHERE id = $1 AND user_id = $2 LIMIT 1',
          [sessionId, userId],
        )
        const parent = rows[0]
        if (!parent || frameIndex < 1 || frameIndex > parent.frame_count) return null
        const { frames } = await loadFramesChainPg(db, parent, frameIndex)
        const pivot = frames.at(-1)
        const nodeId = pivot?.eventNodeId ?? parent.current_node_id
        const unlocked = [...new Set(frames.map((f) => f.eventNodeId))]

        const { rows: forkedRows } = await db.query<SessionRow>(
          `INSERT INTO story_saga_sessions (
             user_id, story_kind, story_id, parent_session_id, fork_frame_index,
             current_node_id, turns_in_node, unlocked_nodes, world_clock_min, day_number,
             exp, rank_label, affinities_json, hud_meters_json, persona_json, memory_note, model_tier, frame_count
           ) VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15,$16,$17)
           RETURNING *`,
          [
            userId,
            parent.story_kind,
            parent.story_id,
            parent.id,
            frameIndex,
            nodeId,
            unlocked.length > 0 ? unlocked : parent.unlocked_nodes,
            parent.world_clock_min,
            parent.day_number,
            parent.exp,
            parent.rank_label,
            JSON.stringify(parent.affinities_json ?? {}),
            JSON.stringify(parent.hud_meters_json ?? {}),
            JSON.stringify(parent.persona_json ?? { name: 'You' }),
            parent.memory_note,
            parent.model_tier,
            frames.length,
          ],
        )
        const forked = forkedRows[0]
        if (!forked) return null
        return { session: rowToSession(forked), frames }
      })
    },

    async recordMediaUnlocks(userId, storyId, unlocks) {
      return withUserScope(pool, userId, async (db) => {
        for (const item of unlocks) {
          await db.query(
            `INSERT INTO story_media_unlocks (user_id, story_id, asset_id, category)
             VALUES ($1,$2,$3,$4)
             ON CONFLICT (user_id, story_id, asset_id) DO NOTHING`,
            [userId, storyId, item.assetId, item.category],
          )
        }
        const { rows } = await db.query<{ count: string }>(
          'SELECT COUNT(*)::text AS count FROM story_media_unlocks WHERE user_id = $1 AND story_id = $2',
          [userId, storyId],
        )
        return Number(rows[0]?.count ?? 0)
      })
    },

    async listMediaUnlocks(userId, storyId) {
      return withUserScope(pool, userId, async (db) => {
        const { rows } = await db.query<{
          asset_id: string
          category: 'character' | 'situation' | 'backdrop'
        }>(
          'SELECT asset_id, category FROM story_media_unlocks WHERE user_id = $1 AND story_id = $2 ORDER BY unlocked_at DESC',
          [userId, storyId],
        )
        return rows.map((r) => ({ assetId: r.asset_id, category: r.category }))
      })
    },

    async createFrameClip(userId, input) {
      return withUserScope(pool, userId, async (db) => {
        const { rows: sessRows } = await db.query<SessionRow>(
          'SELECT * FROM story_saga_sessions WHERE id = $1 AND user_id = $2 LIMIT 1',
          [input.sessionId, userId],
        )
        const sess = sessRows[0]
        if (!sess) return null
        const { frames } = await loadFramesChainPg(db, sess)
        const slice = frames.filter(
          (f) => f.frameIndex >= input.startFrame && f.frameIndex <= input.endFrame,
        )
        if (slice.length < SAGA_LIMITS.clipMinFrames || slice.length > SAGA_LIMITS.clipMaxFrames) {
          return null
        }
        const { rows: creatorRows } = await db.query<{
          id: string | null
          name: string | null
          handle: string | null
        }>('SELECT id, name, handle FROM creators WHERE user_id = $1 LIMIT 1', [userId])
        const actor = creatorRows[0]
        const coverIdx = Math.min(Math.max(0, input.coverFrameIndex), slice.length - 1)
        const { rows } = await db.query<{
          id: string
          author_id: string
          creator_id: string | null
          story_kind: 'catalog' | 'story'
          story_id: string
          title: string
          caption: string
          frames_snapshot: ResolvedSagaFrame[]
          cover_frame_index: number
          is_public: boolean
          hearts_count: number
          views_count: number
          created_at: Date
        }>(
          `INSERT INTO story_frame_clips (
             author_id, creator_id, story_kind, story_id, title, caption,
             frames_snapshot, cover_frame_index, is_public
           ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)
           RETURNING *`,
          [
            userId,
            actor?.id ?? null,
            input.storyKind,
            input.storyId,
            input.title,
            input.caption,
            JSON.stringify(slice),
            coverIdx,
            input.isPublic,
          ],
        )
        const r = rows[0]
        if (!r) return null
        return {
          id: r.id,
          authorId: r.author_id,
          creatorId: r.creator_id,
          authorName: actor?.name ?? 'Player',
          authorHandle: actor?.handle ?? null,
          storyKind: r.story_kind,
          storyId: r.story_id,
          title: r.title,
          caption: r.caption,
          framesSnapshot: r.frames_snapshot,
          coverFrameIndex: r.cover_frame_index,
          isPublic: r.is_public,
          heartsCount: r.hearts_count,
          viewsCount: r.views_count,
          isHearted: false,
          createdAt: r.created_at.toISOString(),
        }
      })
    },

    async listPublicClips(opts) {
      const limit = Math.min(Math.max(1, opts?.limit ?? 24), 48)
      const params: unknown[] = []
      const where: string[] = ['c.is_public = true']
      if (opts?.creatorId) {
        params.push(opts.creatorId)
        where.push(`c.creator_id = $${params.length}`)
      }
      if (opts?.storyId) {
        params.push(opts.storyId)
        where.push(`c.story_id = $${params.length}`)
      }
      params.push(limit)
      const { rows } = await pool.query<{
        id: string
        author_id: string
        creator_id: string | null
        author_name: string | null
        author_handle: string | null
        story_kind: 'catalog' | 'story'
        story_id: string
        title: string
        caption: string
        frames_snapshot: ResolvedSagaFrame[]
        cover_frame_index: number
        is_public: boolean
        hearts_count: number
        views_count: number
        created_at: Date
      }>(
        `SELECT
           c.id, c.author_id, c.creator_id, c.story_kind, c.story_id,
           c.title, c.caption, c.frames_snapshot, c.cover_frame_index,
           c.is_public, c.views_count, c.created_at,
           (SELECT count(*)::int FROM story_frame_clip_hearts h WHERE h.clip_id = c.id) AS hearts_count,
           COALESCE(cr.name, 'Player') AS author_name,
           cr.handle AS author_handle
         FROM story_frame_clips c
         LEFT JOIN creators cr ON cr.id = c.creator_id
         WHERE ${where.join(' AND ')}
         ORDER BY c.created_at DESC
         LIMIT $${params.length}`,
        params,
      )
      let heartedSet = new Set<string>()
      if (opts?.viewerUserId && rows.length > 0) {
        const { rows: hRows } = await pool.query<{ clip_id: string }>(
          'SELECT clip_id FROM story_frame_clip_hearts WHERE user_id = $1 AND clip_id = ANY($2::uuid[])',
          [opts.viewerUserId, rows.map((r) => r.id)],
        )
        heartedSet = new Set(hRows.map((h) => h.clip_id))
      }
      return rows.map((r) => ({
        id: r.id,
        authorId: r.author_id,
        creatorId: r.creator_id,
        authorName: r.author_name ?? 'Player',
        authorHandle: r.author_handle ?? null,
        storyKind: r.story_kind,
        storyId: r.story_id,
        title: r.title,
        caption: r.caption,
        framesSnapshot: r.frames_snapshot,
        coverFrameIndex: r.cover_frame_index,
        isPublic: r.is_public,
        heartsCount: r.hearts_count,
        viewsCount: r.views_count,
        isHearted: heartedSet.has(r.id),
        createdAt: r.created_at.toISOString(),
      }))
    },

    async toggleClipHeart(userId, clipId, hearted) {
      return withUserScope(pool, userId, async (db) => {
        const { rows: exists } = await db.query<{ id: string }>(
          'SELECT id FROM story_frame_clips WHERE id = $1 LIMIT 1',
          [clipId],
        )
        if (!exists[0]) return null
        if (hearted) {
          await db.query(
            `INSERT INTO story_frame_clip_hearts (clip_id, user_id)
             VALUES ($1,$2)
             ON CONFLICT (clip_id, user_id) DO NOTHING`,
            [clipId, userId],
          )
        } else {
          await db.query(
            'DELETE FROM story_frame_clip_hearts WHERE clip_id = $1 AND user_id = $2',
            [clipId, userId],
          )
        }
        const { rows } = await db.query<{ hearts_count: number }>(
          'SELECT count(*)::int AS hearts_count FROM story_frame_clip_hearts WHERE clip_id = $1',
          [clipId],
        )
        return { heartsCount: rows[0]?.hearts_count ?? 0, isHearted: hearted }
      })
    },
  }
}

/** Fast in-memory store for unit tests & guest preview fallback when Postgres pool is absent. */
export function createInMemorySagaStore(): SagaStore {
  const sessions = new Map<
    string,
    { userId: string; storyKind: 'catalog' | 'story'; state: SagaSessionState }
  >()
  const turns = new Map<string, SagaTurnRecord[]>()
  const unlocks = new Map<
    string,
    Map<string, { assetId: string; category: 'character' | 'situation' | 'backdrop' }>
  >()
  const clips = new Map<string, FrameClipItem>()
  const clipHearts = new Map<string, Set<string>>()

  const collectFrames = (sessionId: string, maxFrame?: number) => {
    const chain: Array<{ id: string; maxFrame: number | undefined }> = []
    let curId: string | null | undefined = sessionId
    let cap = maxFrame
    while (curId) {
      const entry = sessions.get(curId)
      if (!entry) break
      chain.push({ id: curId, maxFrame: cap })
      cap = entry.state.forkFrameIndex ?? undefined
      curId = entry.state.parentSessionId
    }
    chain.reverse()
    const frames: ResolvedSagaFrame[] = []
    let lastChoices: SagaChoice[] = []
    for (const link of chain) {
      for (const t of turns.get(link.id) ?? []) {
        for (const f of t.beats) {
          if (link.maxFrame !== undefined && f.frameIndex > link.maxFrame) continue
          frames.push(f)
        }
        lastChoices = t.choices
      }
    }
    return { frames, lastChoices }
  }

  return {
    async getLatestSession(userId, storyId) {
      const found = [...sessions.values()]
        .filter((s) => s.userId === userId && s.state.storyId === storyId)
        .at(-1)
      if (!found) return null
      return { session: found.state, ...collectFrames(found.state.sessionId) }
    },
    async getSession(userId, sessionId) {
      const found = sessions.get(sessionId)
      if (!found || found.userId !== userId) return null
      return { session: found.state, ...collectFrames(sessionId) }
    },
    async createSession(input) {
      if (sessions.size >= 500) {
        const oldest = sessions.keys().next().value
        if (oldest) {
          sessions.delete(oldest)
          turns.delete(oldest)
        }
      }
      const sessionId = randomUUID()
      const state: SagaSessionState = {
        sessionId,
        storyId: input.storyId,
        currentNodeId: input.startNodeId,
        turnsInNode: 0,
        unlockedNodes: [input.startNodeId],
        worldClockMin: input.worldClockMin,
        dayNumber: 1,
        exp: 0,
        rankLabel: 'D',
        affinities: {},
        hudMeters: { ...(input.hudMeters ?? {}) },
        persona: input.persona,
        memoryNote: '',
        modelTier: input.modelTier,
        frameCount: input.forkFrameIndex ?? 0,
        parentSessionId: input.parentSessionId ?? null,
        forkFrameIndex: input.forkFrameIndex ?? null,
      }
      sessions.set(sessionId, { userId: input.userId, storyKind: input.storyKind, state })
      turns.set(sessionId, [])
      return state
    },
    async appendTurn(input) {
      const entry = sessions.get(input.session.sessionId)
      if (!entry || entry.userId !== input.userId) return
      entry.state = input.session
      const list = turns.get(input.session.sessionId) ?? []
      list.push({
        turnIndex: list.length + 1,
        eventNodeId: input.eventNodeId,
        startFrame: input.frames[0]?.frameIndex ?? input.session.frameCount,
        endFrame: input.frames.at(-1)?.frameIndex ?? input.session.frameCount,
        playerInput: input.playerInput,
        beats: input.frames,
        choices: input.choices,
      })
      turns.set(input.session.sessionId, list)
    },
    async forkSession(userId, sessionId, frameIndex) {
      const parent = sessions.get(sessionId)
      if (!parent || parent.userId !== userId) return null
      const { frames } = collectFrames(sessionId, frameIndex)
      if (frames.length === 0) return null
      const newId = randomUUID()
      const pivot = frames.at(-1)
      if (!pivot) return null
      const state: SagaSessionState = {
        ...parent.state,
        sessionId: newId,
        parentSessionId: sessionId,
        forkFrameIndex: frameIndex,
        currentNodeId: pivot.eventNodeId,
        turnsInNode: 0,
        unlockedNodes: [...new Set(frames.map((f) => f.eventNodeId))],
        frameCount: frames.length,
      }
      sessions.set(newId, { userId, storyKind: parent.storyKind, state })
      turns.set(newId, [])
      return { session: state, frames }
    },
    async recordMediaUnlocks(userId, storyId, items) {
      const key = `${userId}:${storyId}`
      const map = unlocks.get(key) ?? new Map()
      for (const item of items) map.set(item.assetId, item)
      unlocks.set(key, map)
      return map.size
    },
    async listMediaUnlocks(userId, storyId) {
      return [...(unlocks.get(`${userId}:${storyId}`)?.values() ?? [])]
    },
    async createFrameClip(userId, input) {
      const entry = sessions.get(input.sessionId)
      if (!entry || entry.userId !== userId) return null
      const { frames } = collectFrames(input.sessionId)
      const slice = frames.filter(
        (f) => f.frameIndex >= input.startFrame && f.frameIndex <= input.endFrame,
      )
      if (slice.length < SAGA_LIMITS.clipMinFrames || slice.length > SAGA_LIMITS.clipMaxFrames) {
        return null
      }
      const clip: FrameClipItem = {
        id: randomUUID(),
        authorId: userId,
        creatorId: null,
        authorName: 'Player',
        authorHandle: null,
        storyKind: input.storyKind,
        storyId: input.storyId,
        title: input.title,
        caption: input.caption,
        framesSnapshot: slice,
        coverFrameIndex: Math.min(Math.max(0, input.coverFrameIndex), slice.length - 1),
        isPublic: input.isPublic,
        heartsCount: 0,
        viewsCount: 0,
        isHearted: false,
        createdAt: new Date().toISOString(),
      }
      clips.set(clip.id, clip)
      return clip
    },
    async listPublicClips(opts) {
      const all = [...clips.values()]
        .filter((c) => c.isPublic)
        .filter((c) => (!opts?.creatorId ? true : c.creatorId === opts.creatorId))
        .filter((c) => (!opts?.storyId ? true : c.storyId === opts.storyId))
        .reverse()
      return all.slice(0, opts?.limit ?? 24).map((c) => ({
        ...c,
        isHearted: opts?.viewerUserId
          ? (clipHearts.get(c.id)?.has(opts.viewerUserId) ?? false)
          : false,
      }))
    },
    async toggleClipHeart(userId, clipId, hearted) {
      const clip = clips.get(clipId)
      if (!clip) return null
      const set = clipHearts.get(clipId) ?? new Set<string>()
      if (hearted) set.add(userId)
      else set.delete(userId)
      clipHearts.set(clipId, set)
      clip.heartsCount = set.size
      return { heartsCount: clip.heartsCount, isHearted: hearted }
    },
  }
}
