import { z } from 'zod'
import { RoomPhase } from './phase.ts'
import { DisplayName } from './player.ts'
import { Slug } from './scenario.ts'

export const VOTE_CHOICES = ['cap', 'saved'] as const
export const VoteChoice = z.enum(VOTE_CHOICES)
export type VoteChoice = z.infer<typeof VoteChoice>

export const REACTION_STICKER_CONFIG = {
  'sticker.cross': { key: 'cap', poleDelta: -4 },
  'sticker.check': { key: 'saved', poleDelta: 4 },
  'sticker.fire': { key: 'fire', poleDelta: -2 },
  'sticker.masks': { key: 'shameless', poleDelta: -3 },
} as const

export const REACTION_STICKER_IDS = [
  'sticker.cross',
  'sticker.check',
  'sticker.fire',
  'sticker.masks',
] as const
export const ReactionStickerId = z.enum(REACTION_STICKER_IDS)
export type ReactionStickerId = z.infer<typeof ReactionStickerId>

export const PredictRequest = z
  .object({
    targetSeat: z.number().int().min(1).max(16),
  })
  .strict()
export type PredictRequest = z.infer<typeof PredictRequest>

export const PredictResponse = z
  .object({
    targetSeat: z.number().int().min(1).max(16),
    predictionCount: z.number().int().nonnegative(),
  })
  .strict()
export type PredictResponse = z.infer<typeof PredictResponse>

export const VoteRequest = z
  .object({
    seat: z.number().int().min(1).max(16),
    choice: VoteChoice,
  })
  .strict()
export type VoteRequest = z.infer<typeof VoteRequest>

export const VoteResponse = z
  .object({
    seat: z.number().int().min(1).max(16),
    phase: z.enum(['SHOWTIME', 'RUNOFF']),
    capCount: z.number().int().nonnegative(),
    savedCount: z.number().int().nonnegative(),
    myVote: VoteChoice,
  })
  .strict()
export type VoteResponse = z.infer<typeof VoteResponse>

export const MAX_REACTION_COUNT = 10
export const ReactionRequest = z
  .object({
    stickerId: ReactionStickerId,
    count: z.number().int().min(1).max(MAX_REACTION_COUNT).default(1),
  })
  .strict()
export type ReactionRequest = z.infer<typeof ReactionRequest>

export const ReactionResponse = z
  .object({
    accepted: z.number().int().nonnegative(),
    stickerId: ReactionStickerId,
    poleDelta: z.number().int().min(-50).max(50),
  })
  .strict()
export type ReactionResponse = z.infer<typeof ReactionResponse>

export const JurySnipeEntry = z
  .object({
    word: z.string().min(1).max(40),
    targetSeat: z.number().int().min(1).max(16),
    bonusPoints: z.number().int().nonnegative(),
    castId: Slug.optional(),
  })
  .strict()
export type JurySnipeEntry = z.infer<typeof JurySnipeEntry>

export const JuryStanding = z
  .object({
    playerId: z.string().min(1).max(64),
    displayName: DisplayName,
    predictedSeat: z.number().int().min(1).max(16).nullable(),
    predictCorrect: z.boolean(),
    rankBonus: z.number().int().nonnegative().default(0),
    predictBonus: z.number().int().nonnegative(),
    snipeCount: z.number().int().nonnegative(),
    snipeBonus: z.number().int().nonnegative(),
    totalBonus: z.number().int().nonnegative(),
    rank: z.number().int().min(1).max(64),
  })
  .strict()
export type JuryStanding = z.infer<typeof JuryStanding>

export const RunoffDecision = z
  .object({
    needsRunoff: z.boolean(),
    gap: z.number().nonnegative(),
    threshold: z.number().nonnegative(),
    finalistSeats: z.array(z.number().int().min(1).max(16)).max(2),
  })
  .strict()
export type RunoffDecision = z.infer<typeof RunoffDecision>

export const VoteStatusResponse = z
  .object({
    phase: RoomPhase,
    myPredictionSeat: z.number().int().min(1).max(16).nullable(),
    myVoteBySeat: z.record(z.string(), VoteChoice),
    tallies: z.record(
      z.string(),
      z
        .object({
          capCount: z.number().int().nonnegative(),
          savedCount: z.number().int().nonnegative(),
        })
        .strict(),
    ),
    runoff: RunoffDecision,
    mySnipes: z.array(JurySnipeEntry).max(16),
    juryStandings: z.array(JuryStanding).max(64),
  })
  .strict()
export type VoteStatusResponse = z.infer<typeof VoteStatusResponse>

export type ScoreCandidate = {
  seat: number
  score: number
}

/**
 * Pure runoff trigger check using the room's configured `rules.scoring.runoffGap`.
 * Routes to RUNOFF when the top two defendants differ strictly by less than `runoffGap`.
 */
export function computeRunoffDecision(
  candidates: readonly ScoreCandidate[],
  runoffGap: number,
): RunoffDecision {
  const threshold = Math.max(0, runoffGap)
  if (candidates.length < 2) {
    return {
      needsRunoff: false,
      gap: 0,
      threshold,
      finalistSeats: candidates.map((c) => c.seat),
    }
  }
  const sorted = [...candidates].sort((a, b) => b.score - a.score || a.seat - b.seat)
  const first = sorted[0]
  const second = sorted[1]
  if (!first || !second) {
    return { needsRunoff: false, gap: 0, threshold, finalistSeats: [] }
  }
  const gap = Math.max(0, first.score - second.score)
  return {
    needsRunoff: gap < threshold,
    gap,
    threshold,
    finalistSeats: [first.seat, second.seat],
  }
}

export type JuryStandingInput = {
  jurors: ReadonlyArray<{ playerId: string; displayName: string }>
  predictions: Record<string, number>
  winnerSeat: number | null
  snipesByPlayerId: Record<string, ReadonlyArray<{ bonusPoints: number }>>
  juryTop: readonly number[]
  predictCorrectBonus: number
}

export function computeJuryStandings(input: JuryStandingInput): JuryStanding[] {
  const rows = input.jurors.map((juror) => {
    const predictedSeat = input.predictions[juror.playerId] ?? null
    const predictCorrect =
      input.winnerSeat !== null && predictedSeat !== null && predictedSeat === input.winnerSeat
    const predictBonus = predictCorrect ? Math.max(0, input.predictCorrectBonus) : 0
    const snipes = input.snipesByPlayerId[juror.playerId] ?? []
    const snipeBonus = snipes.reduce((sum, hit) => sum + Math.max(0, hit.bonusPoints), 0)
    return {
      playerId: juror.playerId,
      displayName: juror.displayName,
      predictedSeat: predictedSeat,
      predictCorrect,
      predictBonus,
      snipeCount: snipes.length,
      snipeBonus,
      totalBonus: predictBonus + snipeBonus,
      rank: 1,
    }
  })

  rows.sort(
    (a, b) =>
      b.totalBonus - a.totalBonus ||
      b.snipeCount - a.snipeCount ||
      a.displayName.localeCompare(b.displayName, 'th'),
  )

  return rows.map((row, index) => {
    const prev = rows[index - 1]
    const rank = prev && prev.totalBonus === row.totalBonus ? prev.rank : index + 1
    row.rank = rank
    const rankBonus =
      input.winnerSeat !== null && row.totalBonus > 0
        ? Math.max(0, input.juryTop[rank - 1] ?? 0)
        : 0
    return { ...row, rankBonus, totalBonus: row.totalBonus + rankBonus }
  })
}
