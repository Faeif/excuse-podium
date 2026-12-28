import { readSpeakerVoiceName, SpeakerVoice, VoiceAccent } from '@ep/contracts'
import { z } from 'zod'
import rawVoices from '../../../../../packages/scenarios/catalog/voices.json' with { type: 'json' }

const PortraitVoiceMeta = z.object({
  voice: z.string(),
  accent: VoiceAccent,
  gender: z.enum(['male', 'female']),
})

const BrowserVoices = z.object({
  portraits: z.record(z.string(), PortraitVoiceMeta),
  speakers: z.array(SpeakerVoice),
})

const parsed = BrowserVoices.parse(rawVoices)

export const CATALOG_SPEAKERS: readonly SpeakerVoice[] = parsed.speakers
export const PORTRAIT_VOICES: Readonly<Record<string, z.infer<typeof PortraitVoiceMeta>>> =
  parsed.portraits

/** Ordered list of distinct accents available in the direct speaker catalog. */
export const CATALOG_ACCENTS: readonly VoiceAccent[] = [
  ...new Set(CATALOG_SPEAKERS.map(({ accent }) => accent)),
]

const speakerById = new Map(CATALOG_SPEAKERS.map((speaker) => [speaker.id, speaker]))

export function findCatalogSpeaker(voice?: string): SpeakerVoice | undefined {
  const id = readSpeakerVoiceName(voice)
  return id ? speakerById.get(id) : undefined
}
