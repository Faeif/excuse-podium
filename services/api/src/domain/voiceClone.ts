import { z } from 'zod'
import type { ClonedVoiceStatus } from '../adapters/clonedVoices.ts'
import { detectTtsLanguage, SONIOX_TTS_REST_URL, sanitizeSpokenTextForTts } from './liveTalk.ts'
import { SONIOX_TTS_MODEL, SONIOX_VOICES_URL } from './voice.ts'

export const MIN_VOICE_CLONE_BYTES = 4_096
export const MAX_VOICE_CLONE_BYTES = 15 * 1024 * 1024
const MAX_PREVIEW_AUDIO_BYTES = 393_216

export const ALLOWED_VOICE_CLONE_MIMES: Record<string, string> = {
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/webm': 'webm',
  'audio/webm;codecs=opus': 'webm',
  'audio/ogg': 'ogg',
  'audio/ogg;codecs=opus': 'ogg',
}

export function normalizeCloneAudioMime(raw: string): string | null {
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (normalized in ALLOWED_VOICE_CLONE_MIMES) return normalized
  const base = normalized.split(';')[0] ?? ''
  return base in ALLOWED_VOICE_CLONE_MIMES ? base : null
}

const safeText = (minCodePoints: number, maxCodePoints: number) =>
  z
    .string()
    .refine((v) => !/[\p{Cc}\p{Cf}]/u.test(v), { message: 'no control or invisible chars' })
    .transform((v) =>
      v
        .normalize('NFC')
        .replace(/\u0e4d\u0e32/g, '\u0e33')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .refine((v) => {
      const len = [...v].length
      return len >= minCodePoints && len <= maxCodePoints
    }, 'invalid length')

export const VoiceCloneMetadataSchema = z
  .object({
    name: safeText(2, 48),
    consentConfirmed: z.literal(true),
  })
  .strict()

export const VoicePreviewRequestSchema = z
  .object({
    text: safeText(2, 160),
    audioTag: z.enum(['none', '[whispering]', '[excited]', '[playful]', '[warm]']).default('none'),
  })
  .strict()

export interface SonioxVoiceModelEntry {
  model?: string
  status?: string
  error_type?: string | null
  error_message?: string | null
}

export interface SonioxVoiceApiResponse {
  id?: string
  name?: string
  filename?: string
  created_at?: string
  models?: SonioxVoiceModelEntry[]
}

export function extractSonioxModelStatus(
  models: readonly SonioxVoiceModelEntry[] | undefined,
  targetModel: string = SONIOX_TTS_MODEL,
): { status: ClonedVoiceStatus; errorMessage: string | null } {
  if (!models || models.length === 0) {
    return { status: 'processing', errorMessage: null }
  }
  const match = models.find((m) => m.model === targetModel) ?? models[0]
  const raw = match?.status
  const errMsg = match?.error_message ?? match?.error_type ?? null
  if (raw === 'ready') return { status: 'ready', errorMessage: null }
  if (raw === 'failed') return { status: 'failed', errorMessage: errMsg ?? 'voice_clone_failed' }
  if (raw === 'not_computed') return { status: 'not_computed', errorMessage: null }
  return { status: 'processing', errorMessage: null }
}

export class SonioxVoiceCloneError extends Error {
  readonly httpStatus: number
  readonly code: string

  constructor(httpStatus: number, code: string, message: string) {
    super(message)
    this.httpStatus = httpStatus
    this.code = code
  }
}

export async function createSonioxClonedVoice(params: {
  sonioxApiKey: string
  name: string
  audioBytes: Uint8Array
  mimeType: string
  filename?: string
  fetchFn?: typeof fetch
}): Promise<{
  voiceId: string
  name: string
  status: ClonedVoiceStatus
  errorMessage: string | null
}> {
  const doFetch = params.fetchFn ?? fetch
  const ext = ALLOWED_VOICE_CLONE_MIMES[params.mimeType] ?? 'webm'
  const safeFilename = params.filename?.replace(/[^a-zA-Z0-9._-]/g, '_') || `voice-sample.${ext}`

  const form = new FormData()
  form.set('name', params.name)
  const copy = new Uint8Array(params.audioBytes.byteLength)
  copy.set(params.audioBytes)
  form.set('file', new Blob([copy], { type: params.mimeType }), safeFilename)

  const res = await doFetch(SONIOX_VOICES_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${params.sonioxApiKey}` },
    body: form,
    signal: AbortSignal.timeout(30_000),
  })

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '')
    const lower = bodyText.toLowerCase()
    if (res.status === 400 || lower.includes('too_long') || lower.includes('invalid_audio')) {
      throw new SonioxVoiceCloneError(
        400,
        lower.includes('too_long') ? 'VOICE_AUDIO_TOO_LONG' : 'VOICE_INVALID_AUDIO',
        bodyText.slice(0, 200) || 'Invalid voice audio sample',
      )
    }
    throw new SonioxVoiceCloneError(
      502,
      'UPSTREAM_VOICE_CLONE_ERROR',
      `Soniox voice clone failed (${res.status}): ${bodyText.slice(0, 200)}`,
    )
  }

  const data = (await res.json()) as SonioxVoiceApiResponse
  if (!data.id) {
    throw new SonioxVoiceCloneError(502, 'UPSTREAM_VOICE_CLONE_ERROR', 'Missing voice id')
  }
  const { status, errorMessage } = extractSonioxModelStatus(data.models)
  return {
    voiceId: data.id,
    name: data.name ?? params.name,
    status,
    errorMessage,
  }
}

export async function fetchSonioxClonedVoice(params: {
  sonioxApiKey: string
  voiceId: string
  fetchFn?: typeof fetch
}): Promise<{ status: ClonedVoiceStatus; errorMessage: string | null } | null> {
  const doFetch = params.fetchFn ?? fetch
  const res = await doFetch(`${SONIOX_VOICES_URL}/${encodeURIComponent(params.voiceId)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${params.sonioxApiKey}` },
    signal: AbortSignal.timeout(6_000),
  })
  if (!res.ok) return null
  const data = (await res.json()) as SonioxVoiceApiResponse
  return extractSonioxModelStatus(data.models)
}

export async function deleteSonioxClonedVoice(params: {
  sonioxApiKey: string
  voiceId: string
  fetchFn?: typeof fetch
}): Promise<boolean> {
  const doFetch = params.fetchFn ?? fetch
  const res = await doFetch(`${SONIOX_VOICES_URL}/${encodeURIComponent(params.voiceId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${params.sonioxApiKey}` },
    signal: AbortSignal.timeout(8_000),
  })
  return res.ok || res.status === 404
}

export async function synthesizeClonedVoicePreview(params: {
  sonioxApiKey: string
  voiceId: string
  text: string
  audioTag?: 'none' | '[whispering]' | '[excited]' | '[playful]' | '[warm]'
  fetchFn?: typeof fetch
}): Promise<string | null> {
  const doFetch = params.fetchFn ?? fetch
  const clean = sanitizeSpokenTextForTts(params.text, 150)
  if (!clean) return null
  const prefix = params.audioTag && params.audioTag !== 'none' ? `${params.audioTag} ` : ''

  const res = await doFetch(SONIOX_TTS_REST_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.sonioxApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: SONIOX_TTS_MODEL,
      language: detectTtsLanguage(clean),
      voice: params.voiceId,
      audio_format: 'mp3',
      speed: 1.0,
      silence_reduction: true,
      text: `${prefix}${clean}`,
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) return null
  const ct = res.headers.get('content-type') ?? ''
  if (!ct.toLowerCase().startsWith('audio/')) return null
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length === 0 || buf.length > MAX_PREVIEW_AUDIO_BYTES) return null
  return `data:audio/mpeg;base64,${buf.toString('base64')}`
}
