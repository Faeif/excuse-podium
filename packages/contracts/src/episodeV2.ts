import { z } from 'zod'
import { RemixPolicy, StoryBlockNode, validateEpisodeReachability } from './episode.ts'
import { Slug, StageSpec } from './scenario.ts'

export const StoryBoard = z
  .array(StoryBlockNode)
  .min(1)
  .superRefine((blocks, ctx) => {
    for (const message of validateEpisodeReachability(blocks).errors) {
      ctx.addIssue({ code: 'custom', message })
    }
  })
export const EpisodeV2 = StageSpec.safeExtend({
  storyBoard: StoryBoard,
  status: z.enum(['draft', 'published']),
  shareSlug: Slug,
})
export type EpisodeV2 = z.infer<typeof EpisodeV2>

export const CustomEpisode = EpisodeV2.safeExtend({
  format: z.enum(['party', 'storytelling']),
  remixPolicy: RemixPolicy.optional(),
  unlisted: z.boolean().default(false),
  secrets: z.array(Slug).optional(),
  hiddenLore: z.string().max(600).optional(),
  secretEndings: z.array(Slug).optional(),
})
  .strict()
  .transform((e) => ({
    ...e,
    remixPolicy: e.remixPolicy ?? (e.format === 'party' ? 'full' : 'template'),
  }))
export type CustomEpisode = z.output<typeof CustomEpisode>
