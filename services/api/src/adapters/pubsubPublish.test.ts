import { describe, expect, test, vi } from 'vitest'
import { encodeGameEndedData, publishGameEnded } from './pubsubPublish.ts'

const validPayload = {
  room_code: 'R301',
  stage_id: 'classroom-r301',
  winner_name: 'NongSom',
  winner_score: 8.75,
  player_count: 12,
  estimated_cost_usd: 0.0123,
}

describe('pubsubPublish (game.ended)', () => {
  test('validates boundary constraints and encodes base64 JSON matching ops-fn', () => {
    const encoded = encodeGameEndedData(validPayload)
    const decoded = JSON.parse(Buffer.from(encoded.dataBase64, 'base64').toString('utf8'))
    expect(decoded).toEqual(validPayload)

    expect(() => encodeGameEndedData({ ...validPayload, room_code: 'AB' })).toThrow()
    expect(() => encodeGameEndedData({ ...validPayload, winner_score: 10.1 })).toThrow()
    expect(() => encodeGameEndedData({ ...validPayload, player_count: 0 })).toThrow()
    expect(() => encodeGameEndedData({ ...validPayload, estimated_cost_usd: -0.01 })).toThrow()
  })

  test('logs locally without calling fetch when GCP_PROJECT_ID is unset', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    const info = vi.fn()
    const res = await publishGameEnded(validPayload, {
      logger: { info },
      fetchFn,
    })
    expect(res).toEqual({ mode: 'log', published: false, messageId: null })
    expect(fetchFn).not.toHaveBeenCalled()
    expect(info).toHaveBeenCalledOnce()
  })

  test('publishes formatted Pub/Sub message with Bearer token and propagates HTTP errors', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(JSON.stringify({ messageIds: ['msg-123'] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )

    const res = await publishGameEnded(validPayload, {
      gcpProjectId: 'demo-proj',
      fetchFn,
      getAccessToken: async () => 'tok-test',
    })

    expect(res).toEqual({ mode: 'pubsub', published: true, messageId: 'msg-123' })
    const call = fetchFn.mock.calls[0]
    expect(call).toBeDefined()
    const [url, init] = call ?? []
    expect(url).toBe(
      'https://pubsub.googleapis.com/v1/projects/demo-proj/topics/game-ended:publish',
    )
    expect((init?.headers as Record<string, string> | undefined)?.Authorization).toBe(
      'Bearer tok-test',
    )
    const body = JSON.parse(String(init?.body ?? '')) as {
      messages: Array<{ data: string; attributes: Record<string, string> }>
    }
    expect(body.messages[0]?.attributes).toEqual({ event: 'game.ended', roomCode: 'R301' })
    expect(
      JSON.parse(Buffer.from(body.messages[0]?.data ?? '', 'base64').toString('utf8')),
    ).toEqual(validPayload)

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }))
    await expect(
      publishGameEnded(validPayload, {
        gcpProjectId: 'demo-proj',
        fetchFn: failingFetch,
        getAccessToken: async () => 'tok-test',
      }),
    ).rejects.toThrow('status 403')
  })
})
