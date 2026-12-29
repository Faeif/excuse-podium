import { z } from 'zod'
import { DEVICE_KINDS, ItemAction, StoryDevice } from './device.ts'
import { StoryPhone } from './phone.ts'
import { cleanSingleLineText } from './player.ts'
import { AssetId, Slug } from './scenario.ts'

export const ITEM_LIMITS = {
  inStory: 24,
  name: 40,
  note: 400,
  how: 140,
  hint: 120,
  deals: 6,
  map: 8,
} as const
const Id = Slug.max(40)

/** What a note is written on, which decides how it looks when somebody reads it. */
export const NOTE_KINDS = ['look', 'paper', 'phone'] as const

/** What using a tool looks and sounds like. What it is called and what it finds is up to the story. */
export const TOOL_KINDS = [
  'light',
  'uv',
  'look',
  'dust',
  'open',
  'force',
  'listen',
  'spirit',
] as const
export type ToolKind = (typeof TOOL_KINDS)[number]
export const StoryTool = z
  .object({
    kind: z.enum(TOOL_KINDS),
    /** How it is used, for a player who holds it for the first time. */
    how: cleanSingleLineText(0, ITEM_LIMITS.how).optional(),
  })
  .strict()
export type StoryTool = z.infer<typeof StoryTool>

/** What can be found, read, held up, used or given away, wherever it is. */
export const ItemFields = {
  id: Id,
  name: cleanSingleLineText(0, ITEM_LIMITS.name),
  asset: AssetId,
  /** What a player finds out by looking closely. */
  note: cleanSingleLineText(0, ITEM_LIMITS.note).optional(),
  as: z.enum(NOTE_KINDS).optional(),
  /** It is a phone, and this is what is on it. */
  phone: StoryPhone.optional(),
  /** Any interactive device (terminal, dossier, recorder, scanner, custom, or phone). */
  device: StoryDevice.optional(),
  /** Active use effect from the player's bag (consumable, meter delta, unlock, reply). */
  action: ItemAction.optional(),
  tool: StoryTool.optional(),
}

/** Something that lies nowhere: somebody hands it over, or it is hidden in something else. */
export const StoryItem = z.object(ItemFields).strict()
export type StoryItem = z.infer<typeof StoryItem>

/** What only comes to light with the right tool, the right code, or a second look. */
export const Hidden = z
  .object({
    gives: Id,
    /** The tool or key it takes. */
    with: Id.optional(),
    /** Passcode: 4 digits (legacy) or any Thai/English alphanumeric keyword up to 32 chars. */
    code: cleanSingleLineText(1, 32).optional(),
    /** Shown while it is still closed. */
    hint: cleanSingleLineText(0, ITEM_LIMITS.hint).optional(),
  })
  .strict()
export type Hidden = z.infer<typeof Hidden>

/** What a player holds in their hands or sees in their bag. */
export const HeldItem = StoryItem.omit({ phone: true, device: true })
  .extend({
    isPhone: z.literal(true).optional(),
    deviceKind: z.enum(DEVICE_KINDS).optional(),
  })
  .strict()
export type HeldItem = z.infer<typeof HeldItem>
export const held = ({ phone, device, ...item }: StoryItem): HeldItem => ({
  ...item,
  ...(phone && { isPhone: true as const }),
  ...(device && { deviceKind: device.kind }),
})

/** Marks in the memory of a play. */
export const goneFlag = (item: string) => `g-${item}`
export const doneFlag = (deal: string) => `d-${deal}`
export const beenFlag = (scene: string) => `v-${scene}`

/** What was found and not given away again. */
export const isInBag = (
  { clues, flags }: { clues: readonly string[]; flags: readonly string[] },
  id: string,
) => clues.includes(id) && !flags.includes(goneFlag(id))

/** Tools are picked up when they are found; everything else stays until it is given away. */
export const isLyingThere = (
  { clues, flags }: { clues: readonly string[]; flags: readonly string[] },
  { id, tool }: Pick<StoryItem, 'id' | 'tool'>,
) => !flags.includes(goneFlag(id)) && !(tool && clues.includes(id))
