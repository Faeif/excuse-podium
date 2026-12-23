import { createHmac, timingSafeEqual } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Locale, type SoloTurnResponse } from '@ep/contracts'
import type { StoryVoices } from '@ep/scenarios'
import { z } from 'zod'
import { SONIOX_TTS_REST_URL } from './liveTalk.ts'
import { SONIOX_TTS_MODEL } from './voice.ts'

export const SOLO_VOICE_SAMPLE_RATE = 24_000
const LINE_TTL_MS = 24 * 60 * 60_000
export const SPEAK_TIMEOUT_MS = 25_000
/** Only a few lines can be spoken at once, and each takes a second or two. */
const BUSY_WAITS_MS = [300, 700, 1500]

const SpokenLine = z
  .object({ text: z.string().min(1), voice: z.string().min(1), locale: Locale, expMs: z.number() })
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
  nowMs = Date.now(),
): SoloTurnResponse['beats'] {
  return beats.map((beat) => {
    const portrait = cast.find(({ id }) => id === beat.who)?.portrait
    const voice = beat.who ? voices.portraits[portrait ?? '']?.voice : voices.narrator
    const said = spokenPart(beat.say)
    if (!voice || !/[\p{L}\p{N}]/u.test(said)) return beat
    const sound = beat.who && beat.pose ? voices.sounds[beat.pose] : undefined
    const text = sound ? `${sound} ${said}` : said
    return { ...beat, voice: signSpokenLine({ text, voice, locale }, secret, nowMs) }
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
