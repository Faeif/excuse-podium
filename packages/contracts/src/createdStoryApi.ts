import { z } from 'zod'
import { CreatedStory } from './createdStory.ts'
import { StoryMood } from './mood.ts'
import { AssetId, Locale, Slug } from './scenario.ts'
import { CastPose } from './turn.ts'

const Cover = z.object({ backdrop: AssetId, portrait: AssetId, pose: CastPose })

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

/** `link`: only people with the link see it. `blocked`: nobody can open it any more. */
export const LISTING_STATES = ['link', 'waiting', 'listed', 'refused', 'blocked'] as const

export const StoryCard = SavedStory.omit({ draft: true })
  .extend({
    title: z.string(),
    backdrop: AssetId,
    updatedAt: z.iso.datetime(),
    plays: z.number().int().nonnegative(),
    hearts: z.number().int().nonnegative(),
    /** Who can find it, once there is a version of it. */
    listing: z.enum(LISTING_STATES),
  })
  .strict()
export type StoryCard = z.infer<typeof StoryCard>

/** What anyone with the link sees before playing: nothing that gives the story away. */
export const StoryPoster = z
  .object({
    slug: z.uuid(),
    locale: Locale,
    title: z.string(),
    tagline: z.string(),
    synopsis: z.string(),
    mood: StoryMood.nullable(),
    /** About how long one way through takes. */
    minutes: z.number().int().positive(),
    ...Cover.shape,
    cast: z.array(
      z.object({ id: Slug, name: z.string(), portrait: AssetId, about: z.string() }).strict(),
    ),
    endings: z.number().int().positive(),
    /** Whether a group can play it in a room too. */
    party: z.boolean(),
    remix: z.boolean(),
    adult: z.boolean(),
    basedOn: CreatedStory.shape.basedOn,
    /** The part before this one, which has to be finished first. */
    part: z
      .object({ number: z.number().int(), after: Slug, title: z.string() })
      .strict()
      .optional(),
    /** Who drew the pictures its creator brought. */
    artists: z.array(z.string()),
  })
  .strict()
export type StoryPoster = z.infer<typeof StoryPoster>

/** The same for a case of the game, which has an id of its own and no creator. */
export const CasePoster = StoryPoster.pick({
  title: true,
  tagline: true,
  synopsis: true,
  mood: true,
  minutes: true,
  backdrop: true,
  portrait: true,
  pose: true,
  cast: true,
  endings: true,
}).extend({ id: Slug })
export type CasePoster = z.infer<typeof CasePoster>
export const CaseList = z.object({ cases: z.array(CasePoster) }).strict()

/** Trying an excuse on one question of a story that may not even be saved yet. */
export const TryExcuseRequest = z
  .object({ story: CreatedStory, scene: Slug, text: z.string().trim().min(1).max(240) })
  .strict()
export type TryExcuseRequest = z.infer<typeof TryExcuseRequest>

const Counted = z
  .object({ id: Slug, name: z.string(), count: z.number().int().positive() })
  .strict()

/** How a published story does, for the person who wrote it. */
export const StoryPlays = z
  .object({
    plays: z.number().int().nonnegative(),
    finished: z.number().int().nonnegative(),
    remixes: z.number().int().nonnegative(),
    endings: z.array(Counted),
    /** Scenes where people left and did not come back. */
    stops: z.array(Counted),
  })
  .strict()
export type StoryPlays = z.infer<typeof StoryPlays>
