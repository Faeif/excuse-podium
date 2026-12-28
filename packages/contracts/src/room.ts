import { z } from 'zod'
import { EpisodeRunState } from './episode.ts'
import { SharedEpisode } from './episodeV2.ts'
import { RoomMode, RoomPhase } from './phase.ts'
import { cleanSingleLineText, Player, RawDisplayNameInput, RoomCode } from './player.ts'
import { ROOM_PEOPLE, RoomDoor } from './roomDoor.ts'
import { RoomPacing } from './roomPacing.ts'
import { RoomScoring } from './roomScoring.ts'
import { RoomStory } from './roomStory.ts'
import {
  AssetId,
  ChallengePrompt,
  EpochMs,
  GameRules,
  Locale,
  RoomFormat,
  RoundFlow,
  Slug,
  StorageObjectKey,
  TurnOrder,
} from './scenario.ts'
import { TranscriptText } from './turn.ts'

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

export const ChallengeSelection = z
  .object({
    seat: z.number().int().min(1).max(16),
    challengeId: Slug,
    autoPicked: z.boolean(),
  })
  .strict()
export type ChallengeSelection = z.infer<typeof ChallengeSelection>

export const RECORDING_LEVEL_INTERVAL_MS = 1000
export const RECORDING_LEVEL_HISTORY = 8
export const RecordingLevel = z.number().int().min(0).max(100)
export const RecordingLevelRequest = z
  .object({ recordingId: z.number().int().nonnegative(), level: RecordingLevel })
  .strict()

export const RecordingSeat = z
  .object({
    seat: z.number().int().min(1).max(16),
    status: z.enum(['recording', 'uploaded', 'typed', 'failed']),
    levels: z.array(RecordingLevel).max(RECORDING_LEVEL_HISTORY).optional(),
    levelAt: EpochMs.optional(),
  })
  .strict()
export type RecordingSeat = z.infer<typeof RecordingSeat>

export const RecordingWindow = z
  .object({
    id: z.number().int().nonnegative(),
    stage: z.enum(['capturing', 'finalizing']),
    captureEndsAt: EpochMs,
  })
  .strict()

export const ScoreEntry = z
  .object({
    playerId: z.string().min(1).max(64),
    aiScore: z.number().int().min(0).max(1000),
    crowdScore: z.number().int().min(0).max(1000),
    totalScore: z.number().int().min(0).max(1000),
    /** Set once a runoff vote is in; the room's pick outranks the points. */
    runoffVotes: z.number().int().nonnegative().nullish(),
    mysteryHidden: z.boolean(),
    titles: z.array(cleanSingleLineText(1, 40)).max(4),
  })
  .strict()
export type ScoreEntry = z.infer<typeof ScoreEntry>

type RankedScore = Pick<ScoreEntry, 'aiScore' | 'totalScore' | 'runoffVotes'>

/** Best first. */
export const compareScores = (a: RankedScore | undefined, b: RankedScore | undefined): number =>
  (b?.runoffVotes ?? 0) - (a?.runoffVotes ?? 0) ||
  (b?.totalScore ?? 0) - (a?.totalScore ?? 0) ||
  (b?.aiScore ?? 0) - (a?.aiScore ?? 0)

