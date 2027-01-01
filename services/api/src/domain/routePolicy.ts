export type PolicyTier =
  | 'health'
  | 'public_read'
  | 'auth_read'
  | 'write'
  | 'expensive'
  | 'realtime'
  | 'stream'
  | 'auth'
  | 'webhook'
  | 'mcp'

export interface RoutePolicy {
  readonly method: string
  readonly path: string
  readonly tier: PolicyTier
  /** Maximum accepted HTTP request body size in bytes (enforced globally for mutating methods). */
  readonly maxBodyBytes: number
  /** Per-IP baseline rate limit enforced at the API perimeter (NAT/classroom-aware). Null disables perimeter limit. */
  readonly rateLimit: { readonly limit: number; readonly windowMs: number } | null
  /** Whether the response is a long-lived stream (SSE/NDJSON/audio) exempt from short REST timeouts. */
  readonly streaming?: boolean
}

export const DEFAULT_MAX_BODY_BYTES = 64 * 1024
const THREE_MB = 3_000_000
const MINUTE_MS = 60_000

const TIER_LIMITS: Record<
  PolicyTier,
  { readonly limit: number; readonly windowMs: number } | null
> = {
  health: null,
  public_read: { limit: 1200, windowMs: MINUTE_MS },
  auth_read: { limit: 180, windowMs: MINUTE_MS },
  write: { limit: 120, windowMs: MINUTE_MS },
  expensive: { limit: 60, windowMs: MINUTE_MS },
  realtime: { limit: 1500, windowMs: MINUTE_MS },
  stream: { limit: 600, windowMs: MINUTE_MS },
  auth: { limit: 120, windowMs: MINUTE_MS },
  webhook: { limit: 300, windowMs: MINUTE_MS },
  mcp: { limit: 180, windowMs: MINUTE_MS },
}

function policy(
  method: string,
  path: string,
  tier: PolicyTier,
  opts?: { maxBodyBytes?: number; limit?: number; streaming?: boolean },
): RoutePolicy {
  const base = TIER_LIMITS[tier]
  return {
    method,
    path,
    tier,
    maxBodyBytes: opts?.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES,
    rateLimit: opts?.limit !== undefined ? { limit: opts.limit, windowMs: MINUTE_MS } : base,
    ...(opts?.streaming && { streaming: true }),
  }
}

/**
 * Authoritative security policy registry for every route exposed by `@ep/api`.
 * Enforced in CI by `routePolicy.test.ts` so no new endpoint can ship without explicit
 * rate-limit tier and request body size bounds.
 */
