import { z } from 'zod'
import { cleanSingleLineText, DisplayName } from './player.ts'
import { EpochMs } from './scenario.ts'

export const CapFloodDecision = z
  .object({
    triggered: z.boolean(),
    capCount: z.number().int().nonnegative(),
    threshold: z.number().int().positive(),
    stickerId: z.enum(['sticker.cross', 'sticker.fire']),
    lineIndex: z.number().int().min(0).max(2),
  })
  .strict()
export type CapFloodDecision = z.infer<typeof CapFloodDecision>

export const DEFAULT_CAP_FLOOD_THRESHOLD = 5

/** Deterministic crowd CAP! flood roast trigger (zero LLM cost). */
export function evaluateCapFlood(
  capCount: number,
  threshold: number = DEFAULT_CAP_FLOOD_THRESHOLD,
): CapFloodDecision {
  const safeCount = Math.max(0, Math.floor(capCount))
  const safeThreshold = Math.max(1, Math.floor(threshold))
  const triggered = safeCount >= safeThreshold
  const overflow = Math.max(0, safeCount - safeThreshold)
  return {
    triggered,
    capCount: safeCount,
    threshold: safeThreshold,
    stickerId: overflow >= safeThreshold ? 'sticker.fire' : 'sticker.cross',
    lineIndex: overflow % 3,
  }
}

export const CustomCardKind = z.enum(['must', 'banned'])
export type CustomCardKind = z.infer<typeof CustomCardKind>

export const CustomCardStatus = z.enum(['pending', 'approved', 'rejected'])
export type CustomCardStatus = z.infer<typeof CustomCardStatus>

export const MAX_CUSTOM_CARDS_PER_ROOM = 24

export const CustomCardEntry = z
  .object({
    id: z.string().min(1).max(64),
    kind: CustomCardKind,
    word: cleanSingleLineText(1, 40),
    authorPlayerId: z.string().min(1).max(64),
    authorName: DisplayName,
    status: CustomCardStatus,
    createdAt: EpochMs,
  })
  .strict()
export type CustomCardEntry = z.infer<typeof CustomCardEntry>

export const CustomCardCreateRequest = z
  .object({
    kind: CustomCardKind,
    word: cleanSingleLineText(1, 40),
  })
  .strict()
export type CustomCardCreateRequest = z.infer<typeof CustomCardCreateRequest>

export const CustomCardModerateRequest = z
  .object({
    decision: z.enum(['approved', 'rejected']),
  })
  .strict()
export type CustomCardModerateRequest = z.infer<typeof CustomCardModerateRequest>

export const CustomCardsResponse = z
  .object({
    cards: z.array(CustomCardEntry).max(MAX_CUSTOM_CARDS_PER_ROOM),
  })
  .strict()
export type CustomCardsResponse = z.infer<typeof CustomCardsResponse>

export const CustomCardSingleResponse = z
  .object({
    card: CustomCardEntry,
  })
  .strict()
export type CustomCardSingleResponse = z.infer<typeof CustomCardSingleResponse>
