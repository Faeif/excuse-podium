import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  encodeGameEndedData,
  fetchMetadataAccessToken,
  publishGameEnded,
  resetMetadataTokenCache,
  scoreToTenScale,
} from './pubsubPublish.ts'

const validPayload = {
  room_code: 'R327',
  stage_id: 'classroom-r301',
  winner_name: 'NongSom',
  winner_score: 8.75,
  player_count: 12,
  estimated_cost_usd: 0.0123,
}

afterEach(() => {
  resetMetadataTokenCache()
})

describe('pubsubPublish (game.ended)', () => {
  test('validates strict RoomCode/Slug boundary constraints and encodes base64 JSON', () => {
    const encoded = encodeGameEndedData(validPayload)
    const decoded = JSON.parse(Buffer.from(encoded.dataBase64, 'base64').toString('utf8'))
    expect(decoded).toEqual(validPayload)

    // Optional estimated_cost_usd defaults to 0
    const { estimated_cost_usd: _, ...withoutCost } = validPayload
    expect(encodeGameEndedData(withoutCost).parsed.estimated_cost_usd).toBe(0)

    expect(scoreToTenScale(1000)).toBe(10)
    expect(scoreToTenScale(875)).toBe(8.75)
    expect(scoreToTenScale(-5)).toBe(0)

    expect(() => encodeGameEndedData({ ...validPayload, room_code: 'R301' })).toThrow()
    expect(() => encodeGameEndedData({ ...validPayload, stage_id: 'bad`stage' })).toThrow()
    expect(() => encodeGameEndedData({ ...validPayload, winner_score: 10.1 })).toThrow()
    expect(() => encodeGameEndedData({ ...validPayload, player_count: 0 })).toThrow()
    expect(() => encodeGameEndedData({ ...validPayload, estimated_cost_usd: -0.01 })).toThrow()
  })

  test('logs locally without calling fetch when GCP_PROJECT_ID is unset', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    const info = vi.fn()
    const warn = vi.fn()
    const res = await publishGameEnded(validPayload, {
      logger: { info, warn },
      fetchFn,
    })
    expect(res).toEqual({ mode: 'log', published: false, messageId: null })
    expect(fetchFn).not.toHaveBeenCalled()
    expect(info).toHaveBeenCalledOnce()
    expect(warn).not.toHaveBeenCalled()
  })

  test('fetches and caches Cloud Run metadata access token with Metadata-Flavor header', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: 'meta-tok-1', expires_in: 300 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )

    const t1 = await fetchMetadataAccessToken(fetchFn, 1_000)
    const t2 = await fetchMetadataAccessToken(fetchFn, 100_000)
    expect(t1).toBe('meta-tok-1')
    expect(t2).toBe('meta-tok-1')
    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(String(url)).toContain('scopes=https://www.googleapis.com/auth/pubsub')
    expect(init?.headers).toEqual({ 'Metadata-Flavor': 'Google' })
  })

  test('publishes formatted Pub/Sub message with deduplication attributes and never throws on errors', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ messageIds: ['msg-123'] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }))
      .mockRejectedValueOnce(new Error('network timeout'))

    const info = vi.fn()
    const warn = vi.fn()

    const ok = await publishGameEnded(validPayload, {
      gcpProjectId: 'demo-proj',
      matchId: 'match-1',
      eventId: 'evt-1',
      logger: { info, warn },
      fetchFn,
      getAccessToken: async () => 'tok-test',
    })
    expect(ok).toEqual({ mode: 'pubsub', published: true, messageId: 'msg-123' })
    const body = JSON.parse(String(fetchFn.mock.calls[0]?.[1]?.body))
    expect(body.messages[0].attributes).toEqual({
      event: 'game.ended',
      roomCode: 'R327',
      matchId: 'match-1',
      eventId: 'evt-1',
    })

    // Non-2xx returns structured error without crashing gameplay
    const forbidden = await publishGameEnded(validPayload, {
      gcpProjectId: 'demo-proj',
      logger: { info, warn },
      fetchFn,
      getAccessToken: async () => 'tok-test',
    })
    expect(forbidden).toEqual({
      mode: 'pubsub',
      published: false,
      messageId: null,
      error: 'pubsub publish failed for topic game-ended with status 403',
    })

    // Transport/timeout failures degrade gracefully without throwing
    const netErr = await publishGameEnded(validPayload, {
      gcpProjectId: 'demo-proj',
      logger: { info, warn },
      fetchFn,
      getAccessToken: async () => 'tok-test',
    })
    expect(netErr).toEqual({
      mode: 'pubsub',
      published: false,
      messageId: null,
      error: 'network timeout',
    })
    expect(warn).toHaveBeenCalledTimes(2)
  })
})
