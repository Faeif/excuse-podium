import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Locale, type SoloTurnResponse } from '@ep/contracts'
import type { SoloStory, StoryVoices } from '@ep/scenarios'
import { z } from 'zod'
import { SONIOX_TTS_REST_URL } from './liveTalk.ts'
import { questionAt } from './soloJudge.ts'
import { SONIOX_TTS_MODEL } from './voice.ts'

export const SOLO_VOICE_SAMPLE_RATE = 24_000
const LINE_TTL_MS = 24 * 60 * 60_000
export const SPEAK_TIMEOUT_MS = 25_000
/** Only a few lines can be spoken at once, and each takes a second or two. */
const BUSY_WAITS_MS = [300, 700, 1500]

const BYTES_PER_MS = (SOLO_VOICE_SAMPLE_RATE * 2) / 1000
/** Finished lines measured 60 to 118 ms a letter, and all end in at least 50 ms of pure zeros. */
const MIN_MS_PER_LETTER = 45
const CLOSING_SILENCE_MS = 50

const SpokenLine = z
  .object({
    text: z.string().min(1),
    voice: z.string().min(1),
    locale: Locale,
    expMs: z.number(),
    /** Written in the script, so the next player hears the very same words. */
    written: z.boolean().optional(),
  })
  .strict()
export type SpokenLine = z.infer<typeof SpokenLine>

const seal = (payload: string, secret: string) =>
  createHmac('sha256', secret).update(`solo-voice:${payload}`).digest('base64url')

/** Only lines this server wrote can be spoken, or anyone could have it read out anything. */
export function signSpokenLine(line: Omit<SpokenLine, 'expMs'>, secret: string, nowMs: number) {
  const payload = Buffer.from(JSON.stringify({ ...line, expMs: nowMs + LINE_TTL_MS })).toString(
    'base64url',
  )
  return `${payload}.${seal(payload, secret)}`
}

export function readSpokenLine(token: string, secret: string, nowMs: number): SpokenLine | null {
  const [payload = '', signature = ''] = token.split('.')
  const expected = Buffer.from(seal(payload, secret))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  const line = SpokenLine.parse(JSON.parse(Buffer.from(payload, 'base64url').toString()))
  return line.expMs > nowMs ? line : null
}

/** Stage directions are for reading, not for saying. */
const spokenPart = (say: string) =>
  say
    .replace(/\([^()]*\)|\*[^*]*\*|\[[^\]]*\]/g, ' ')
    .replace(/["“”<>*_#[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Gives every line except the player's own a voice that fits who says it. */
export function voiceBeats(
  { beats, cast }: Pick<SoloTurnResponse, 'beats' | 'cast'>,
  voices: StoryVoices,
  locale: Locale,
  secret: string,
  written: ReadonlySet<string>,
  nowMs = Date.now(),
): SoloTurnResponse['beats'] {
  return beats.map((beat) => {
    const portrait = cast.find(({ id }) => id === beat.who)?.portrait
    const voice = beat.who ? voices.portraits[portrait ?? '']?.voice : voices.narrator
    const said = spokenPart(beat.say)
    if (!voice || !/[\p{L}\p{N}]/u.test(said)) return beat
    const sound = beat.who && beat.pose ? voices.sounds[beat.pose] : undefined
    const text = sound ? `${sound} ${said}` : said
    return {
      ...beat,
      voice: signSpokenLine({ text, voice, locale, written: written.has(beat.say) }, secret, nowMs),
    }
  })
}

/** The lines the story itself brings, which are worth keeping once spoken. */
export const writtenLines = (story: SoloStory) =>
  new Set(
    story.nodes.flatMap((node) => {
      if (node.kind === 'scene') return node.lines.map(({ say }) => say)
      const question = questionAt(node)
      if (!question) return []
      const { options, say } = question
      return [...options, ...(say ? [say.believed, say.doubted] : [])].flatMap(
        ({ reply }) => reply?.say ?? [],
      )
    }),
  )

/** Changes with the words, the voice or the model, so an edited line is spoken again. */
export function spokenLineFile({ text, voice, locale }: SpokenLine): string {
  const made = [SONIOX_TTS_MODEL, SOLO_VOICE_SAMPLE_RATE, voice, text]
  return `${locale}/${createHash('sha256').update(JSON.stringify(made)).digest('hex')}.pcm`
}

/** The voice provider cannot tell us that it stopped halfway, and a cut line would be kept forever. */
function isWholeLine(sound: Buffer, text: string): boolean {
  if (sound.length < text.length * MIN_MS_PER_LETTER * BYTES_PER_MS) return false
  return sound.subarray(-CLOSING_SILENCE_MS * BYTES_PER_MS).every((byte) => byte === 0)
}

/** Passes the sound on untouched, and saves it before the reply ends: afterwards the CPU is gone. */
export function keepWholeLine(
  text: string,
  save: (sound: Uint8Array<ArrayBuffer>) => Promise<void>,
) {
  const heard: Uint8Array[] = []
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      heard.push(chunk)
      controller.enqueue(chunk)
    },
    async flush() {
      const sound = Buffer.concat(heard)
      if (sound.length % 2 === 0 && isWholeLine(sound, text)) await save(new Uint8Array(sound))
    },
  })
}

/** Raw samples, passed on as they are made so the character starts talking right away. */
export async function speakLine(
  { text, voice, locale }: SpokenLine,
  apiKey: string,
  hangUp: AbortSignal,
  fetchFn: typeof fetch = fetch,
): Promise<ReadableStream<Uint8Array> | null> {
  const signal = AbortSignal.any([hangUp, AbortSignal.timeout(SPEAK_TIMEOUT_MS)])
  const ask = () =>
    fetchFn(SONIOX_TTS_REST_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: SONIOX_TTS_MODEL,
        language: locale,
        voice,
        audio_format: 'pcm_s16le',
        sample_rate: SOLO_VOICE_SAMPLE_RATE,
        text,
      }),
      signal,
    })
  let response = await ask()
  for (const waitMs of BUSY_WAITS_MS) {
    if (response.status !== 429) break
    await sleep(waitMs, undefined, { signal })
    response = await ask()
  }
  if (!response.ok) throw new Error(`voice provider answered ${response.status}`)
  return response.body
}
