import { timingSafeEqual } from 'node:crypto'

export interface ClientIpOptions {
  /** Shared secret injected by ep-web Nginx; X-Real-IP is only trusted when this matches (or in non-prod when unset). */
  proxySecret?: string | undefined
  /** In production without a verified proxy secret, ignore X-Real-IP so direct ep-api callers cannot spoof it. */
  isProd?: boolean | undefined
}

const IP_HEADER_SAFE = /^[a-fA-F0-9:.]{3,64}$/

function isVerifiedProxy(req: Request, secret: string): boolean {
  const provided = req.headers.get('x-ep-proxy-secret')
  if (!provided) return false
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(secret, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

function normalizeIp(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  // Strip IPv6 brackets if any proxy wraps them
  const bare = trimmed.startsWith('[') && trimmed.endsWith(']') ? trimmed.slice(1, -1) : trimmed
  return IP_HEADER_SAFE.test(bare) ? bare : null
}

/**
 * Single source of truth for visitor IP extraction behind Cloud Run + ep-web Nginx.
 * - Never trusts the leftmost X-Forwarded-For hop (client-spoofable).
 * - Trusts X-Real-IP only when the proxy shared secret matches (or in dev/test when unset).
 * - Otherwise uses the rightmost X-Forwarded-For hop appended by Google Front End (unforgeable).
 */
export function extractClientIp(req: Request, opts?: ClientIpOptions): string {
  const secret = opts?.proxySecret
  const canTrustRealIp = secret ? isVerifiedProxy(req, secret) : !opts?.isProd
  if (canTrustRealIp) {
    const realIp = normalizeIp(req.headers.get('x-real-ip'))
    if (realIp) return realIp
  }

  const hops = (req.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((part) => normalizeIp(part))
    .filter((ip): ip is string => ip !== null)

  return hops.at(-1) ?? 'local'
}
