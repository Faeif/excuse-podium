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
    GEMINI_API_KEY: z.string().trim().optional(),
    GEMINI_MODEL: z.string().trim().default('gemini-3.5-flash-lite'),
    OPENROUTER_API_KEY: z.string().trim().optional(),
    /** The story chat's own key, so that writers cannot use up what games need. */
    OPENROUTER_CHAT_API_KEY: z.string().trim().optional(),
    OPENROUTER_MODEL: z.string().trim().default('google/gemini-3.1-flash-lite'),
    OPENROUTER_FALLBACK_MODEL: z.string().trim().default('anthropic/claude-haiku-5.5'),
    VOICE_MODE: z.enum(['mock', 'soniox']).default('mock'),
    SONIOX_API_KEY: z.string().trim().optional(),
    GCS_AUDIO_BUCKET: z.string().trim().optional(),
    GCS_TTS_BUCKET: z.string().trim().optional(),
    GCS_SIGNER_EMAIL: z.string().trim().optional(),
    GCS_SIGNER_PRIVATE_KEY: z.string().trim().optional(),
    STORY_VOICE_BUCKET: z.string().trim().optional(),
    /** Account ids, joined by `+`, of the people who review stories for the public page. */
    STORY_REVIEWERS: z
      .string()
      .default('')
      .transform((ids) => ids.split('+').filter(Boolean)),
    GCP_PROJECT_ID: z.string().trim().optional(),
    PUBSUB_GAME_ENDED_TOPIC: z.string().trim().default('game-ended'),
    PUBSUB_PUSH_TOPIC: z.string().trim().default('push-notifications'),
    PUBSUB_TURNS_TOPIC: z.string().trim().optional(),
    CLOUD_TASKS_QUEUE: z.string().trim().optional(),
    CLOUD_TASKS_LOCATION: z.string().trim().default('asia-southeast1'),
    WORKER_TICK_URL: z.string().trim().optional(),
    WORKER_TICK_SA_EMAIL: z.string().trim().optional(),
    PUSH_OIDC_SA_EMAIL: z.string().trim().optional(),
    VAPID_PUBLIC_KEY: z.string().trim().optional(),
    VAPID_PRIVATE_KEY: z.string().trim().optional(),
    VAPID_SUBJECT: z.string().trim().optional(),
    PUSH_DISPATCH_SECRET: z.string().trim().min(16).optional(),
    LIVEKIT_URL: z.string().trim().optional(),
    LIVEKIT_API_KEY: z.string().trim().optional(),
    LIVEKIT_API_SECRET: z.string().trim().optional(),
    /** Who confirmation mail comes from, and the key to send it. Without them nobody is asked to confirm. */
    EMAIL_FROM: z.string().trim().optional(),
    RESEND_API_KEY: z.string().trim().optional(),
    GOOGLE_CLIENT_ID: z.string().trim().optional(),
    GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
    STRIPE_SECRET_KEY: z.string().trim().optional(),
    STRIPE_PUBLISHABLE_KEY: z.string().trim().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().trim().optional(),
    LIVE_HLS_ORIGIN: HttpOrigin.optional(),
    MAX_SSE_PER_IP: z.coerce.number().int().min(1).max(2000).default(120),
    MAX_SSE_PER_ACTOR: z.coerce.number().int().min(1).max(64).default(4),
    MAX_SSE_PER_INSTANCE: z.coerce.number().int().min(1).max(2000).default(180),
    MAX_INSTANCES: z.coerce.number().int().min(1).max(200).default(4),
    API_ROLE: z.enum(['all', 'realtime', 'studio']).default('all'),
    PUBLIC_DB_BULKHEAD: z.coerce.number().int().min(1).max(50).default(3),
    INTERNAL_PROXY_SECRET: z.string().trim().min(16).optional(),
    SSE_VOTE_COALESCE_MS: z.coerce.number().int().min(0).max(2000).default(250),
    SSE_SHED_REACT_THRESHOLD: z.coerce.number().int().min(1).max(5000).default(400),
  })
  .superRefine((data, ctx) => {
    if (data.VOICE_MODE === 'soniox' && !data.SONIOX_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['SONIOX_API_KEY'],
        message: 'SONIOX_API_KEY is required when VOICE_MODE=soniox',
      })
    }
    if (Boolean(data.EMAIL_FROM) !== Boolean(data.RESEND_API_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_FROM'],
        message: 'EMAIL_FROM and RESEND_API_KEY must be set together',
      })
    }
    // GCS_AUDIO_BUCKET and GCS_SIGNER_EMAIL must be paired; GCS_SIGNER_PRIVATE_KEY is optional
    // because Cloud Run signs URLs keylessly via IAM Credentials API signBlob (Workload Identity).
    if (Boolean(data.GCS_AUDIO_BUCKET) !== Boolean(data.GCS_SIGNER_EMAIL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['GCS_AUDIO_BUCKET'],
        message: 'GCS_AUDIO_BUCKET and GCS_SIGNER_EMAIL must be set together',
      })
    }
    if (data.GCS_SIGNER_PRIVATE_KEY && (!data.GCS_AUDIO_BUCKET || !data.GCS_SIGNER_EMAIL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['GCS_SIGNER_PRIVATE_KEY'],
        message: 'GCS_SIGNER_PRIVATE_KEY requires GCS_AUDIO_BUCKET and GCS_SIGNER_EMAIL',
      })
    }
    const lkParts = [
      Boolean(data.LIVEKIT_URL),
      Boolean(data.LIVEKIT_API_KEY),
      Boolean(data.LIVEKIT_API_SECRET),
    ]
    const lkCount = lkParts.filter(Boolean).length
    if (lkCount > 0 && lkCount < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['LIVEKIT_URL'],
        message: 'LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET must all be set together',
      })
    }
    if (data.LIVEKIT_URL && !/^wss?:\/\//.test(data.LIVEKIT_URL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['LIVEKIT_URL'],
        message: 'LIVEKIT_URL must start with ws:// or wss://',
      })
    }
    const vapidParts = [
      Boolean(data.VAPID_PUBLIC_KEY),
      Boolean(data.VAPID_PRIVATE_KEY),
      Boolean(data.VAPID_SUBJECT),
    ]
    const vapidCount = vapidParts.filter(Boolean).length
    if (vapidCount > 0 && vapidCount < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['VAPID_PUBLIC_KEY'],
        message: 'VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT must all be set together',
      })
    }
    if (
      data.VAPID_SUBJECT &&
      !data.VAPID_SUBJECT.startsWith('mailto:') &&
      !data.VAPID_SUBJECT.startsWith('https://')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['VAPID_SUBJECT'],
        message: 'VAPID_SUBJECT must start with mailto: or https://',
      })
    }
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

/** Pays for what creators ask of the AI, apart from what games need. */
export const chatKey = ({ LLM_MODE, OPENROUTER_CHAT_API_KEY, OPENROUTER_API_KEY }: ApiEnv) =>
  LLM_MODE === 'openrouter' || LLM_MODE === 'auto'
    ? OPENROUTER_CHAT_API_KEY || OPENROUTER_API_KEY
    : undefined
