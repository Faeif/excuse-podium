import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { JuryStanding } from './votes.ts'

export const ENDING_KINDS = ['good', 'bad', 'secret_chaos'] as const
export const EndingKind = z.enum(ENDING_KINDS)
export type EndingKind = z.infer<typeof EndingKind>

export const RoundEnding = z
  .object({
    kind: EndingKind,
    unlockedCount: z.number().int().min(1).max(3),
    totalEndings: z.literal(3),
  })
  .strict()
export type RoundEnding = z.infer<typeof RoundEnding>

/** Deterministic ending unlock based purely on round metrics (zero LLM calls). */
export function classifyRoundEnding(input: {
  championScore: number
  believabilityPole: number
  totalBannedHits: number
  totalMustHits: number
}): RoundEnding {
  if (input.totalBannedHits >= 2 && input.totalMustHits >= 1) {
    return { kind: 'secret_chaos', unlockedCount: 3, totalEndings: 3 }
  }
  if (input.championScore >= 600 && input.believabilityPole >= 0) {
    return { kind: 'good', unlockedCount: 1, totalEndings: 3 }
  }
  return { kind: 'bad', unlockedCount: 2, totalEndings: 3 }
}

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

export const CUSTOM_CARD_STATUSES = ['pending', 'approved', 'rejected'] as const
export const CustomCardStatus = z.enum(CUSTOM_CARD_STATUSES)
export type CustomCardStatus = z.infer<typeof CustomCardStatus>

export const CustomCardKind = z.enum(['must', 'banned'])
export type CustomCardKind = z.infer<typeof CustomCardKind>

export const CustomCardSubmitRequest = z
  .object({
    kind: CustomCardKind,
    word: cleanSingleLineText(1, 40),
  })
  .strict()
export type CustomCardSubmitRequest = z.infer<typeof CustomCardSubmitRequest>

export const CustomCardEntry = z
  .object({
    id: z.string().min(1).max(64),
    kind: CustomCardKind,
    word: cleanSingleLineText(1, 40),
    submittedByPlayerId: z.string().min(1).max(64),
    submittedByName: cleanSingleLineText(1, 40),
    status: CustomCardStatus,
    createdAt: z.number().int().nonnegative(),
  })
  .strict()
export type CustomCardEntry = z.infer<typeof CustomCardEntry>

export const CustomCardModerateRequest = z
  .object({
    decision: z.enum(['approved', 'rejected']),
  })
  .strict()
export type CustomCardModerateRequest = z.infer<typeof CustomCardModerateRequest>

export const CustomCardListResponse = z
  .object({
    cards: z.array(CustomCardEntry).max(100),
  })
  .strict()
export type CustomCardListResponse = z.infer<typeof CustomCardListResponse>

export const LeaderboardResponse = z
  .object({
    roomCode: z.string().min(4).max(4),
    juryStandings: z.array(JuryStanding).max(64),
    bestBetPlayerName: z.string().min(1).max(40).nullable(),
    ending: RoundEnding,
  })
  .strict()
export type LeaderboardResponse = z.infer<typeof LeaderboardResponse>
