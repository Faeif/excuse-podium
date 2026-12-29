import { z } from 'zod'
import { cleanSingleLineText, DisplayName, RoomCode } from './player.ts'
import { Locale, Slug, StorageObjectKey } from './scenario.ts'

export const CAST_POSES = ['neutral', 'roast-laugh', 'shocked-rage', 'facepalm-done'] as const
export const CastPose = z.enum(CAST_POSES)
export type CastPose = z.infer<typeof CastPose>

export const TURN_INPUT_METHODS = ['voice', 'text', 'choice'] as const
export const TurnInputMethod = z.enum(TURN_INPUT_METHODS)
export type TurnInputMethod = z.infer<typeof TurnInputMethod>

export const TURN_STAMPS = ['saved', 'cap', 'chaos'] as const
export const TurnStamp = z.enum(TURN_STAMPS)
export type TurnStamp = z.infer<typeof TurnStamp>

const WordEntry = cleanSingleLineText(1, 40)
export const TranscriptText = z
  .string()
  .refine((v) => !/[\p{Cc}\p{Cf}]/u.test(v), {
    message: 'transcript must not contain control or invisible characters',
  })
  .refine((v) => [...v].length <= 600, { message: 'transcript exceeds 600 characters' })

export const BannedCardRef = z
  .object({
    word: WordEntry,
    thrownByPlayerId: z.string().min(1).max(64),
  })
  .strict()
export type BannedCardRef = z.infer<typeof BannedCardRef>

export const SnipedHit = z
  .object({
    word: WordEntry,
    thrownByPlayerId: z.string().min(1).max(64),
    bonusPoints: z.number().int().positive(),
  })
  .strict()
export type SnipedHit = z.infer<typeof SnipedHit>

export const TurnRequest = z
  .object({
    turnId: z.string().min(1).max(64),
    roomCode: RoomCode,
    stageId: Slug,
    situationId: Slug,
    twistId: Slug.optional(),
    locale: Locale,
    seat: z.number().int().min(1).max(16),
    playerId: z.string().min(1).max(64),
    displayName: DisplayName,
    inputMethod: TurnInputMethod,
    transcript: TranscriptText,
    audioClipKey: StorageObjectKey.nullable(),
    audioClipUrl: z.url().startsWith('https://storage.googleapis.com/').max(2048).optional(),
    durationSeconds: z.number().min(0).max(60),
    mustWords: z.array(WordEntry).max(6),
    bannedWords: z.array(WordEntry).max(6),
    bannedCards: z.array(BannedCardRef).max(6),
    previousTurnsSummary: z.array(cleanSingleLineText(1, 140)).max(3),
    challengeId: Slug.nullable(),
  })
  .strict()
export type TurnRequest = z.infer<typeof TurnRequest>

export const CastReplyContract = z
  .object({
    castId: Slug,
    line: cleanSingleLineText(1, 140),
    score: z.number().min(0).max(10),
    scoreDelta: z.number().int().min(-30).max(30),
    pose: CastPose,
    provider: z.string().min(1).max(64),
    fallback: z.boolean(),
    /** Optional per-judge synthesized voice clip key so every cast member speaks in Showtime. */
    ttsAudioKey: StorageObjectKey.nullish(),
  })
  .strict()
export type CastReplyContract = z.infer<typeof CastReplyContract>

const Mark = z.number().min(0).max(10)

export const TurnScoreBreakdown = z
  .object({
    /** Integer points from each judge (e.g. 0..20 each for 3 judges, up to 60 total). */
    judgePoints: z.array(z.number().int().min(0).max(60)).min(1).max(3),
    /** Maximum points each judge can award (20 for 3 judges, 30 for 2, 60 for 1). */
    judgeMax: z.number().int().min(1).max(60),
    judgesTotal: z.number().int().min(0).max(60),
    /** Deterministic pacing bonus for speaking within 3..16s (+5 or 0). */
    durationBonus: z.number().int().min(0).max(20),
    /** Deterministic bonus for matched must-say words. */
    mustBonus: z.number().int().min(0).max(50),
    /** Deterministic penalty for hit banned words (<= 0). */
    bannedPenalty: z.number().int().min(-50).max(0),
    /** Challenge bonus earned (+10 / +20, or 0). */
    challengeBonus: z.number().int().min(0).max(50),
    /** Maximum score before crowd vote (default 85). */
    aiMax: z.number().int().min(0).max(100),
    /** Maximum crowd vote bonus added in RESULTS (default 15). */
    crowdMax: z.number().int().min(0).max(100),
    /** Overall maximum score (100). */
    maxTotal: z.number().int().min(1).max(1000),
  })
  .strict()
export type TurnScoreBreakdown = z.infer<typeof TurnScoreBreakdown>

export const TurnResponse = z
  .object({
    turnId: z.string().min(1).max(64),
    roomCode: RoomCode,
    seat: z.number().int().min(1).max(16),
    transcript: TranscriptText,
    replies: z.array(CastReplyContract).min(1).max(3),
    leadTtsAudioKey: StorageObjectKey.nullable(),
    detScore: z.number().min(-50).max(50),
    inputMultiplier: z.number().gt(0).max(2),
    aiScore: z.number().int().min(0).max(1000),
    stamp: TurnStamp,
    injectionDetected: z.boolean(),
    matchedMustWords: z.array(WordEntry).max(6),
    hitBannedWords: z.array(WordEntry).max(6),
    snipedHits: z.array(SnipedHit).max(6),
    /** Points earned, 0 for a miss, null when there was no challenge or nobody could judge it. */
    challengeBonus: z.number().int().min(0).max(1000).nullable().default(null),
    /** Transparent 0..100 Hybrid Additive receipt for UI display. */
    scoreBreakdown: TurnScoreBreakdown.nullish(),
    /** What the judges thought of each quality, when the room asked them to look at each. */
    marks: z
      .strictObject({ believable: Mark, funny: Mark, creative: Mark, inCharacter: Mark })
      .nullish(),
  })
  .strict()
export type TurnResponse = z.infer<typeof TurnResponse>
