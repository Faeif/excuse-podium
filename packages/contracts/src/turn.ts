import { z } from 'zod'
import { cleanSingleLineText, DisplayName, RoomCode } from './player.ts'
import { Locale, Slug, StorageObjectKey } from './scenario.ts'

export const CAST_POSES = ['neutral', 'roast-laugh', 'shocked-rage', 'facepalm-done'] as const
export const CastPose = z.enum(CAST_POSES)
export type CastPose = z.infer<typeof CastPose>

const WordEntry = cleanSingleLineText(1, 40)
const TranscriptText = z
  .string()
  .refine((v) => !/[\p{Cc}\p{Cf}]/u.test(v), {
    message: 'transcript must not contain control or invisible characters',
  })
  .refine((v) => [...v].length <= 600, { message: 'transcript exceeds 600 characters' })

export const TurnRequest = z
  .object({
    turnId: z.string().min(1).max(64),
    roomCode: RoomCode,
    stageId: Slug,
    situationId: Slug,
    locale: Locale,
    seat: z.number().int().min(1).max(16),
    playerId: z.string().min(1).max(64),
    displayName: DisplayName,
    transcript: TranscriptText,
    audioClipKey: StorageObjectKey.nullable(),
    durationSeconds: z.number().min(0).max(60),
    mustWords: z.array(WordEntry).max(6),
    bannedWords: z.array(WordEntry).max(6),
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
  })
  .strict()
export type CastReplyContract = z.infer<typeof CastReplyContract>

export const TurnResponse = z
  .object({
    turnId: z.string().min(1).max(64),
    roomCode: RoomCode,
    seat: z.number().int().min(1).max(16),
    transcript: TranscriptText,
    replies: z.array(CastReplyContract).length(3),
    leadTtsAudioKey: StorageObjectKey.nullable(),
    detScore: z.number().min(-50).max(50),
    aiScore: z.number().min(0).max(100),
    injectionDetected: z.boolean(),
    matchedMustWords: z.array(WordEntry).max(6),
    hitBannedWords: z.array(WordEntry).max(6),
  })
  .strict()
export type TurnResponse = z.infer<typeof TurnResponse>
