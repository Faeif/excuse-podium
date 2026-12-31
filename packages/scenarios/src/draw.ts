import { readFileSync } from 'node:fs'
import { CastPose, type PictureKind } from '@ep/contracts'
import { z } from 'zod'

const Count = z.number().int().positive()
const Text = z.string().min(1)
const Fields = z.record(z.string(), z.string())
const perKind = <T extends z.ZodType>(item: T) => z.strictObject({ character: item, place: item })

export const DrawRules = z.strictObject({
  timeoutMs: Count,
  perHour: Count,
  /** How many the AI may have drawn for one message in the chat. */
  perMessage: Count,
  models: z
    .array(
      z.strictObject({
        id: Text,
        name: Text,
        /** What a picture costs, whatever the model asked for it in the end. */
        coins: perKind(Count),
        coinsPerReference: Count,
        ask: perKind(Fields),
      }),
    )
    .min(1),
  shape: perKind(Fields),
  /** Pictures from the game that show how it is drawn. */
  style: perKind(z.array(Text).min(1)),
  prompts: z.strictObject({
    character: Text,
    place: Text,
    pose: Text,
    look: Text,
    styleOnly: perKind(Text),
    workFrom: Text,
  }),
  poses: z.record(CastPose.exclude(['neutral']), Text),
  /** Named Style Bibles replacing legacy comedy-only art direction. */
  stylePresets: z.record(Text, Text).optional(),
  /** 8-emotion prompt map for Frontia-style Character Expression Matrix. */
  matrixEmotions: z.record(Text, Text).optional(),
})
export type DrawRules = z.infer<typeof DrawRules>

const fileAt = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url))

export const loadDrawRules = (): DrawRules =>
  DrawRules.parse(JSON.parse(fileAt('draw.json').toString('utf8')))

export const loadDrawStyle = ({ style }: DrawRules): Record<PictureKind, Uint8Array[]> => ({
  character: style.character.map(fileAt),
  place: style.place.map(fileAt),
})
