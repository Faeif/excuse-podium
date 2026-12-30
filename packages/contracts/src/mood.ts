import { z } from 'zod'

/** What somebody is in the mood for, whatever the story is about. */
export const STORY_MOODS = ['laugh', 'heart', 'heat', 'spooky', 'wild'] as const
export const StoryMood = z.enum(STORY_MOODS)
export type StoryMood = z.infer<typeof StoryMood>

/** High-level creative format tags so UGC spans anime, webtoon, chat-RP, viral 2.5D, RPG, learning labs, and party games. */
export const STORY_FORMATS = [
  'anime-vn',
  'webtoon',
  'chat-rp',
  'viral-shorts',
  'rpg-battle',
  'learning-lab',
  'mystery-escape',
  'party-social',
] as const
export const StoryFormat = z.enum(STORY_FORMATS)
export type StoryFormat = z.infer<typeof StoryFormat>