export const RoomSnapshot = z
  .object({
    code: RoomCode,
    mode: RoomMode,
    locale: Locale,
    stageId: Slug,
    /** Set when the room plays a player-made episode; public fields only, everyone in the room gets it. */
    customEpisode: SharedEpisode.optional(),
    /** Set when that episode has a map to follow from round to round. */
    story: RoomStory.optional(),
    door: RoomDoor.optional(),
    situationId: Slug.optional(),
    twistId: Slug.optional(),
    phase: RoomPhase,
    seq: z.number().int().nonnegative(),
    serverNow: EpochMs,
    phaseEndsAt: EpochMs.nullable(),
    players: z.array(Player).max(64),
    activeDefendantSeat: z.number().int().min(1).max(16).nullable(),
    readyPlayerIds: z.array(z.string().min(1).max(64)).max(16),
    sabotageRound: z.number().int().nonnegative().default(0),
    challengeRound: z.number().int().nonnegative().default(0),
    challengeSelections: z.array(ChallengeSelection).max(16).default([]),
    recordingSeats: z.array(RecordingSeat).max(16).default([]),
    recordingWindow: RecordingWindow.nullable().optional(),
    believabilityPole: z.number().int().min(-100).max(100),
    sabotageCards: z.array(SabotageCardEntry).max(32),
    scores: z.array(ScoreEntry).max(16),
    episodeRun: EpisodeRunState.nullable(),
    rules: GameRules,
  })
  .strict()
  .superRefine((snap, ctx) => {
    const chSeats = snap.challengeSelections.map((s) => s.seat)
    if (chSeats.length !== new Set(chSeats).size) {
      ctx.addIssue({
        code: 'custom',
        path: ['challengeSelections'],
        message: 'challengeSelections contains duplicate seats',
      })
    }
    const recSeats = snap.recordingSeats.map((s) => s.seat)
    if (recSeats.length !== new Set(recSeats).size) {
      ctx.addIssue({
        code: 'custom',
        path: ['recordingSeats'],
        message: 'recordingSeats contains duplicate seats',
      })
    }
  })
export type RoomSnapshot = z.infer<typeof RoomSnapshot>

export const CreateRoomRequest = z
  .object({
    stageId: Slug,
    locale: Locale.default('th'),
    mode: RoomMode.default('party'),
    flow: RoundFlow.optional(),
    turnOrder: TurnOrder.optional(),
    format: RoomFormat.optional(),
    scoring: RoomScoring.optional(),
    pacing: RoomPacing.optional(),
    maxPeople: z.number().int().min(ROOM_PEOPLE.min).max(ROOM_PEOPLE.max).optional(),
    isListed: z.boolean().optional(),
  })
  .strict()
export type CreateRoomRequest = z.infer<typeof CreateRoomRequest>

export const JoinRoomRequest = z
  .object({
    displayName: RawDisplayNameInput,
    preferredRole: z.enum(['defendant', 'jury']).default('jury'),
    avatarId: AssetId.optional(),
    /** Made up by the device, so that somebody sent away cannot simply come back in. */
    deviceId: z.uuid().optional(),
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

export const SabotageThrowResponse = z
  .object({ snapshot: RoomSnapshot, card: SabotageCardEntry, reassigned: z.boolean() })
  .strict()
export type SabotageThrowResponse = z.infer<typeof SabotageThrowResponse>

export const RecordingStatusRequest = z
  .object({
    recordingId: z.number().int().nonnegative(),
    status: z.enum(['uploaded', 'typed', 'failed']),
    objectKey: StorageObjectKey.optional(),
    transcript: TranscriptText.optional(),
  })
  .strict()
  .superRefine((recording, ctx) => {
    if ((recording.status === 'uploaded') !== Boolean(recording.objectKey)) {
      ctx.addIssue({ code: 'custom', message: 'uploaded recordings require an objectKey' })
    }
    if (
      recording.status === 'typed'
        ? !recording.transcript?.trim()
        : recording.status === 'failed' && recording.transcript !== undefined
    ) {
      ctx.addIssue({ code: 'custom', message: 'transcript does not match the recording status' })
    }
  })
export type RecordingStatusRequest = z.infer<typeof RecordingStatusRequest>

export const ChallengePickRequest = z.object({ challengeId: Slug }).strict()
export type ChallengePickRequest = z.infer<typeof ChallengePickRequest>

export const ChallengePickResponse = z
  .object({ snapshot: RoomSnapshot, selection: ChallengeSelection })
  .strict()
export type ChallengePickResponse = z.infer<typeof ChallengePickResponse>

export const TwistPickRequest = z.object({ twistId: Slug }).strict()
export type TwistPickRequest = z.infer<typeof TwistPickRequest>

export const TwistPickResponse = z.object({ snapshot: RoomSnapshot, twistId: Slug }).strict()
export type TwistPickResponse = z.infer<typeof TwistPickResponse>

export const ChallengeOptionsResponse = z
  .object({
    challengeRound: z.number().int().nonnegative(),
    phaseEndsAt: EpochMs,
    options: z.array(ChallengePrompt).min(1).max(16),
    selected: ChallengeSelection.nullable(),
  })
  .strict()
export type ChallengeOptionsResponse = z.infer<typeof ChallengeOptionsResponse>
