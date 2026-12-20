import { type FeatureFlags, parseFeatureFlags } from '@ep/contracts'
import { z } from 'zod'

const NonEmpty = z.string().trim().min(1)

const HttpOrigin = z
  .string()
  .trim()
  .transform((value, ctx) => {
    try {
      const url = new URL(value)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        ctx.addIssue({ code: 'custom', message: 'must use http or https scheme' })
        return z.NEVER
      }
      return url.origin
    } catch {
      ctx.addIssue({ code: 'custom', message: 'invalid URL' })
      return z.NEVER
    }
  })

const RawEnv = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ORIGIN: HttpOrigin.default('http://localhost:5173'),
    PORT: z.coerce.number().int().min(1).max(65535).optional(),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    BETTER_AUTH_URL: HttpOrigin.default('http://localhost:5173'),
    BETTER_AUTH_SECRET: z
      .string()
      .trim()
      .min(32, 'BETTER_AUTH_SECRET must be at least 32 non-whitespace characters'),
    ROOM_TOKEN_SECRET: z
      .string()
      .trim()
      .min(32, 'ROOM_TOKEN_SECRET must be at least 32 non-whitespace characters'),
    DATABASE_URL: NonEmpty,
    REDIS_URL: NonEmpty,
    LLM_MODE: z.enum(['mock', 'gemini', 'openrouter', 'auto']).default('mock'),
    VOICE_MODE: z.enum(['mock', 'soniox']).default('mock'),
    GOOGLE_CLIENT_ID: z.string().trim().optional(),
    GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.APP_ORIGIN.startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['APP_ORIGIN'],
          message: 'APP_ORIGIN must use https:// in production',
        })
      }
      if (!data.BETTER_AUTH_URL.startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['BETTER_AUTH_URL'],
          message: 'BETTER_AUTH_URL must use https:// in production',
        })
      }
    }
  })

export type ApiEnv = Omit<z.infer<typeof RawEnv>, 'PORT' | 'API_PORT'> & {
  port: number
  flags: FeatureFlags
  googleAuthEnabled: boolean
}

export function parseApiEnv(raw: Record<string, string | undefined>): ApiEnv {
  const { PORT, API_PORT, ...rest } = RawEnv.parse(raw)
  const flags = parseFeatureFlags(raw)
  const googleAuthEnabled = Boolean(rest.GOOGLE_CLIENT_ID && rest.GOOGLE_CLIENT_SECRET)
  return { ...rest, port: PORT ?? API_PORT, flags, googleAuthEnabled }
}
