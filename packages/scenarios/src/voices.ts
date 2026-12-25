import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AssetId, CastPose, Locale, VOICE_SOUNDS, VoiceStaging, VoiceTone } from '@ep/contracts'
import { z } from 'zod'
import { CATALOG_DIR } from './catalog.ts'

const VoiceName = z.string().regex(/^[A-Z][a-z]+$/)
/** What the voice provider calls a feeling or a sound. */
const Tag = z.string().regex(/^\[[a-z]+(?: [a-z]+)?\]$/)
const Way = VoiceStaging.pick({ tone: true, sound: true })

/** Who speaks for each picture, so a character sounds the way they look, and how. */
const StoryVoices = z
  .object({
    narrator: VoiceName,
    tones: z.record(VoiceTone, Tag),
    sounds: z.record(z.enum(VOICE_SOUNDS), Tag),
    /** Ways to say a line with this face. An empty one lets the words speak for themselves. */
    poses: z.partialRecord(CastPose, z.array(Way).min(2)),
    /** What people do while they talk, and how that sounds. The first that fits counts. */
    actions: z.array(
      Way.extend({ words: z.array(z.string().min(2)).min(1), pause: z.literal(true).optional() }),
    ),
    /** What people do that tells where their voice comes from. */
    places: z.array(
      VoiceStaging.pick({ through: true })
        .required()
        .extend({ words: z.array(z.string().min(2)).min(1) }),
    ),
    /** Said while somebody makes up their mind. */
    thinking: z.record(Locale, z.array(z.string().min(2)).min(1)),
    portraits: z.record(
      AssetId,
      z
        .object({
          voice: VoiceName,
          gender: z.enum(['male', 'female']),
          /** How they talk when nothing else says so. */
          manner: VoiceTone.optional(),
        })
        .strict(),
    ),
  })
  .strict()
export type StoryVoices = z.infer<typeof StoryVoices>

let cached: StoryVoices | null = null

export function loadStoryVoices(): StoryVoices {
  cached ??= StoryVoices.parse(JSON.parse(readFileSync(join(CATALOG_DIR, 'voices.json'), 'utf8')))
  return cached
}
