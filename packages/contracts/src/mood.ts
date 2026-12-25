import { z } from 'zod'

/** What somebody is in the mood for, whatever the story is about. */
export const STORY_MOODS = ['laugh', 'heart', 'heat', 'spooky', 'wild'] as const
export const StoryMood = z.enum(STORY_MOODS)
export type StoryMood = z.infer<typeof StoryMood>
