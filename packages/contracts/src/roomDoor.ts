import { z } from 'zod'
import { SharedEpisode } from './episodeV2.ts'
import { RoomCode } from './player.ts'
import { Locale, Slug } from './scenario.ts'

/** People who play, without the host's own chair; a room itself never holds more than 64. */
export const ROOM_PEOPLE = { min: 2, max: 63 } as const
/** Everybody on their own screen speaks, so more than this would mean a long wait. */
export const OWN_SCREEN_SPEAKERS = 6

const MaxPeople = z.number().int().min(ROOM_PEOPLE.min).max(ROOM_PEOPLE.max)

/** Who may come in. A room without a door is open to everyone with the code. */
export const RoomDoor = z
  .object({
    maxPeople: MaxPeople,
    /** Listed for strangers, who need no code. */
    isListed: z.boolean(),
    isLocked: z.boolean(),
  })
  .strict()
export type RoomDoor = z.infer<typeof RoomDoor>

export const DoorChange = RoomDoor.partial().strict()
export type DoorChange = z.infer<typeof DoorChange>

export const OpenRoom = z
  .object({
    code: RoomCode,
    stageId: Slug,
    locale: Locale,
    customEpisode: SharedEpisode.optional(),
    isPlaying: z.boolean(),
    people: z.number().int().nonnegative(),
    maxPeople: MaxPeople,
  })
  .strict()
export type OpenRoom = z.infer<typeof OpenRoom>

export const OpenRooms = z.object({ rooms: z.array(OpenRoom).max(30) }).strict()
export type OpenRooms = z.infer<typeof OpenRooms>
