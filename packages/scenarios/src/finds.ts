import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Locale, StoryThing } from '@ep/contracts'
import { z } from 'zod'
import { CATALOG_DIR } from './catalog.ts'

const Bilingual = z.object({ th: z.string().min(1), en: z.string().min(1) }).strict()
const Find = StoryThing.omit({ name: true, note: true, phone: true })
  .extend({ act: z.number().int().min(1).max(5), name: Bilingual, note: Bilingual })
  .strict()

let known: Record<string, z.infer<typeof Find>[]> | null = null

/** What lies around in a written story: a hint about somebody, or proof of something. */
export function findsIn(storyId: string, locale: Locale): { act: number; thing: StoryThing }[] {
  known ??= z
    .record(z.string(), z.array(Find))
    .parse(JSON.parse(readFileSync(join(CATALOG_DIR, 'finds.json'), 'utf8')))
  return (known[storyId] ?? []).map(({ act, name, note, ...thing }) => ({
    act,
    thing: { ...thing, name: name[locale], note: note[locale] },
  }))
}
