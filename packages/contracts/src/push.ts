import { z } from 'zod'
import { Locale } from './scenario.ts'

export const PushCategory = z.enum([
  'challenge_reply',
  'voice_ready',
  'story_review',
  'story_milestone',
  'inbox_message',
  'daily_reminder',
])
export type PushCategory = z.infer<typeof PushCategory>

export const PushPreferences = z.object({
  challenge_reply: z.boolean().default(true),
  voice_ready: z.boolean().default(true),
  story_review: z.boolean().default(true),
  story_milestone: z.boolean().default(true),
  inbox_message: z.boolean().default(true),
  daily_reminder: z.boolean().default(false),
})
export type PushPreferences = z.infer<typeof PushPreferences>

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  challenge_reply: true,
  voice_ready: true,
  story_review: true,
  story_milestone: true,
  inbox_message: true,
  daily_reminder: false,
}

export const PushSubscriptionKeys = z
  .object({
    p256dh: z.string().trim().min(20).max(256),
    auth: z.string().trim().min(12).max(128),
  })
  .strict()

export const PushSubscribeRequest = z
  .object({
    endpoint: z.string().trim().url().max(2048),
    keys: PushSubscriptionKeys,
    locale: Locale.default('th'),
    prefs: PushPreferences.partial().optional(),
    quietHoursEnabled: z.boolean().optional(),
  })
  .strict()
export type PushSubscribeRequest = z.infer<typeof PushSubscribeRequest>

export const PushUnsubscribeRequest = z
  .object({
    endpoint: z.string().trim().url().max(2048),
  })
  .strict()
export type PushUnsubscribeRequest = z.infer<typeof PushUnsubscribeRequest>

export const PushPrefsUpdateRequest = z
  .object({
    endpoint: z.string().trim().url().max(2048).optional(),
    locale: Locale.optional(),
    prefs: PushPreferences.partial().optional(),
    quietHoursEnabled: z.boolean().optional(),
  })
  .strict()
export type PushPrefsUpdateRequest = z.infer<typeof PushPrefsUpdateRequest>

export const PushVapidKeyResponse = z.object({
  enabled: z.boolean(),
  publicKey: z.string().nullable(),
})
export type PushVapidKeyResponse = z.infer<typeof PushVapidKeyResponse>

export const PushStatusResponse = z.object({
  enabled: z.boolean(),
  subscribed: z.boolean(),
  deviceCount: z.number().int().min(0),
  locale: Locale,
  prefs: PushPreferences,
  quietHoursEnabled: z.boolean(),
})
export type PushStatusResponse = z.infer<typeof PushStatusResponse>

export const PushNotificationPayload = z.object({
  title: z.string().min(1).max(120),
  body: z.string().max(240),
  url: z.string().min(1).max(512),
  tag: z.string().min(1).max(64),
  category: PushCategory,
  renotify: z.boolean().optional(),
})
export type PushNotificationPayload = z.infer<typeof PushNotificationPayload>

/**
 * Pure domain events carried across the push queue; localized late at delivery time
 * from @ep/i18n/notifications so routes never hardcode copy and new locales scale cleanly.
 */
export const PushNotificationEvent = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('challenge_reply'),
    responderName: z.string().min(1).max(64),
  }),
  z.object({
    kind: z.literal('voice_ready'),
    voiceName: z.string().min(1).max(64),
  }),
  z.object({
    kind: z.literal('story_review_approved'),
    storyTitle: z.string().min(1).max(80),
  }),
  z.object({
    kind: z.literal('story_review_changes'),
    storyTitle: z.string().min(1).max(80),
  }),
  z.object({
    kind: z.literal('story_milestone'),
    storyTitle: z.string().min(1).max(80),
    playCount: z.number().int().positive(),
  }),
  z.object({
    kind: z.literal('inbox_message'),
    characterName: z.string().min(1).max(64),
  }),
  z.object({
    kind: z.literal('daily_reminder'),
  }),
])
export type PushNotificationEvent = z.infer<typeof PushNotificationEvent>

export const PushDispatchJob = z.object({
  userId: z.string().min(1).max(128),
  category: PushCategory,
  urgent: z.boolean().default(false),
  dedupeKey: z.string().min(1).max(128).optional(),
  topic: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,32}$/)
    .optional(),
  ttlSeconds: z.number().int().min(60).max(604_800).default(86_400),
  event: PushNotificationEvent,
  url: z.string().min(1).max(512),
  tag: z.string().min(1).max(64),
})
export type PushDispatchJob = z.infer<typeof PushDispatchJob>
