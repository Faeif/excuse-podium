import { readFileSync } from 'node:fs'
import { z } from 'zod'

const Count = z.number().int().positive()

export const CommunityRules = z.strictObject({
  /** What a present costs, and how much of it its creator gets. */
  gift: z
    .strictObject({ price: Count, toCreator: Count })
    .refine(({ price, toCreator }) => toCreator <= price),
  /** What each thing is worth in the order of the public page, and how fast a story sinks. */
  ranking: z.strictObject({
    play: z.number().nonnegative(),
    finish: z.number().nonnegative(),
    heart: z.number().nonnegative(),
    gravity: z.number().positive(),
  }),
  /** Below `atLeast` plays a story is not called popular. */
  popular: z.strictObject({ days: Count, atLeast: Count, stories: Count }),
  creatorsShown: Count,
})
export type CommunityRules = z.infer<typeof CommunityRules>

export const loadCommunityRules = (): CommunityRules =>
  CommunityRules.parse(
    JSON.parse(readFileSync(new URL('../community.json', import.meta.url), 'utf8')),
  )
