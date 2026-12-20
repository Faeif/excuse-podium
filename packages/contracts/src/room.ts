import { z } from 'zod'
import { RoomMode, RoomPhase } from './phase.ts'
import { cleanSingleLineText, Player, RawDisplayNameInput, RoomCode } from './player.ts'
import { EpochMs, GameRules, Locale, Slug } from './scenario.ts'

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
    aiScore: z.number().min(0).max(100),
    crowdScore: z.number().min(0).max(100),
    totalScore: z.number().min(0).max(100),
  })
  .strict()
export type ScoreEntry = z.infer<typeof ScoreEntry>

export const EPISODE_BLOCK_KINDS = ['scene', 'narrator', 'interlude', 'branch', 'ending'] as const
export const EpisodeBlockKind = z.enum(EPISODE_BLOCK_KINDS)
export type EpisodeBlockKind = z.infer<typeof EpisodeBlockKind>

export const EpisodeRunRef = z
  .object({
    episodeId: Slug,
    blockIndex: z.number().int().nonnegative(),
    blockKind: EpisodeBlockKind,
  })
  .strict()
export type EpisodeRunRef = z.infer<typeof EpisodeRunRef>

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
    sabotageCards: z.array(SabotageCardEntry).max(32),
    scores: z.array(ScoreEntry).max(16),
    rules: GameRules,
    readyPlayerIds: z.array(z.string().min(1).max(64)).max(16).optional(),
    episodeRun: EpisodeRunRef.nullable().optional(),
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
