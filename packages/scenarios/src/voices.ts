import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AssetId, CastPose } from '@ep/contracts'
import { z } from 'zod'
import { CATALOG_DIR } from './catalog.ts'

const VoiceName = z.string().regex(/^[A-Z][a-z]+$/)

/** Who speaks for each picture, so a character sounds the way they look. */
const StoryVoices = z
  .object({
    narrator: VoiceName,
    /** A sound the voice makes before a line said with this expression. */
    sounds: z.partialRecord(CastPose, z.string().regex(/^\[[a-z]+\]$/)),
    portraits: z.record(
      AssetId,
      z.object({ voice: VoiceName, gender: z.enum(['male', 'female']) }).strict(),
    ),
  })
  .strict()
export type StoryVoices = z.infer<typeof StoryVoices>

let cached: StoryVoices | null = null

export function loadStoryVoices(): StoryVoices {
  cached ??= StoryVoices.parse(JSON.parse(readFileSync(join(CATALOG_DIR, 'voices.json'), 'utf8')))
  return cached
}
