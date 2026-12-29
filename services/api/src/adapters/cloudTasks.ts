import type { Logger } from '../lib/logger.ts'

export interface CloudTasksTickConfig {
  gcpProjectId: string
  location: string
  queue: string
  workerTickUrl: string
  serviceAccountEmail: string
  logger?: Pick<Logger, 'info' | 'warn'>
  fetchFn?: typeof fetch
  getAccessToken?: () => Promise<string>
}

const METADATA_CLOUD_PLATFORM_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/cloud-platform'

let cachedCloudToken: { value: string; expiresAtMs: number } | null = null

export function resetCloudPlatformTokenCache(): void {
  cachedCloudToken = null
}

export async function fetchCloudPlatformToken(
  fetchFn: typeof fetch = fetch,
  nowMs = Date.now(),
): Promise<string> {
  if (cachedCloudToken && nowMs < cachedCloudToken.expiresAtMs) {
    return cachedCloudToken.value
  }
  const res = await fetchFn(METADATA_CLOUD_PLATFORM_TOKEN_URL, {
    headers: { 'Metadata-Flavor': 'Google' },
    signal: AbortSignal.timeout(2_500),
  })
  if (!res.ok) {
    await res.text().catch(() => '')
    throw new Error(`metadata cloud-platform token failed with status ${res.status}`)
  }
  const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown }
  if (typeof body.access_token !== 'string' || !body.access_token.trim()) {
    throw new Error('metadata token response missing access_token')
  }
  const ttlSec =
    typeof body.expires_in === 'number' && Number.isFinite(body.expires_in) ? body.expires_in : 300
  const safeTtlMs = Math.max(0, (ttlSec - 60) * 1_000)
  if (safeTtlMs > 0) {
    cachedCloudToken = { value: body.access_token, expiresAtMs: nowMs + safeTtlMs }
  }
  return body.access_token
}

/**
 * Schedules a deduplicated Cloud Tasks HTTP OIDC callback to `ep-worker-http /tasks/tick`
 * at exact `deadlineMs` so scale-to-zero Cloud Run production rooms auto-advance without
 * an always-on polling worker pool.
 */
export async function scheduleFsmDeadlineTick(
  roomCode: string,
  deadlineMs: number,
  cfg: CloudTasksTickConfig,
): Promise<{ scheduled: boolean; deduplicated?: boolean; error?: string }> {
  if (!Number.isFinite(deadlineMs) || deadlineMs <= 0) {
    return { scheduled: false }
  }
  const fetchFn = cfg.fetchFn ?? fetch
  const safeCode = roomCode.replace(/[^A-Z0-9]/gi, '').toUpperCase()
  const roundedSec = Math.ceil(deadlineMs / 1000)
  const taskId = `tick-${safeCode}-${roundedSec}`
  const parent = `projects/${encodeURIComponent(cfg.gcpProjectId)}/locations/${encodeURIComponent(cfg.location)}/queues/${encodeURIComponent(cfg.queue)}`
  const endpoint = `https://cloudtasks.googleapis.com/v2/${parent}/tasks`

  // Add a 1s floor buffer so Cloud Tasks delivers right after the Redis ZSET score expires
  const scheduleEpochMs = Math.max(Date.now() + 1_000, deadlineMs + 250)
  const scheduleTime = new Date(scheduleEpochMs).toISOString()

  try {
    const token = cfg.getAccessToken
      ? await cfg.getAccessToken()
      : await fetchCloudPlatformToken(fetchFn)

    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        task: {
          name: `${parent}/tasks/${taskId}`,
          scheduleTime,
          httpRequest: {
            httpMethod: 'POST',
            url: cfg.workerTickUrl,
            headers: { 'Content-Type': 'application/json' },
            body: Buffer.from(JSON.stringify({ roomCode: safeCode, deadlineMs })).toString(
              'base64',
            ),
            oidcToken: {
              serviceAccountEmail: cfg.serviceAccountEmail,
              audience: new URL(cfg.workerTickUrl).origin,
            },
          },
        },
      }),
      signal: AbortSignal.timeout(3_000),
    })

    // 409 ALREADY_EXISTS means this exact room/deadline tick is already queued (idempotent)
    if (res.status === 409) {
      return { scheduled: true, deduplicated: true }
    }
    if (!res.ok) {
      await res.text().catch(() => '')
      const error = `cloud tasks schedule failed with status ${res.status}`
      cfg.logger?.warn({ roomCode: safeCode, deadlineMs, status: res.status }, error)
      return { scheduled: false, error }
    }
    return { scheduled: true }
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    cfg.logger?.warn(
      { roomCode: safeCode, deadlineMs, err: error },
      'cloud tasks fsm tick schedule failed',
    )
    return { scheduled: false, error }
  }
}
