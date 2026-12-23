import { z } from 'zod'
import { CreatedStory } from './createdStory.ts'
import { AssetId, Locale, Slug } from './scenario.ts'

/** A story in its creator's library. `version` is the published one, if any. */
export const SavedStory = z
  .object({
    id: z.uuid(),
    slug: z.uuid(),
    draft: CreatedStory,
    /** The creator has played it to an ending, which publishing asks for. */
    finished: z.boolean(),
    version: z.number().int().positive().nullable(),
  })
  .strict()
export type SavedStory = z.infer<typeof SavedStory>

export const StoryCard = SavedStory.omit({ draft: true })
  .extend({ title: z.string(), backdrop: AssetId, updatedAt: z.iso.datetime() })
  .strict()
export type StoryCard = z.infer<typeof StoryCard>

/** What anyone with the link sees before playing: nothing that gives the story away. */
export const StoryPoster = z
  .object({
    slug: z.uuid(),
    locale: Locale,
    title: z.string(),
    tagline: z.string(),
    backdrop: AssetId,
    cast: z.array(
      z.object({ id: Slug, name: z.string(), portrait: AssetId, about: z.string() }).strict(),
    ),
    endings: z.number().int().positive(),
  })
  .strict()
export type StoryPoster = z.infer<typeof StoryPoster>

/** Trying an excuse on one question of a story that may not even be saved yet. */
export const TryExcuseRequest = z
  .object({ story: CreatedStory, scene: Slug, text: z.string().trim().min(1).max(240) })
  .strict()
export type TryExcuseRequest = z.infer<typeof TryExcuseRequest>
