import { z } from 'zod'

export const PlanId = z.enum(['free', 'member'])
export type PlanId = z.infer<typeof PlanId>

export const PlanLimits = z.strictObject({
  /** How many stories somebody can keep. */
  stories: z.number().int().positive(),
  /** How many own pictures; every expression of a character is one. */
  pictures: z.number().int().positive(),
  /** How many saved moves. */
  moves: z.number().int().positive(),
  /** How many changes a month somebody's own AI app may make. */
  connectorEdits: z.number().int().positive(),
})
export type PlanLimits = z.infer<typeof PlanLimits>

export const CoinEventKind = z.enum([
  'topup',
  'membership',
  'checkin',
  'member-day',
  'gift',
  'story-ai',
  'picture-ai',
  'voice',
  'other',
])
export type CoinEventKind = z.infer<typeof CoinEventKind>

const Used = z.strictObject({ used: z.number().int(), limit: z.number().int() })

/** What somebody has, what is left of it, and where their coins went. */
export const PlanView = z.strictObject({
  plan: PlanId,
  /** When the membership ends or renews. */
  until: z.iso.datetime().nullable(),
  stories: Used,
  edits: Used,
  plans: z.record(PlanId, PlanLimits),
  history: z.array(
    z.strictObject({
      id: z.string(),
      at: z.iso.datetime(),
      kind: CoinEventKind,
      coins: z.number().int(),
    }),
  ),
})
export type PlanView = z.infer<typeof PlanView>
