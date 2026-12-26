import { z } from 'zod'
import { Hidden, ITEM_LIMITS, ItemFields } from './item.ts'

export const THING_LIMITS = {
  inScene: 10,
  name: ITEM_LIMITS.name,
  note: ITEM_LIMITS.note,
  minSize: 3,
  maxSize: 90,
} as const

/** What the player does to find out about it. The place offers what its things ask for. */
export const THING_ACTS = [
  'look',
  'read',
  'listen',
  'smell',
  'touch',
  'open',
  'watch',
  'dig',
] as const
export type ThingAct = (typeof THING_ACTS)[number]

/** Something that lies in a place: a clue, a letter, or just furniture. */
export const StoryThing = z
  .object({
    ...ItemFields,
    /** The middle of its lower edge, in percent of the picture of the place. */
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    /** How tall it is, in percent of the picture's height. */
    size: z.number().min(THING_LIMITS.minSize).max(THING_LIMITS.maxSize),
    /** Degrees, clockwise. */
    turn: z.number().min(-180).max(180).optional(),
    flip: z.literal(true).optional(),
    act: z.enum(THING_ACTS).optional(),
    /** Hangs or lies flat, so it throws no shadow at its foot. */
    flat: z.literal(true).optional(),
    /** There is more to it than one sees at first. */
    hidden: Hidden.optional(),
  })
  .strict()
export type StoryThing = z.infer<typeof StoryThing>

/** A thing on stage. What is on a phone travels once per turn, not with every line. */
export const PlacedThing = StoryThing.omit({ phone: true })
  .extend({ isPhone: z.literal(true).optional() })
  .strict()
export type PlacedThing = z.infer<typeof PlacedThing>

export function placed({ phone, ...thing }: StoryThing): PlacedThing {
  return { ...thing, ...(phone && { isPhone: true as const }) }
}

interface Examined {
  note?: string | undefined
  phone?: unknown
  isPhone?: boolean | undefined
  tool?: unknown
}
/** Without any of these it is only decoration. */
export const canTake = ({ note, phone, isPhone, tool }: Examined) =>
  Boolean(note || phone || isPhone || tool)
export const canExamine = ({ hidden, ...thing }: Examined & { hidden?: unknown }) =>
  Boolean(hidden) || canTake(thing)
