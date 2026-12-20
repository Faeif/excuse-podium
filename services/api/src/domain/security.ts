const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const REQUEST_ID_RE = /^[a-zA-Z0-9._-]{1,64}$/

export type MutationCsrfInput = {
  method: string
  origin: string | undefined
  secFetchSite: string | undefined
  hasCookie: boolean
  allowedOrigins: readonly string[]
}

/**
 * Pure CSRF check for state-changing API routes (`docs/SECURITY.md` §3):
 * - Rejects any mutation explicitly marked cross-site via `Sec-Fetch-Site`.
 * - If `Origin` is present, it must match `allowedOrigins`.
 * - If `Cookie` is present without `Origin`, requires `Sec-Fetch-Site: same-origin`.
 * - Non-cookie server-to-server / headerless mutations remain allowed when neither `Origin` nor `Sec-Fetch-Site` fails.
 */
export function isAllowedMutationOrigin(input: MutationCsrfInput): boolean {
  if (!MUTATING_METHODS.has(input.method.toUpperCase())) return true
  if (input.secFetchSite && input.secFetchSite !== 'same-origin' && input.secFetchSite !== 'none') {
    return false
  }
  if (input.origin) {
    return input.allowedOrigins.includes(input.origin)
  }
  if (input.hasCookie) {
    return input.secFetchSite === 'same-origin'
  }
  return true
}

/** Accept caller-supplied request IDs only if they match safe ASCII bounds; otherwise generate a UUID. */
export function sanitizeRequestId(raw: string | undefined): string {
  if (raw && REQUEST_ID_RE.test(raw)) return raw
  return crypto.randomUUID()
}
