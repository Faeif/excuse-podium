import { describe, expect, it } from 'vitest'
import { MegaRoomAudiencePlane } from '../src/adapters/audiencePlane.ts'
import {
  enqueueOutboxEvent,
  MAX_OUTBOX_ATTEMPTS,
  relayPendingOutboxEvents,
} from '../src/adapters/outbox.ts'
import { RoomShardRouter, resolveShardIndex } from '../src/adapters/roomShardRouter.ts'
import { computeHlsSseDelayMs, resolveLiveAudioTransport } from '../src/domain/discordStage.ts'

describe('PR 11 & PR 12: Mega-Room, Cell Sharding, Discord-Stage LL-HLS & Outbox', () => {
  it('routes room codes deterministically across Redis cells', () => {
    const router = new RoomShardRouter(['cell-0', 'cell-1', 'cell-2', 'cell-3'])
    const shard = router.forRoom('R327')
    expect(router.forRoom('r327')).toBe(shard)
    expect(resolveShardIndex('R327', 1)).toBe(0)
    expect(router.shardCount).toBe(4)
  })

  it('tracks audience via HyperLogLog and aggregates votes without touching room JSON', async () => {
    const hll = new Set<string>()
    const hash = new Map<string, number>()
    const fakeRedis = {
      async pfadd(_key: string, ...items: string[]) {
        for (const item of items) hll.add(item)
        return 1
      },
      async pfcount() {
        return hll.size
      },
      async hincrby(_key: string, field: string, inc: number) {
        const next = (hash.get(field) ?? 0) + inc
        hash.set(field, next)
        return next
      },
      async hgetall() {
        return Object.fromEntries([...hash.entries()].map(([k, v]) => [k, String(v)]))
      },
      async expire() {
        return 1
      },
    }

    const plane = new MegaRoomAudiencePlane(fakeRedis as never)
    expect(await plane.trackViewer('R327', 'viewer-1')).toBe(1)
    expect(await plane.trackViewer('R327', 'viewer-1')).toBe(1)
    expect(await plane.trackViewer('R327', 'viewer-2')).toBe(2)

    await plane.recordAudienceVote('R327', 1, 1, 'saved')
    await plane.recordAudienceVote('R327', 1, 1, 'saved')
    const tally = await plane.recordAudienceVote('R327', 1, 1, 'cap')
    expect(tally).toEqual({ saved: 2, cap: 1 })
  })

  it('routes speakers to WebRTC and overflow listeners to LL-HLS with A/V sync clamping', () => {
    const speaker = resolveLiveAudioTransport({
      roomCode: 'R327',
      participantCount: 250,
      isSpeaker: true,
      livekitUrl: 'wss://lk.example',
      livekitToken: 'tok-speaker',
      hlsBaseUrl: 'https://cdn.example',
    })
    expect(speaker.transport).toBe('webrtc')

    const listenerSmall = resolveLiveAudioTransport({
      roomCode: 'R327',
      participantCount: 30,
      isSpeaker: false,
      livekitUrl: 'wss://lk.example',
      livekitToken: 'tok-listener',
      hlsBaseUrl: 'https://cdn.example',
    })
    expect(listenerSmall.transport).toBe('webrtc')

    const listenerLarge = resolveLiveAudioTransport({
      roomCode: 'R327',
      participantCount: 120,
      isSpeaker: false,
      livekitUrl: 'wss://lk.example',
      livekitToken: 'tok-listener',
      hlsBaseUrl: 'https://cdn.example',
    })
    expect(listenerLarge).toEqual({
      transport: 'hls',
      hlsUrl: 'https://cdn.example/hls/R327/index.m3u8',
      recommendedSyncDelayMs: 2500,
      reason: 'audience_overflow',
    })

    expect(computeHlsSseDelayMs(10_000, 7_200)).toBe(2_800)
    expect(computeHlsSseDelayMs(10_000, 1_000)).toBe(6_000)
    expect(computeHlsSseDelayMs(10_000, 12_000)).toBe(0)
  })

  it('enqueues and relays outbox events with retry and dead-letter handling', async () => {
    const queries: string[] = []
    const client = {
      async query(sql: string) {
        queries.push(sql)
        if (sql.includes('SELECT id, topic')) {
          return {
            rows: [
              { id: 'ev-ok', topic: 'ops-alerts', payload: { ok: true }, attempts: 0 },
              {
                id: 'ev-dlq',
                topic: 'ops-alerts',
                payload: { bad: true },
                attempts: MAX_OUTBOX_ATTEMPTS - 1,
              },
            ],
            rowCount: 2,
          }
        }
        return { rows: [], rowCount: 1 }
      },
      release() {},
    }

    const inserted = await enqueueOutboxEvent(client as never, {
      topic: 'ops-alerts',
      dedupeKey: 'k1',
      payload: { a: 1 },
    })
    expect(inserted).toBe(true)

    const summary = await relayPendingOutboxEvents(
      { connect: async () => client as never },
      async (row) => {
        if (row.id === 'ev-dlq') throw new Error('upstream 503')
      },
    )
    expect(summary).toEqual({ claimed: 2, published: 1, retried: 0, deadLettered: 1 })
    expect(queries.some((q) => q.includes('FOR UPDATE SKIP LOCKED'))).toBe(true)
    expect(queries.some((q) => q.includes("status = 'dead_letter'"))).toBe(true)
  })
})
