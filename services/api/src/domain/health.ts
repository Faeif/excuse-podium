import type { FeatureFlags } from '@ep/contracts'

export type ProbeResult = { ok: boolean; rttMs: number }

export type ReadinessReport = {
  ok: boolean
  postgres: ProbeResult
  redis: ProbeResult
  llmMode: string
  voiceMode: string
  flags: FeatureFlags
  googleAuthEnabled: boolean
}

export function buildReadinessReport(input: {
  postgres: ProbeResult
  redis: ProbeResult
  llmMode: string
  voiceMode: string
  flags: FeatureFlags
  googleAuthEnabled: boolean
}): ReadinessReport {
  return {
    ok: input.postgres.ok && input.redis.ok,
    ...input,
  }
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/** Pure Origin check for cookie-authenticated mutations; allows non-mutating methods and trusted origins. */
export function isAllowedMutationOrigin(
  method: string,
  originHeader: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  if (!MUTATING_METHODS.has(method.toUpperCase())) return true
  if (!originHeader) return true
  return allowedOrigins.includes(originHeader)
}
