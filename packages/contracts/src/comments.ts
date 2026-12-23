import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'

/** The wire limit; each room's rules set the tighter one players see. */
export const CommentText = cleanSingleLineText(1, 60)

export const CommentRequest = z.object({ text: CommentText }).strict()
export type CommentRequest = z.infer<typeof CommentRequest>

export const CommentResponse = z
  .object({ text: CommentText, cooldownSeconds: z.number().positive() })
  .strict()
export type CommentResponse = z.infer<typeof CommentResponse>
