import { z } from 'zod'
import { DEVICE_KINDS } from './device.ts'
import { Hidden, ITEM_LIMITS, ItemFields } from './item.ts'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'
import { STAGE_SOUNDS } from './staging.ts'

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

/** A way on to another scene. */
export const Door = z
  .object({
    to: Slug.max(40),
    /** The key it takes. The player keeps it. */
    with: Slug.max(40).optional(),
    code: Hidden.shape.code,
    /** Shown while it is locked. */
    hint: Hidden.shape.hint,
  })
  .strict()
export type Door = z.infer<typeof Door>

/** A radio, a fan, a lamp: something with a switch. Its note is found out by turning it on. */
export const TurnsOn = z
  .object({
    /** Heard again and again while it is on. */
    sound: z.enum(STAGE_SOUNDS).optional(),
    /** It lights up a dark place. */
    lights: z.literal(true).optional(),
  })
  .strict()
export type TurnsOn = z.infer<typeof TurnsOn>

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
    door: Door.optional(),
    turnsOn: TurnsOn.optional(),
    /** What the helper of the story says to somebody who is stuck here. */
    tip: cleanSingleLineText(0, ITEM_LIMITS.hint).optional(),
  })
  .strict()
export type StoryThing = z.infer<typeof StoryThing>

/** A thing on stage. What is on a phone or device travels once per turn, not with every line. */
export const PlacedThing = StoryThing.omit({ phone: true, device: true })
  .extend({
    isPhone: z.literal(true).optional(),
    deviceKind: z.enum(DEVICE_KINDS).optional(),
  })
  .strict()
export type PlacedThing = z.infer<typeof PlacedThing>

export function placed({ phone, device, ...thing }: StoryThing): PlacedThing {
  return {
    ...thing,
    ...(phone && { isPhone: true as const }),
    ...(device && { deviceKind: device.kind }),
  }
}

interface Examined {
  note?: string | undefined
  phone?: unknown
  isPhone?: boolean | undefined
  device?: unknown
  deviceKind?: string | undefined
  action?: unknown
  tool?: unknown
  turnsOn?: unknown
}
/** Without any of these it is only decoration. */
export const canTake = ({
  note,
  phone,
  isPhone,
  device,
  deviceKind,
  action,
  tool,
  turnsOn,
}: Examined) =>
  Boolean(note || phone || isPhone || device || deviceKind || action || tool || turnsOn)
export const canExamine = ({
  hidden,
  door,
  ...thing
}: Examined & { hidden?: unknown; door?: unknown }) => Boolean(hidden || door) || canTake(thing)

/** Enough to see by in a dark place, once it is found. */
export const givesLight = ({ tool, turnsOn }: Pick<StoryThing, 'tool' | 'turnsOn'>) =>
  tool?.kind === 'light' || tool?.kind === 'uv' || turnsOn?.lights === true

/** What a thing is usually like, and what it does, when somebody puts it in a place. */
export interface ThingDefaults
  extends Partial<Pick<StoryThing, 'act' | 'as' | 'tool' | 'turnsOn' | 'flat'>> {
  /** Percent of the picture's height. */
  size: number
  /** It is a way on, once somebody says where to. */
  leads?: true
}

/** By the name of its picture. One that somebody brought themselves is taken for something one can pick up. */
export function readThingDefaults(groups: Record<string, Record<string, unknown>>) {
  const all = Object.assign({}, ...Object.values(groups)) as Record<string, ThingDefaults>
  return (asset: string): ThingDefaults => all[asset.replace(/^prop\./, '')] ?? { size: 14 }
}

/** What a new thing is given when nobody says otherwise. */
export function jobOf({ leads: _, ...job }: ThingDefaults): Partial<StoryThing> {
  return job
}
