import { z } from 'zod'
import { SoloTurnResponse } from './solo.ts'

/** Where a room is in the map of a made story, and what everybody has just seen happen. */
export const RoomStory = z
  .object({
    /** The published version this room started with. */
    version: z.number().int().positive(),
    /** Rounds played so far; 0 is the opening. */
    round: z.number().int().min(0),
    turn: SoloTurnResponse,
    /** At an ending: the opening, for playing the story once more. */
    again: SoloTurnResponse.optional(),
    /** Whose excuse decided the last round. Missing in the opening, or when nobody spoke. */
    champion: z
      .object({ name: z.string().min(1).max(40), points: z.number().int().min(0).max(1000) })
      .strict()
      .optional(),
    believed: z.boolean().optional(),
  })
  .strict()
export type RoomStory = z.infer<typeof RoomStory>
