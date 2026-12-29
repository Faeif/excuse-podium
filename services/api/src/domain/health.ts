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
  workerHeartbeatAgeSec?: number | null
}

export function buildReadinessReport(input: {
  postgres: ProbeResult
  redis: ProbeResult
  llmMode: string
  voiceMode: string
  flags: FeatureFlags
  googleAuthEnabled: boolean
  workerHeartbeatAgeSec?: number | null
}): ReadinessReport {
  return {
    ok: input.postgres.ok && input.redis.ok,
    ...input,
  }
}
