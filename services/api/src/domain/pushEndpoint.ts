import { isIP } from 'node:net'

// Allowlisted Web Push service host suffixes (Chrome/FCM, Apple Safari, Mozilla Autopush, Edge WNS).
// Enforcing an explicit allowlist eliminates SSRF against internal/metadata endpoints by construction.
const ALLOWED_PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'web.push.apple.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'notify.windows.com',
] as const

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/

export type ValidatedPushSubscription = {
  endpoint: string
  origin: string
  p256dhBytes: Buffer
  authBytes: Buffer
}

export function isAllowedPushHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (!host || isIP(host) !== 0) return false
  return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
}

export function decodeBase64UrlStrict(raw: string): Buffer | null {
  const trimmed = raw.trim().replace(/=+$/, '')
  if (!trimmed || !BASE64URL_RE.test(trimmed)) return null
  const buf = Buffer.from(trimmed, 'base64url')
  return buf.length > 0 ? buf : null
}

/**
 * Validates a browser PushSubscription at the API boundary:
 * - https-only, no userinfo, no non-default port, allowlisted Web Push vendor host (SSRF-proof)
 * - p256dh is a 65-byte uncompressed P-256 public key (0x04 prefix)
 * - auth is a 16-byte authentication secret
 */
export function validatePushSubscriptionInput(input: {
  endpoint: string
  p256dh: string
  auth: string
}): { ok: true; value: ValidatedPushSubscription } | { ok: false; reason: string } {
  let parsed: URL
  try {
    parsed = new URL(input.endpoint)
  } catch {
    return { ok: false, reason: 'invalid_url' }
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'https_required' }
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'credentials_disallowed' }
  }
  if (parsed.port && parsed.port !== '443') {
    return { ok: false, reason: 'non_standard_port' }
  }
  if (!isAllowedPushHost(parsed.hostname)) {
    return { ok: false, reason: 'disallowed_push_host' }
  }

  const p256dhBytes = decodeBase64UrlStrict(input.p256dh)
  if (p256dhBytes?.length !== 65 || p256dhBytes[0] !== 0x04) {
    return { ok: false, reason: 'invalid_p256dh' }
  }

  const authBytes = decodeBase64UrlStrict(input.auth)
  if (authBytes?.length !== 16) {
    return { ok: false, reason: 'invalid_auth' }
  }

  return {
    ok: true,
    value: {
      endpoint: parsed.toString(),
      origin: parsed.origin,
      p256dhBytes,
      authBytes,
    },
  }
}

/** Quiet hours in Asia/Bangkok (UTC+7): 22:00–08:00 local time. */
export function isQuietHoursBangkok(now: Date = new Date()): boolean {
  const bkkHour = (now.getUTCHours() + 7) % 24
  return bkkHour >= 22 || bkkHour < 8
}

export const STORY_PLAY_MILESTONES = [1, 10, 50, 100] as const

export function isStoryPlayMilestone(count: number): boolean {
  return (STORY_PLAY_MILESTONES as readonly number[]).includes(count)
}

/** Ensures notification deep-link URLs are safe relative paths inside our own origin. */
export function sanitizePushTargetUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/'
  return trimmed
}
