import { type FeatureFlags, parseFeatureFlags } from '@ep/contracts'
import { z } from 'zod'

const NonEmpty = z.string().trim().min(1)

const RawEnv = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ORIGIN: z.url().default('http://localhost:5173'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  BETTER_AUTH_URL: z.url().default('http://localhost:5173'),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  ROOM_TOKEN_SECRET: z.string().min(32, 'ROOM_TOKEN_SECRET must be at least 32 characters'),
  DATABASE_URL: NonEmpty,
  REDIS_URL: NonEmpty,
  LLM_MODE: z.enum(['mock', 'gemini', 'openrouter', 'auto']).default('mock'),
  VOICE_MODE: z.enum(['mock', 'soniox']).default('mock'),
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
})

export type ApiEnv = z.infer<typeof RawEnv> & {
  flags: FeatureFlags
  googleAuthEnabled: boolean
}

export function parseApiEnv(raw: Record<string, string | undefined>): ApiEnv {
  const parsed = RawEnv.parse(raw)
  const flags = parseFeatureFlags(raw)
  const googleAuthEnabled = Boolean(parsed.GOOGLE_CLIENT_ID && parsed.GOOGLE_CLIENT_SECRET)
  return { ...parsed, flags, googleAuthEnabled }
}
