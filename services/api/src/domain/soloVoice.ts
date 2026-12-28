import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { fillPast, Locale, type SoloTurnResponse } from '@ep/contracts'
import type { SoloStory, StoryVoices } from '@ep/scenarios'
import { z } from 'zod'
import { SONIOX_TTS_REST_URL } from './liveTalk.ts'
import { questionAt } from './soloJudge.ts'
import { SONIOX_TTS_MODEL } from './voice.ts'
import { directWords, speakerFor, throughOf } from './voiceDirection.ts'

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
    /** Character speaking pace multiplier forwarded to TTS when non-default. */
    speed: z.number().min(0.7).max(1.3).optional(),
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

/** Who speaks a story, and in which language. */
export interface Speakers {
  cast: readonly { id: string; portrait?: string | undefined; voice?: string | undefined }[]
  voices: StoryVoices
  /** The voices its creator cloned that can be used. */
  cloned?: readonly string[] | undefined
  locale: Locale
  secret: string
}

/** Gives every line except the player's own a voice that fits who says it. */
export function voiceBeats(
  beats: SoloTurnResponse['beats'],
  { cast, voices, cloned, locale, secret }: Speakers,
  written: ReadonlySet<string>,
  nowMs = Date.now(),
): SoloTurnResponse['beats'] {
  let lastTag: string | undefined
  return beats.map((beat) => {
    const member = cast.find(({ id }) => id === beat.who)
    const speaker = beat.who
      ? member && speakerFor(member, voices, cloned, locale)
      : { voice: voices.narrator, manner: undefined, speed: undefined }
    const words = speaker && directWords(beat, voices, { manner: speaker.manner, lastTag })
    if (!speaker || !words) return beat
    const { voice, speed } = speaker
    const { text } = words
    lastTag = words.tag
    const through = beat.who && !beat.stage?.voice?.through && throughOf(beat.say, voices)
    return {
      ...beat,
      ...(through && { stage: { ...beat.stage, voice: { ...beat.stage?.voice, through } } }),
      voice: signSpokenLine(
        {
          text,
          voice,
          locale,
          ...(speed !== undefined && speed !== 1 && { speed }),
          written: written.has(beat.say),
        },
        secret,
        nowMs,
      ),
    }
  })
}

/** What the listener says while making up their mind, so the wait is part of the scene. */
export function thinkAloud(
  { cast, voices, cloned, locale, secret }: Speakers,
  who: string,
  turn: number,
  nowMs = Date.now(),
): string | undefined {
  const member = cast.find(({ id }) => id === who)
  const speaker = member && speakerFor(member, voices, cloned, locale)
  const sounds = voices.thinking[locale]
  const text = sounds[turn % sounds.length]
  if (!speaker || !text) return undefined
  const { voice, speed } = speaker
  return signSpokenLine(
    { text, voice, locale, ...(speed !== undefined && speed !== 1 && { speed }), written: true },
    secret,
    nowMs,
  )
}

const writtenLinesCache = new WeakMap<SoloStory, ReadonlySet<string>>()

/** The lines the story itself brings (every branch, deal, opening and default fallback), cached O(1) per story. */
export function writtenLines(story: SoloStory): ReadonlySet<string> {
  const cached = writtenLinesCache.get(story)
  if (cached) return cached
  const raw: string[] = [
    ...(story.follows?.openings.flatMap(({ lines }) => lines.map(({ say }) => say)) ?? []),
    ...story.nodes.flatMap((node) => {
      if (node.kind === 'scene') return node.lines.map(({ say }) => say)
      const question = questionAt(node)
      if (!question) return []
      const { options, say, deals = [], prompt } = question
      return [
        ...(prompt ? [prompt] : []),
        ...[...options, ...deals, ...(say ? [say.believed, say.doubted] : [])].flatMap(
          ({ reply }) => reply?.say ?? [],
        ),
      ]
    }),
  ]
  const kept = new Set<string>()
  for (const line of raw) {
    kept.add(line)
    // Also cache the default fallback when a player has no personal past; personalized substitutions stay uncached.
    const fallback = fillPast(line)
    if (fallback !== line) kept.add(fallback)
  }
  writtenLinesCache.set(story, kept)
  return kept
}

/** Where lines of a cloned voice are kept, so that they go when the voice does. */
export const clonedVoiceShelf = (voice: string) => `cloned/${voice}/`

/** Changes with the words, the voice, speed or the model, so an edited line is spoken again. */
export function spokenLineFile({ text, voice, locale, speed }: SpokenLine): string {
  const made =
    speed !== undefined && speed !== 1
      ? [SONIOX_TTS_MODEL, SOLO_VOICE_SAMPLE_RATE, voice, speed, text]
      : [SONIOX_TTS_MODEL, SOLO_VOICE_SAMPLE_RATE, voice, text]
  const shelf = z.uuid().safeParse(voice).success ? clonedVoiceShelf(voice) : ''
  return `${shelf}${locale}/${createHash('sha256').update(JSON.stringify(made)).digest('hex')}.pcm`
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
  onSettled?: (sound: Uint8Array<ArrayBuffer> | null) => void,
) {
  const heard: Uint8Array[] = []
  let settled = false
  const settle = (value: Uint8Array<ArrayBuffer> | null) => {
    if (settled) return
    settled = true
    onSettled?.(value)
  }
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      heard.push(chunk)
      controller.enqueue(chunk)
    },
    async flush() {
      const sound = Buffer.concat(heard)
      if (sound.length % 2 === 0 && isWholeLine(sound, text)) {
        const whole = new Uint8Array(sound)
        settle(whole)
        await save(whole)
      } else {
        settle(null)
      }
    },
  })
}

/** Raw samples, passed on as they are made so the character starts talking right away. */
export async function speakLine(
  { text, voice, locale, speed }: SpokenLine,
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
        ...(speed !== undefined && { speed }),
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
