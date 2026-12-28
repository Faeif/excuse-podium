import { z } from 'zod'

export const PlanId = z.enum(['free', 'member', 'creator'])
export type PlanId = z.infer<typeof PlanId>

export const PlanLimits = z.strictObject({
  /** How many stories somebody can keep. Nothing means as many as they like. */
  stories: z.number().int().positive().nullable(),
  /** How many own pictures; every expression of a character is one. */
  pictures: z.number().int().positive(),
  /** How many saved moves, and as many saved effects. */
  moves: z.number().int().positive(),
  /** How many changes a month somebody's own AI app may make. */
  connectorEdits: z.number().int().positive().nullable(),
  /** How many own pictures may show the AI how to draw. */
  styles: z.number().int().nonnegative(),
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
  'clip-ai',
  'voice',
  'other',
])
export type CoinEventKind = z.infer<typeof CoinEventKind>

const Used = z.strictObject({ used: z.number().int(), limit: z.number().int().nullable() })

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
