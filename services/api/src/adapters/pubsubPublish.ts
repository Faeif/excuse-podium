import { z } from 'zod'
import type { Logger } from '../lib/logger.ts'

// Mirrors services/ops-fn/src/ops_fn/handler.py GameEndedEvent
export const GameEndedPayload = z.object({
  room_code: z.string().trim().min(4).max(8),
  stage_id: z.string().trim().min(1).max(64),
  winner_name: z.string().trim().min(1).max(32),
  winner_score: z.number().finite().min(0).max(10),
  player_count: z.number().int().min(1).max(500),
  estimated_cost_usd: z.number().finite().min(0).default(0),
})

export type GameEndedPayload = z.infer<typeof GameEndedPayload>

export type PublishResult =
  | { mode: 'log'; published: false; messageId: null }
  | { mode: 'pubsub'; published: true; messageId: string | null }

export type PublishGameEndedOptions = {
  gcpProjectId?: string
  topic?: string
  logger?: Pick<Logger, 'info'>
  fetchFn?: typeof fetch
  getAccessToken?: () => Promise<string>
}

const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token'

export function encodeGameEndedData(input: GameEndedPayload): {
  parsed: GameEndedPayload
  dataBase64: string
} {
  const parsed = GameEndedPayload.parse(input)
  const dataBase64 = Buffer.from(JSON.stringify(parsed), 'utf8').toString('base64')
  return { parsed, dataBase64 }
}

async function fetchMetadataAccessToken(fetchFn: typeof fetch): Promise<string> {
  const res = await fetchFn(METADATA_TOKEN_URL, {
    headers: { 'Metadata-Flavor': 'Google' },
    signal: AbortSignal.timeout(2_500),
  })
  if (!res.ok) {
    throw new Error(`metadata token request failed with status ${res.status}`)
  }
  const body = (await res.json()) as { access_token?: unknown }
  if (typeof body.access_token !== 'string' || !body.access_token.trim()) {
    throw new Error('metadata token response missing access_token')
  }
  return body.access_token
}

export async function publishGameEnded(
  input: GameEndedPayload,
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
  const token = opts.getAccessToken
    ? await opts.getAccessToken()
    : await fetchMetadataAccessToken(fetchFn)

  const endpoint = `https://pubsub.googleapis.com/v1/projects/${encodeURIComponent(project)}/topics/${encodeURIComponent(topic)}:publish`
  const res = await fetchFn(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [
        { data: dataBase64, attributes: { event: 'game.ended', roomCode: parsed.room_code } },
      ],
    }),
    signal: AbortSignal.timeout(4_000),
  })

  if (!res.ok) {
    throw new Error(`pubsub publish failed for topic ${topic} with status ${res.status}`)
  }
  const body = (await res.json()) as { messageIds?: unknown }
  const firstId =
    Array.isArray(body.messageIds) && typeof body.messageIds[0] === 'string'
      ? body.messageIds[0]
      : null
  return { mode: 'pubsub', published: true, messageId: firstId }
}
