import { z } from 'zod'
import { CommentText } from './comments.ts'
import { EpisodeRunState } from './episode.ts'
import { RoomPhase } from './phase.ts'
import { DisplayName, Player, RoomCode } from './player.ts'
import {
  RECORDING_LEVEL_HISTORY,
  RecordingLevel,
  RecordingSeat,
  RecordingWindow,
  RoomSnapshot,
  SabotageCardEntry,
  ScoreEntry,
} from './room.ts'
import { AssetId, EpochMs, Slug } from './scenario.ts'
import { TurnResponse } from './turn.ts'

const EventMeta = {
  roomCode: RoomCode,
  seq: z.number().int().nonnegative(),
  serverNow: EpochMs,
}

export const SSEEvent = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('room.snapshot'),
      ...EventMeta,
      snapshot: RoomSnapshot,
    })
    .strict(),
  z
    .object({
      type: z.literal('phase.changed'),
      ...EventMeta,
      phase: RoomPhase,
      situationId: Slug.optional(),
      twistId: Slug.optional(),
      phaseEndsAt: EpochMs.nullable(),
      activeDefendantSeat: z.number().int().min(1).max(16).nullable(),
      sabotageRound: z.number().int().nonnegative().nullable().optional(),
      recordingWindow: RecordingWindow.nullable().optional(),
      recordingSeats: z.array(RecordingSeat).max(16).nullable().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal('player.joined'),
      ...EventMeta,
      player: Player,
    })
    .strict(),
  z
    .object({
      type: z.literal('player.left'),
      ...EventMeta,
      playerId: z.string().min(1).max(64),
      reason: z.enum(['disconnect', 'kicked', 'left']),
    })
    .strict(),
  z
    .object({
      type: z.literal('player.ready'),
      ...EventMeta,
      playerId: z.string().min(1).max(64),
      readyPlayerIds: z.array(z.string().min(1).max(64)).max(16),
    })
    .strict(),
  z
    .object({
      type: z.literal('card.thrown'),
      ...EventMeta,
      card: SabotageCardEntry,
      reassigned: z.boolean(),
    })
    .strict(),
  z
    .object({
      type: z.literal('challenge.picked'),
      ...EventMeta,
      seat: z.number().int().min(1).max(16),
      challengeId: Slug,
      autoPicked: z.boolean(),
    })
    .strict(),
  z
    .object({
      type: z.literal('recording.level'),
      ...EventMeta,
      recordingId: z.number().int().nonnegative(),
      seat: z.number().int().min(1).max(16),
      levels: z.array(RecordingLevel).max(RECORDING_LEVEL_HISTORY),
    })
    .strict(),
  z
    .object({
      type: z.literal('recording.status'),
      ...EventMeta,
      seat: z.number().int().min(1).max(16),
      status: z.enum(['uploaded', 'typed', 'failed']),
    })
    .strict(),
  z
    .object({
      type: z.literal('turn.scored'),
      ...EventMeta,
      result: TurnResponse,
      score: ScoreEntry.nullish(),
    })
    .strict(),
  z
    .object({
      type: z.literal('vote.updated'),
      ...EventMeta,
      seat: z.number().int().min(1).max(16),
      capCount: z.number().int().nonnegative(),
      savedCount: z.number().int().nonnegative(),
      score: ScoreEntry.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal('reaction.burst'),
      ...EventMeta,
      stickerId: AssetId,
      count: z.number().int().min(1).max(50),
      poleDelta: z.number().int().min(-50).max(50),
    })
    .strict(),
  z
    .object({
      type: z.literal('comment.posted'),
      ...EventMeta,
      displayName: DisplayName,
      text: CommentText,
    })
    .strict(),
  z
    .object({
      type: z.literal('episode.blockChanged'),
      ...EventMeta,
      episodeRun: EpisodeRunState,
    })
    .strict(),
  z
    .object({
      type: z.literal('room.closed'),
      ...EventMeta,
      reason: z.enum(['host_closed', 'idle_timeout', 'finished']),
    })
    .strict(),
])
export type SSEEvent = z.infer<typeof SSEEvent>