export const ROUTE_POLICIES: readonly RoutePolicy[] = [
  // Health & public config
  policy('GET', '/healthz', 'health'),
  policy('GET', '/api/healthz', 'health'),
  policy('GET', '/readyz', 'health'),
  policy('GET', '/api/config', 'public_read'),

  // Auth & OAuth/MCP discovery
  policy('GET', '/api/auth/*', 'auth'),
  policy('POST', '/api/auth/*', 'auth'),
  policy('GET', '/.well-known/*', 'public_read'),
  policy('ALL', '/api/mcp', 'mcp', { maxBodyBytes: THREE_MB, streaming: true }),

  // Catalog & static stage info
  policy('GET', '/api/catalog', 'public_read'),
  policy('GET', '/api/catalog/ranked', 'public_read'),
  policy('GET', '/api/og/:locale/episodes', 'public_read'),
  policy('GET', '/api/og/:locale/stories/:id', 'public_read'),
  policy('GET', '/api/cases', 'public_read'),
  policy('GET', '/api/catalog/:id', 'public_read'),
  policy('GET', '/api/catalog/:id/standing', 'public_read'),
  policy('PUT', '/api/catalog/:id/heart', 'write'),
  policy('DELETE', '/api/catalog/:id/heart', 'write'),
  policy('GET', '/api/stages/:stageId/lore', 'public_read'),
  policy('GET', '/api/voices', 'public_read'),

  // Account, plan, age, connections & web push
  policy('GET', '/api/account/summary', 'auth_read'),
  policy('DELETE', '/api/account/data', 'expensive'),
  policy('GET', '/api/plan', 'auth_read'),
  policy('GET', '/api/age', 'auth_read'),
  policy('PUT', '/api/age', 'write'),
  policy('GET', '/api/onboarding/state', 'auth_read'),
  policy('POST', '/api/onboarding/consent', 'write'),
  policy('POST', '/api/onboarding/country', 'write'),
  policy('POST', '/api/onboarding/preferences', 'write'),
  policy('POST', '/api/onboarding/persona', 'write'),
  policy('POST', '/api/onboarding/complete-welcome', 'write'),
  policy('POST', '/api/onboarding/pledge', 'write'),
  policy('POST', '/api/onboarding/source', 'write'),
  policy('POST', '/api/reports', 'expensive'),
  policy('GET', '/api/events', 'public_read'),
  policy('GET', '/api/events/:slug', 'public_read'),
  policy('POST', '/api/events/:slug/join', 'write'),
  policy('GET', '/api/my-badges', 'auth_read'),
  policy('GET', '/api/connections', 'auth_read'),
  policy('PUT', '/api/connections/coins', 'write'),
  policy('DELETE', '/api/connections/:id', 'write'),
  policy('GET', '/api/push/vapid-key', 'public_read'),
  policy('GET', '/api/push/status', 'auth_read'),
  policy('POST', '/api/push/subscribe', 'write'),
  policy('DELETE', '/api/push/subscribe', 'write'),
  policy('PUT', '/api/push/prefs', 'write'),
  policy('POST', '/api/internal/push/dispatch', 'webhook'),

  // Billing & wallet
  policy('GET', '/api/billing/catalog', 'public_read'),
  policy('GET', '/api/billing/wallet', 'auth_read'),
  policy('POST', '/api/billing/daily-checkin', 'write'),
  policy('POST', '/api/billing/pass-daily', 'write'),
  policy('POST', '/api/billing/redeem-code', 'expensive'),
  policy('POST', '/api/billing/spend', 'write'),
  policy('POST', '/api/billing/checkout', 'expensive'),
  policy('POST', '/api/billing/membership', 'expensive'),
  policy('POST', '/api/billing/webhook', 'webhook', { maxBodyBytes: 256 * 1024 }),

  // Voice cloning
  policy('GET', '/api/voices/cloned', 'auth_read'),
  policy('POST', '/api/voices/clone', 'expensive', { maxBodyBytes: 16 * 1024 * 1024 }),
  policy('GET', '/api/voices/cloned/:voiceId', 'auth_read'),
  policy('POST', '/api/voices/cloned/:voiceId/preview', 'expensive'),
  policy('DELETE', '/api/voices/cloned/:voiceId', 'write'),

  // Created stories, listings, reviews & creators
  policy('GET', '/api/my-stories', 'auth_read'),
  policy('POST', '/api/my-stories', 'write', { maxBodyBytes: THREE_MB }),
  policy('POST', '/api/my-stories/try', 'expensive', { maxBodyBytes: THREE_MB }),
  policy('POST', '/api/my-stories/listen', 'expensive'),
  policy('POST', '/api/my-stories/preview-reply', 'expensive', { maxBodyBytes: 64 * 1024 }),
  policy('GET', '/api/souls', 'public_read'),
  policy('GET', '/api/my-stories/:id', 'auth_read'),
  policy('GET', '/api/my-stories/:id/plays', 'auth_read'),
  policy('PUT', '/api/my-stories/:id', 'write', { maxBodyBytes: THREE_MB }),
  policy('PATCH', '/api/my-stories/:id/canvas-layout', 'write', { maxBodyBytes: 256 * 1024 }),
  policy('PATCH', '/api/my-stories/:id/world', 'write', { maxBodyBytes: 64 * 1024 }),
  policy('DELETE', '/api/my-stories/:id', 'write'),
  policy('POST', '/api/my-stories/:id/publish', 'expensive'),
  policy('GET', '/api/my-stories/:id/translations', 'auth_read'),
  policy('PUT', '/api/my-stories/:id/translations/:locale', 'write', { maxBodyBytes: 64 * 1024 }),
  policy('POST', '/api/my-stories/:id/translate', 'expensive', { maxBodyBytes: 16 * 1024 }),
  policy('GET', '/api/my-stories/:id/listing', 'auth_read'),
  policy('PUT', '/api/my-stories/:id/listing', 'write'),
  policy('DELETE', '/api/my-stories/:id/listing', 'write'),
  policy('GET', '/api/shared-stories/:slug', 'public_read'),
  policy('GET', '/api/shared-stories/:slug/standing', 'public_read'),
  policy('PUT', '/api/shared-stories/:slug/heart', 'write'),
  policy('DELETE', '/api/shared-stories/:slug/heart', 'write'),
  policy('POST', '/api/shared-stories/:slug/report', 'expensive'),
  policy('GET', '/api/listed-stories', 'public_read'),
  policy('GET', '/api/story-reviews', 'auth_read'),
  policy('POST', '/api/story-reviews/:slug', 'write'),
  policy('GET', '/api/creator', 'auth_read'),
  policy('GET', '/api/creator/handle-check', 'public_read', { limit: 30 }),
  policy('PUT', '/api/creator', 'write'),
  policy('GET', '/api/creators', 'public_read'),
  policy('GET', '/api/creators/by-handle/:handle', 'public_read'),
  policy('GET', '/api/creators/:id', 'public_read'),
  policy('PUT', '/api/creators/:id/follow', 'write'),
  policy('DELETE', '/api/creators/:id/follow', 'write'),
  policy('POST', '/api/creators/:id/gift', 'expensive'),
  policy('GET', '/api/followed-pen-names', 'auth_read'),
  policy('GET', '/api/popular-stories', 'public_read'),

  // Social: unified comments, X-style creator posts, notifications, moderation & blocks
  policy('GET', '/api/comments', 'public_read'),
  policy('POST', '/api/comments', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('DELETE', '/api/comments/:id', 'write'),
  policy('PUT', '/api/comments/:id/heart', 'write'),
  policy('DELETE', '/api/comments/:id/heart', 'write'),
  policy('PATCH', '/api/comments/:id/pin', 'write'),
  policy('GET', '/api/posts', 'public_read'),
  policy('POST', '/api/posts', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('DELETE', '/api/posts/:id', 'write'),
  policy('PUT', '/api/posts/:id/heart', 'write'),
  policy('DELETE', '/api/posts/:id/heart', 'write'),
  policy('GET', '/api/creators/:id/letters', 'auth_read'),
  policy('POST', '/api/creators/:id/letters', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('PATCH', '/api/creator-letters/:id', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('DELETE', '/api/creator-letters/:id', 'write'),
  policy('GET', '/api/creators/:id/playlists', 'public_read'),
  policy('POST', '/api/creators/:id/playlists', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('DELETE', '/api/creator-playlists/:id', 'write'),
  policy('GET', '/api/notifications', 'auth_read'),
  policy('POST', '/api/notifications/read', 'write'),
  policy('POST', '/api/social/report', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('PUT', '/api/users/:userId/block', 'write'),
  policy('DELETE', '/api/users/:userId/block', 'write'),

  // Library, media & AI studio
  policy('GET', '/api/library', 'auth_read'),
  policy('POST', '/api/library/pictures', 'write'),
  policy('PUT', '/api/library/pictures/:id/style', 'write'),
  policy('PUT', '/api/library/pictures/:id/:pose', 'expensive', { maxBodyBytes: 12_000_000 }),
  policy('DELETE', '/api/library/pictures/:id', 'write'),
  policy('DELETE', '/api/library/clips/:id', 'write'),
  policy('POST', '/api/library/moves', 'write'),
  policy('DELETE', '/api/library/moves/:id', 'write'),
  policy('POST', '/api/library/effects', 'write'),
  policy('DELETE', '/api/library/effects/:id', 'write'),
  policy('GET', '/api/library/draw', 'public_read'),
  policy('POST', '/api/library/draw', 'expensive', { streaming: true }),
  policy('GET', '/api/library/film', 'public_read'),
  policy('POST', '/api/library/film', 'expensive', { streaming: true }),
  policy('GET', '/api/clips/:file', 'public_read'),
  policy('GET', '/api/pictures/:id/:file', 'public_read'),
  policy('GET', '/api/create/chat/models', 'public_read'),
  policy('POST', '/api/create/chat', 'expensive', { maxBodyBytes: THREE_MB, streaming: true }),
  policy('GET', '/api/create/assets/catalog', 'public_read'),
  policy('POST', '/api/create/analyze-reference', 'expensive', { maxBodyBytes: 12_000_000 }),
  policy('POST', '/api/create/build-jobs', 'expensive', { maxBodyBytes: 128 * 1024 }),
  policy('GET', '/api/create/build-jobs', 'auth_read'),
  policy('GET', '/api/create/build-jobs/:jobId', 'auth_read'),
  policy('GET', '/api/create/build-jobs/:jobId/stream', 'auth_read', { streaming: true }),
  policy('POST', '/api/create/stories/:id/audit', 'expensive', { maxBodyBytes: 64 * 1024 }),

  // Legacy custom episodes
  policy('GET', '/api/episodes', 'auth_read'),
  policy('POST', '/api/episodes', 'write', { maxBodyBytes: THREE_MB }),
  policy('GET', '/api/episodes/:id', 'auth_read'),
  policy('PUT', '/api/episodes/:id', 'write', { maxBodyBytes: THREE_MB }),
  policy('DELETE', '/api/episodes/:id', 'write'),
  policy('POST', '/api/episodes/:id/remix', 'write'),
  policy('GET', '/api/shared-episodes/:slug', 'public_read'),

  // Solo play, voice, extras & watch
  policy('GET', '/api/solo-progress', 'auth_read'),
  policy('GET', '/api/solo/voice', 'public_read', { limit: 360, streaming: true }),
  policy('GET', '/api/solo/:id/copy', 'auth_read'),
  policy('POST', '/api/solo/:id', 'write', { maxBodyBytes: 48 * 1024 }),
  policy('POST', '/api/solo/:id/chat', 'expensive', { maxBodyBytes: 48 * 1024 }),
  policy('POST', '/api/solo/:id/group', 'expensive', { maxBodyBytes: 48 * 1024 }),
  policy('POST', '/api/solo/:id/aside', 'expensive', { maxBodyBytes: 48 * 1024 }),
  policy('POST', '/api/solo/:id/mic', 'expensive', { maxBodyBytes: 48 * 1024 }),
  policy('GET', '/api/solo/:id/saga-spec', 'public_read'),
  policy('GET', '/api/solo/:id/saga-session', 'auth_read'),
  policy('POST', '/api/solo/:id/saga-turn', 'expensive', {
    maxBodyBytes: 32 * 1024,
    streaming: true,
  }),
  policy('POST', '/api/solo/:id/saga-fork', 'write', { maxBodyBytes: 8 * 1024 }),
  policy('POST', '/api/solo/:id/saga-tts', 'expensive', { maxBodyBytes: 4 * 1024 }),
  policy('GET', '/api/frame-clips', 'public_read'),
  policy('POST', '/api/frame-clips', 'write', { maxBodyBytes: 32 * 1024 }),
  policy('PUT', '/api/frame-clips/:id/heart', 'write'),
  policy('DELETE', '/api/frame-clips/:id/heart', 'write'),
  policy('GET', '/api/trophies', 'auth_read'),
  policy('POST', '/api/challenges', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('GET', '/api/challenges/:id', 'public_read'),
  policy('POST', '/api/challenges/:id/answer', 'expensive', { maxBodyBytes: 16 * 1024 }),
  policy('GET', '/api/assets', 'auth_read'),
  policy('POST', '/api/assets/upload', 'write', { maxBodyBytes: 16 * 1024 * 1024 }),
  policy('GET', '/api/assets/:assetId', 'public_read'),
  policy('GET', '/api/inbox', 'auth_read'),
  policy('POST', '/api/inbox/:storyId/start', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('DELETE', '/api/inbox/:storyId', 'write'),
  policy('GET', '/api/inbox/:storyId/messages', 'auth_read'),
  policy('PUT', '/api/inbox/:storyId/persona', 'write', { maxBodyBytes: 4 * 1024 }),
  policy('GET', '/api/inbox/:storyId/memories', 'auth_read'),
  policy('POST', '/api/inbox/:storyId/memories', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('DELETE', '/api/inbox/:storyId/memories/:memoryId', 'write'),
  policy('POST', '/api/inbox/:storyId/reply', 'expensive', {
    maxBodyBytes: 16 * 1024,
    streaming: true,
  }),
  policy('GET', '/api/weekly-prompt', 'public_read'),
  policy('POST', '/api/watch', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('POST', '/api/watch/:code/sync', 'realtime', { maxBodyBytes: 16 * 1024 }),
  policy('POST', '/api/watch/:code/heckle', 'write', { maxBodyBytes: 16 * 1024 }),
  policy('GET', '/api/watch/:code/stream', 'stream', { streaming: true }),

  // Party & online rooms (classroom NAT-aware realtime ceilings)
  policy('GET', '/api/open-rooms', 'public_read'),
  policy('POST', '/api/rooms', 'write'),
  policy('GET', '/api/rooms/:code', 'realtime'),
  policy('POST', '/api/rooms/:code/join', 'realtime'),
  policy('POST', '/api/rooms/:code/door', 'write'),
  policy('POST', '/api/rooms/:code/leave', 'realtime'),
  policy('POST', '/api/rooms/:code/here', 'realtime'),
  policy('GET', '/api/rooms/:code/stream', 'stream', { streaming: true }),
  policy('POST', '/api/rooms/:code/phase', 'write'),
  policy('POST', '/api/rooms/:code/ready', 'realtime'),
  policy('POST', '/api/rooms/:code/sabotage', 'realtime'),
  policy('GET', '/api/rooms/:code/challenge/options', 'realtime'),
  policy('POST', '/api/rooms/:code/challenge', 'realtime'),
  policy('POST', '/api/rooms/:code/twist-pick', 'realtime'),
  policy('POST', '/api/rooms/:code/cards/custom', 'write', { maxBodyBytes: 4096 }),
  policy('GET', '/api/rooms/:code/cards/custom', 'realtime'),
  policy('POST', '/api/rooms/:code/cards/custom/:cardId/moderate', 'write', { maxBodyBytes: 4096 }),
  policy('POST', '/api/rooms/:code/comments', 'realtime'),
  policy('POST', '/api/rooms/:code/predict', 'realtime'),
  policy('POST', '/api/rooms/:code/vote', 'realtime'),
  policy('POST', '/api/rooms/:code/react', 'realtime'),
  policy('GET', '/api/rooms/:code/votes', 'realtime'),
  policy('GET', '/api/rooms/:code/results', 'realtime'),
  policy('POST', '/api/rooms/:code/results/commit', 'write'),
  policy('POST', '/api/rooms/:code/kick', 'write'),
  policy('POST', '/api/rooms/:code/stt-token', 'expensive'),
  policy('POST', '/api/rooms/:code/upload-url', 'write'),
  policy('POST', '/api/rooms/:code/recording-upload', 'realtime'),
  policy('PUT', '/api/rooms/:code/recording-upload/:id', 'realtime', { maxBodyBytes: 1_048_576 }),
  policy('POST', '/api/rooms/:code/recording-status', 'realtime'),
  policy('POST', '/api/rooms/:code/recording-level', 'realtime'),
  policy('GET', '/api/rooms/:code/media/token', 'realtime'),
  policy('GET', '/api/rooms/:code/media/:kind/:key', 'realtime'),
  policy('POST', '/api/rooms/:code/livekit-token', 'expensive'),
  policy('GET', '/api/rooms/:code/livekit-lease', 'realtime'),
  policy('POST', '/api/rooms/:code/dm', 'expensive'),
  policy('GET', '/api/rooms/:code/dm/history', 'auth_read'),
  policy('POST', '/api/rooms/:code/dm/voice-note', 'expensive'),
]

interface CompiledPolicy {
  readonly policy: RoutePolicy
  readonly regex: RegExp
}

function compilePattern(pattern: string): RegExp {
  const escaped = pattern
    .split('/')
    .map((segment) => {
      if (segment === '*') return '.*'
      if (segment.startsWith(':')) return '[^/]+'
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    })
    .join('/')
  return new RegExp(`^${escaped}$`)
}

const COMPILED_POLICIES: readonly CompiledPolicy[] = ROUTE_POLICIES.map((p) => ({
  policy: p,
  regex: compilePattern(p.path),
}))

/** Matches an incoming HTTP method and pathname to its declared RoutePolicy. */
export function matchRoutePolicy(method: string, path: string): RoutePolicy | null {
  const upper = method.toUpperCase()
  for (const entry of COMPILED_POLICIES) {
    if (entry.policy.method !== 'ALL' && entry.policy.method !== upper) continue
    if (entry.regex.test(path)) return entry.policy
  }
  return null
}

/** Checks whether a Hono registered route `(method, path)` has an explicit policy entry. */
export function hasDeclaredRoutePolicy(method: string, routePath: string): boolean {
  const upper = method.toUpperCase()
  return ROUTE_POLICIES.some(
    (p) => (p.method === upper || p.method === 'ALL') && p.path === routePath,
  )
}
