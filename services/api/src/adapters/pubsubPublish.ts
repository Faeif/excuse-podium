import { RoomCode, Slug, TurnRequest } from '@ep/contracts'
import { z } from 'zod'
import type { Logger } from '../lib/logger.ts'

// Mirrors services/ops-fn/src/ops_fn/handler.py GameEndedEvent (0..10 display score scale)
export const GameEndedPayload = z
  .object({
    room_code: RoomCode,
    stage_id: Slug,
    winner_name: z.string().trim().min(1).max(32),
    winner_score: z.number().finite().min(0).max(10),
    player_count: z.number().int().min(1).max(500),
    estimated_cost_usd: z.number().finite().min(0).default(0),
  })
  .strict()

export type GameEndedPayloadInput = z.input<typeof GameEndedPayload>
export type GameEndedPayload = z.infer<typeof GameEndedPayload>

export type PublishResult =
  | { mode: 'log'; published: false; messageId: null }
  | { mode: 'pubsub'; published: true; messageId: string | null }
  | { mode: 'pubsub'; published: false; messageId: null; error: string }

export type PublishGameEndedOptions = {
  gcpProjectId?: string
  topic?: string
  matchId?: string
  eventId?: string
  logger?: Pick<Logger, 'info' | 'warn'>
  fetchFn?: typeof fetch
  getAccessToken?: () => Promise<string>
}

const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/pubsub,https://www.googleapis.com/auth/devstorage.read_write'

let cachedToken: { value: string; expiresAtMs: number } | null = null

export function resetMetadataTokenCache(): void {
  cachedToken = null
}

/** Convert canonical 0..100 integer match score (or legacy 0..1000) to 0..10 display scale for ops-fn Discord summary. */
export function scoreToTenScale(score: number): number {
  const clamped = Math.max(0, Math.min(1000, score))
  const scaled = clamped <= 100 ? clamped / 10 : clamped / 100
  return Number(scaled.toFixed(2))
}

export function encodeGameEndedData(input: GameEndedPayloadInput): {
  parsed: GameEndedPayload
  dataBase64: string
} {
  const parsed = GameEndedPayload.parse(input)
  const dataBase64 = Buffer.from(JSON.stringify(parsed), 'utf8').toString('base64')
  return { parsed, dataBase64 }
}

export async function fetchMetadataAccessToken(
  fetchFn: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<string> {
  if (cachedToken && nowMs < cachedToken.expiresAtMs) {
    return cachedToken.value
  }
  const res = await fetchFn(METADATA_TOKEN_URL, {
    headers: { 'Metadata-Flavor': 'Google' },
    signal: AbortSignal.timeout(2_500),
  })
  if (!res.ok) {
    await res.text().catch(() => '')
    throw new Error(`metadata token request failed with status ${res.status}`)
  }
  const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown }
  if (typeof body.access_token !== 'string' || !body.access_token.trim()) {
    throw new Error('metadata token response missing access_token')
  }
  const ttlSec =
    typeof body.expires_in === 'number' && Number.isFinite(body.expires_in) ? body.expires_in : 300
  const safeTtlMs = Math.max(0, (ttlSec - 60) * 1_000)
  if (safeTtlMs > 0) {
    cachedToken = { value: body.access_token, expiresAtMs: nowMs + safeTtlMs }
  }
  return body.access_token
}

