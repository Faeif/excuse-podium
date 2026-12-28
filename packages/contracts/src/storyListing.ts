import { z } from 'zod'
import { CatalogSeasonId } from './catalog.ts'
import { CreatedStory } from './createdStory.ts'
import { LISTING_STATES, StoryPoster } from './createdStoryApi.ts'
import { cleanSingleLineText } from './player.ts'

export const REPORT_KINDS = [
  'sexual',
  'violent',
  'hateful',
  'realPerson',
  'stolen',
  'other',
] as const
const NOTE_LETTERS = 300

const Note = cleanSingleLineText(1, NOTE_LETTERS)

export const StoryListing = z
  .object({ state: z.enum(LISTING_STATES), reason: z.string().nullable() })
  .strict()
export type StoryListing = z.infer<typeof StoryListing>

/** The colour of the ring around a creator's face. */
export const CREATOR_FRAMES = ['marquee', 'onair', 'saved', 'logic', 'chaos', 'drama'] as const
export const CreatorFrame = z.enum(CREATOR_FRAMES)
export type CreatorFrame = z.infer<typeof CreatorFrame>

export const ListedStory = StoryPoster.pick({
  slug: true,
  locale: true,
  title: true,
  tagline: true,
  mood: true,
  minutes: true,
  backdrop: true,
  portrait: true,
  pose: true,
  adult: true,
  party: true,
})
  .extend({
    genre: CatalogSeasonId.nullable(),
    creator: z
      .object({ id: z.uuid(), name: z.string(), face: z.string(), frame: CreatorFrame })
      .strict()
      .nullable(),
    plays: z.number().int().nonnegative(),
    turns: z.number().int().nonnegative().optional(),
    hearts: z.number().int().nonnegative(),
  })
  .strict()
export type ListedStory = z.infer<typeof ListedStory>

export const ListedPage = z
  .object({
    stories: z.array(ListedStory),
    /** Where the next page begins, if there is one. */
    next: z.string().nullable(),
  })
  .strict()
export type ListedPage = z.infer<typeof ListedPage>

export const StoryReport = z.object({ kind: z.enum(REPORT_KINDS), note: Note.optional() }).strict()
export type StoryReport = z.infer<typeof StoryReport>

export const ReviewItem = z
  .object({
    slug: z.uuid(),
    version: z.number().int().positive(),
    state: z.enum(LISTING_STATES),
    story: CreatedStory,
    reports: z.array(
      z.object({ kind: z.enum(REPORT_KINDS), note: z.string().nullable() }).strict(),
    ),
  })
  .strict()
export type ReviewItem = z.infer<typeof ReviewItem>

/** `keep` leaves the story where it is and closes the reports. */
export const ReviewDecision = z
  .object({
    version: z.number().int().positive(),
    decision: z.enum(['list', 'keep', 'refuse', 'block']),
    reason: Note.optional(),
  })
  .strict()
export type ReviewDecision = z.infer<typeof ReviewDecision>
