import { z } from 'zod'
import { EpisodeRunState } from './episode.ts'
import { RoomMode, RoomPhase } from './phase.ts'
import { cleanSingleLineText, Player, RawDisplayNameInput, RoomCode } from './player.ts'
import { AssetId, EpochMs, GameRules, Locale, Slug } from './scenario.ts'

export const SabotageCardEntry = z
  .object({
    id: z.string().min(1).max(64),
    kind: z.enum(['must', 'banned']),
    word: cleanSingleLineText(1, 40),
    targetSeat: z.number().int().min(1).max(16),
    thrownByPlayerId: z.string().min(1).max(64),
  })
  .strict()
export type SabotageCardEntry = z.infer<typeof SabotageCardEntry>

export const ScoreEntry = z
  .object({
    playerId: z.string().min(1).max(64),
    aiScore: z.number().int().min(0).max(1000),
    crowdScore: z.number().int().min(0).max(1000),
    totalScore: z.number().int().min(0).max(1000),
    mysteryHidden: z.boolean(),
    titles: z.array(cleanSingleLineText(1, 40)).max(4),
  })
  .strict()
export type ScoreEntry = z.infer<typeof ScoreEntry>

export const RoomSnapshot = z
  .object({
    code: RoomCode,
    mode: RoomMode,
    locale: Locale,
    stageId: Slug,
    phase: RoomPhase,
    seq: z.number().int().nonnegative(),
    serverNow: EpochMs,
    phaseEndsAt: EpochMs.nullable(),
    players: z.array(Player).max(64),
    activeDefendantSeat: z.number().int().min(1).max(16).nullable(),
    readyPlayerIds: z.array(z.string().min(1).max(64)).max(16),
    believabilityPole: z.number().int().min(-100).max(100),
    sabotageCards: z.array(SabotageCardEntry).max(32),
    scores: z.array(ScoreEntry).max(16),
    episodeRun: EpisodeRunState.nullable(),
    rules: GameRules,
  })
  .strict()
export type RoomSnapshot = z.infer<typeof RoomSnapshot>

export const CreateRoomRequest = z
  .object({
    stageId: Slug,
    locale: Locale.default('th'),
    mode: RoomMode.default('party'),
  })
  .strict()
export type CreateRoomRequest = z.infer<typeof CreateRoomRequest>

export const JoinRoomRequest = z
  .object({
    displayName: RawDisplayNameInput,
    preferredRole: z.enum(['defendant', 'jury']).default('jury'),
    avatarId: AssetId.optional(),
  })
  .strict()
export type JoinRoomRequest = z.infer<typeof JoinRoomRequest>

export const JoinRoomResponse = z
  .object({
    roomCode: RoomCode,
    player: Player,
    playerToken: z.string().min(16).max(512),
    snapshot: RoomSnapshot,
  })
  .strict()
export type JoinRoomResponse = z.infer<typeof JoinRoomResponse>