export async function publishGameEnded(
  input: GameEndedPayloadInput,
  opts: PublishGameEndedOptions = {},
): Promise<PublishResult> {
  const { parsed, dataBase64 } = encodeGameEndedData(input)
  const topic = opts.topic?.trim() || 'game-ended'
  const project = opts.gcpProjectId?.trim()

  if (!project) {
    opts.logger?.info(
      { roomCode: parsed.room_code, stageId: parsed.stage_id, topic, mode: 'log' },
      'game.ended event logged locally (GCP_PROJECT_ID unset)',
    )
    return { mode: 'log', published: false, messageId: null }
  }

  const fetchFn = opts.fetchFn ?? fetch
  const attributes: Record<string, string> = {
    event: 'game.ended',
    roomCode: parsed.room_code,
  }
  if (opts.matchId?.trim()) attributes.matchId = opts.matchId.trim()
  if (opts.eventId?.trim()) attributes.eventId = opts.eventId.trim()

  try {
    const token = opts.getAccessToken
      ? await opts.getAccessToken()
      : await fetchMetadataAccessToken(fetchFn)

    const endpoint = `https://pubsub.googleapis.com/v1/projects/${encodeURIComponent(project)}/topics/${encodeURIComponent(topic)}:publish`
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ data: dataBase64, attributes }],
      }),
      signal: AbortSignal.timeout(4_000),
    })

    if (!res.ok) {
      await res.text().catch(() => '')
      const error = `pubsub publish failed for topic ${topic} with status ${res.status}`
      opts.logger?.warn(
        { roomCode: parsed.room_code, stageId: parsed.stage_id, topic, status: res.status },
        error,
      )
      return { mode: 'pubsub', published: false, messageId: null, error }
    }

    const body = (await res.json()) as { messageIds?: unknown }
    const firstId =
      Array.isArray(body.messageIds) && typeof body.messageIds[0] === 'string'
        ? body.messageIds[0]
        : null
    return { mode: 'pubsub', published: true, messageId: firstId }
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    opts.logger?.warn(
      { roomCode: parsed.room_code, stageId: parsed.stage_id, topic, err: error },
      'game.ended Pub/Sub publish failed; continuing gameplay',
    )
    return { mode: 'pubsub', published: false, messageId: null, error }
  }
}

export type PublishTurnOptions = {
  gcpProjectId?: string
  topic?: string
  logger?: Pick<Logger, 'info' | 'warn'>
  fetchFn?: typeof fetch
  getAccessToken?: () => Promise<string>
}

/** Publish a validated TurnRequest to Cloud Pub/Sub for serverless 0..20 ep-worker-http auto-scaling. */
export async function publishTurnRequest(
  request: TurnRequest,
  opts: PublishTurnOptions = {},
): Promise<PublishResult> {
  const valid = TurnRequest.parse(request)
  const topic = opts.topic?.trim()
  const project = opts.gcpProjectId?.trim()

  if (!project || !topic) {
    return { mode: 'log', published: false, messageId: null }
  }

  const dataBase64 = Buffer.from(JSON.stringify(valid), 'utf8').toString('base64')
  const fetchFn = opts.fetchFn ?? fetch
  const attributes: Record<string, string> = {
    event: 'turn.requested',
    roomCode: valid.roomCode,
    turnId: valid.turnId,
  }

  try {
    const token = opts.getAccessToken
      ? await opts.getAccessToken()
      : await fetchMetadataAccessToken(fetchFn)

    const endpoint = `https://pubsub.googleapis.com/v1/projects/${encodeURIComponent(project)}/topics/${encodeURIComponent(topic)}:publish`
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ data: dataBase64, attributes }],
      }),
      signal: AbortSignal.timeout(4_000),
    })

    if (!res.ok) {
      await res.text().catch(() => '')
      const error = `pubsub turn publish failed for topic ${topic} with status ${res.status}`
      opts.logger?.warn(
        { roomCode: valid.roomCode, turnId: valid.turnId, topic, status: res.status },
        error,
      )
      return { mode: 'pubsub', published: false, messageId: null, error }
    }

    const body = (await res.json()) as { messageIds?: unknown }
    const firstId =
      Array.isArray(body.messageIds) && typeof body.messageIds[0] === 'string'
        ? body.messageIds[0]
        : null
    return { mode: 'pubsub', published: true, messageId: firstId }
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    opts.logger?.warn(
      { roomCode: valid.roomCode, turnId: valid.turnId, topic, err: error },
      'turn Pub/Sub publish failed; caller should fall back to Redis queue',
    )
    return { mode: 'pubsub', published: false, messageId: null, error }
  }
}
