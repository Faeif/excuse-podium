import { z } from 'zod'

/** Asked once, when somebody opens the first story that is only for adults. */
export const Birthday = z.object({ born: z.iso.date() }).strict()
export type Birthday = z.infer<typeof Birthday>

export const Age = z.object({ age: z.enum(['unknown', 'minor', 'adult']) }).strict()
export type Age = z.infer<typeof Age>
