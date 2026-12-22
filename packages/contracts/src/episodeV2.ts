import { z } from 'zod'
import { StoryBlockNode, validateEpisodeReachability } from './episode.ts'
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
