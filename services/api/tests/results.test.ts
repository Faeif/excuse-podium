import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GameRules, type RoomSnapshot } from '@ep/contracts'
import { Hono } from 'hono'
import { Pool } from 'pg'
import { describe, expect, it, vi } from 'vitest'
import { withUserScope } from '../src/adapters/postgres.ts'
import type { RedisRoomStore } from '../src/adapters/pubsub.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { AppError } from '../src/lib/errors.ts'
import {
  buildRankedResults,
  persistMatchResults,
  registerResultsRoutes,
} from '../src/routes/results.ts'

const RULES = GameRules.parse(
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL('../../../packages/scenarios/rules.json', import.meta.url)),
      'utf8',
    ),
  ),
)

function sampleSnapshot(): RoomSnapshot {
  return {
    code: 'R327',
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase: 'RESULTS',
    seq: 42,
    serverNow: Date.now(),
    phaseEndsAt: null,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
      { id: 'p-1', seat: 1, role: 'defendant', displayName: 'บอส', connected: true },
      { id: 'p-2', seat: 2, role: 'defendant', displayName: 'มายด์', connected: true },
      { id: 'p-3', seat: 3, role: 'jury', displayName: 'ลูกขุน', connected: true },
    ],
    activeDefendantSeat: null,
    readyPlayerIds: [],
    sabotageRound: 1,
    challengeRound: 1,
    challengeSelections: [],
    recordingSeats: [],
    recordingWindow: null,
    believabilityPole: 30,
    sabotageCards: [],
    scores: [
      {
        playerId: 'p-1',
        aiScore: 720,
        crowdScore: 80,
        totalScore: 800,
        mysteryHidden: false,
        titles: [],
      },
      {
        playerId: 'p-2',
        aiScore: 850,
        crowdScore: 60,
        totalScore: 910,
        mysteryHidden: false,
        titles: [],
      },
    ],
    episodeRun: null,
    rules: RULES,
  }
}

describe('OPS-03 match results persistence, pubsub & host kick routes', () => {
  it('ranks players descending by totalScore and emits game.ended payload', async () => {
    const snap = sampleSnapshot()
    const ranked = buildRankedResults(snap)
    expect(ranked[0]).toMatchObject({ playerId: 'p-2', rank: 1, totalScore: 910 })
    expect(ranked[1]).toMatchObject({ playerId: 'p-1', rank: 2, totalScore: 800 })

    const fetchFn = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ messageIds: ['msg-ops03-1'] }), { status: 200 }),
      )
    const summary = await persistMatchResults({
      snapshot: snap,
      hostUserId: 'host-1',
      gcpProjectId: 'ep-test-proj',
      fetchFn,
      getAccessToken: async () => 'fake-gcp-token',
    })
    expect(summary.winnerName).toBe('มายด์')
    expect(summary.winnerScore).toBe(910)
    expect(summary.pubsub).toEqual({
      mode: 'pubsub',
      published: true,
      messageId: 'msg-ops03-1',
    })
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('handles GET /results, POST /results/commit, and POST /kick for room host', async () => {
    const snap = sampleSnapshot()
    const kicked: string[] = []
    const store = {
      getSnapshot: vi.fn().mockResolvedValue(snap),
      kickPlayer: vi.fn(async (_code: string, playerId: string) => {
        kicked.push(playerId)
      }),
      commitTransition: vi.fn().mockResolvedValue({
        status: 'ok',
        snapshot: { ...snap, seq: snap.seq + 1 },
        event: {
          type: 'player.left',
          roomCode: 'R327',
          seq: snap.seq + 1,
          serverNow: Date.now(),
          playerId: 'p-1',
          reason: 'kicked',
        },
      }),
    } as unknown as RedisRoomStore

    const app = new Hono<{ Variables: { requestId: string } }>()
    app.onError((err, c) =>
      err instanceof AppError
        ? c.json({ error: err.code }, err.status)
        : c.json({ error: 'INTERNAL_ERROR' }, 500),
    )
    registerResultsRoutes(app, {
      store,
      roomTokenSecret: 'secret-key',
      getHostSession: async () => ({ userId: 'host-1' }),
    })

    const resGet = await app.request('/api/rooms/R327/results')
    expect(resGet.status).toBe(200)
    const body = (await resGet.json()) as { rankings: Array<{ playerId: string }> }
    expect(body.rankings[0]?.playerId).toBe('p-2')

    const resCommit = await app.request('/api/rooms/R327/results/commit', { method: 'POST' })
    expect(resCommit.status).toBe(200)

    const resKick = await app.request('/api/rooms/R327/kick', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerId: 'p-1' }),
    })
    expect(resKick.status).toBe(200)
    expect(kicked).toEqual(['p-1'])
  })
})

const dbUrl = process.env.TEST_DATABASE_URL
const localDb = dbUrl && ['127.0.0.1', 'localhost'].includes(new URL(dbUrl).hostname)

it.skipIf(!localDb)(
  'records every match but only unlocks distinct story endings for the host',
  async () => {
    const pool = new Pool({ connectionString: dbUrl, max: 5 })
    const hostUserId = randomUUID()
    const snapshot = sampleSnapshot()
    const host = snapshot.players.find((player) => player.role === 'host')
    if (!host) throw new Error('missing test host')
    host.id = hostUserId
    try {
      await runMigrations(pool)
      for (const ending of [null, 'ending-a', 'ending-b', 'ending-a']) {
        snapshot.episodeRun = storyEnding(ending)
        await persistMatchResults({ pool, snapshot, hostUserId, idempotencyKey: randomUUID() })
      }
      await withUserScope(pool, hostUserId, async (db) => {
        const matches = await db.query('SELECT id FROM matches WHERE host_user_id=$1', [hostUserId])
        expect(matches.rows).toHaveLength(4)
        const unlocked = await db.query(
          'SELECT ending_key FROM ending_unlocks WHERE user_id=$1 ORDER BY ending_key',
          [hostUserId],
        )
        expect(unlocked.rows.map((row) => row.ending_key)).toEqual(['ending-a', 'ending-b'])
      })
    } finally {
      await withUserScope(pool, hostUserId, async (db) => {
        await db.query('DELETE FROM ending_unlocks WHERE user_id=$1', [hostUserId])
        await db.query('DELETE FROM matches WHERE host_user_id=$1', [hostUserId])
      })
      await pool.end()
    }
  },
)

function storyEnding(ending: string | null): RoomSnapshot['episodeRun'] {
  return ending
    ? {
        episodeId: 'test-story',
        currentBlockId: ending,
        currentBlockKind: 'ending',
        visitedBlockIds: ['intro', ending],
        unlockedEndingId: ending,
        carryOver: { items: [], memoryQuotes: [], secretsUnlocked: [], meters: {} },
      }
    : null
}
