import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CatalogSeasonId, type Locale, StoryMood } from '@ep/contracts'
import { z } from 'zod'
import { CATALOG_DIR } from './catalog.ts'

const Text = z.object({ th: z.string().min(4), en: z.string().min(4) }).strict()

const WeeklyPromptItem = z
  .object({
    id: z.string().min(2),
    genre: CatalogSeasonId,
    mood: StoryMood,
    title: Text,
    brief: Text,
  })
  .strict()

type WeeklyPromptItem = z.infer<typeof WeeklyPromptItem>

let cached: WeeklyPromptItem[] | null = null

function loadPrompts(): WeeklyPromptItem[] {
  cached ??= z
    .array(WeeklyPromptItem)
    .min(1)
    .parse(JSON.parse(readFileSync(join(CATALOG_DIR, 'weekly-prompts.json'), 'utf8')))
  return cached
}

/** ISO week id (YYYY-Www) and UTC end of Sunday for a given timestamp. */
export function isoWeekWindow(now = new Date()): { week: string; endsAt: string; index: number } {
  const utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const day = utc.getUTCDay() || 7
  utc.setUTCDate(utc.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  const week = `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
  const sunday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  sunday.setUTCDate(sunday.getUTCDate() + (7 - day))
  sunday.setUTCHours(23, 59, 59, 999)
  return { week, endsAt: sunday.toISOString(), index: utc.getUTCFullYear() * 53 + weekNo }
}

export function activeWeeklyPrompt(locale: Locale, now = new Date()) {
  const prompts = loadPrompts()
  const { week, endsAt, index } = isoWeekWindow(now)
  const item = prompts[index % prompts.length] as WeeklyPromptItem
  return {
    week,
    endsAt,
    title: item.title[locale],
    brief: item.brief[locale],
    suggestedGenre: item.genre,
    suggestedMood: item.mood,
  }
}
