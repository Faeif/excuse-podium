import { z } from 'zod'

export const VOICE_CLONE_COST_COINS = 50
export const VOICE_CLONE_MIN_SEC = 5
export const VOICE_CLONE_RECOMMENDED_MIN_SEC = 10
export const VOICE_CLONE_RECOMMENDED_MAX_SEC = 30
export const VOICE_CLONE_HARD_MAX_SEC = 120
export const VOICE_CLONE_MAX_BYTES = 15 * 1024 * 1024

export const ClonedVoiceStatusSchema = z.enum(['not_computed', 'processing', 'ready', 'failed'])

export const ClonedVoiceItemSchema = z.object({
  voiceId: z.string(),
  userId: z.string(),
  name: z.string(),
  status: ClonedVoiceStatusSchema,
  errorMessage: z.string().nullable(),
  consentConfirmed: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type ClonedVoiceItem = z.infer<typeof ClonedVoiceItemSchema>

export const ClonedVoicesListSchema = z.object({
  configured: z.boolean(),
  costCoins: z.number(),
  voices: z.array(ClonedVoiceItemSchema),
})

export const ClonedVoiceEnvelopeSchema = z.object({
  voice: ClonedVoiceItemSchema,
})

export const VoicePreviewEnvelopeSchema = z.object({
  voiceId: z.string(),
  audioUrl: z.string(),
})

export type ClipQualityStatus = 'good' | 'too_short' | 'too_long' | 'too_quiet' | 'too_large'

export function evaluateClipQuality(params: {
  durationSec: number | null
  sizeBytes: number
  peakLevel?: number | null
}): ClipQualityStatus {
  if (params.sizeBytes > VOICE_CLONE_MAX_BYTES) return 'too_large'
  if (params.durationSec !== null && params.durationSec > VOICE_CLONE_HARD_MAX_SEC) {
    return 'too_long'
  }
  if (params.durationSec !== null && params.durationSec < VOICE_CLONE_MIN_SEC) {
    return 'too_short'
  }
  if (params.peakLevel !== undefined && params.peakLevel !== null && params.peakLevel < 0.02) {
    return 'too_quiet'
  }
  return 'good'
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export interface VoicePreviewPreset {
  id: 'calm' | 'playful' | 'whisper'
  labelKey: 'voiceClone.presetCalm' | 'voiceClone.presetPlayful' | 'voiceClone.presetWhisper'
  textKey:
    | 'voiceClone.previewTextCalm'
    | 'voiceClone.previewTextPlayful'
    | 'voiceClone.previewTextWhisper'
  audioTag: 'none' | '[playful]' | '[whispering]'
}

export const CLONE_PREVIEW_PRESETS: readonly VoicePreviewPreset[] = [
  {
    id: 'calm',
    labelKey: 'voiceClone.presetCalm',
    textKey: 'voiceClone.previewTextCalm',
    audioTag: 'none',
  },
  {
    id: 'playful',
    labelKey: 'voiceClone.presetPlayful',
    textKey: 'voiceClone.previewTextPlayful',
    audioTag: '[playful]',
  },
  {
    id: 'whisper',
    labelKey: 'voiceClone.presetWhisper',
    textKey: 'voiceClone.previewTextWhisper',
    audioTag: '[whispering]',
  },
] as const

export function findStoredRoomBearerToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i)
      if (k?.startsWith('ep:roomToken:')) {
        const val = window.sessionStorage.getItem(k)
        if (val) return val
      }
    }
  } catch {
    return null
  }
  return null
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = findStoredRoomBearerToken()
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  }
}

export async function fetchClonedVoices(apiBase = '') {
  const res = await fetch(`${apiBase}/api/voices/cloned`, {
    credentials: 'include',
    headers: authHeaders(),
    signal: AbortSignal.timeout(8_000),
  })
  if (res.status === 401) return { unauthorized: true as const }
  if (!res.ok) throw new Error(`list cloned voices ${res.status}`)
  const data = ClonedVoicesListSchema.parse(await res.json())
  return { unauthorized: false as const, ...data }
}

export async function submitVoiceClone(params: {
  name: string
  file: Blob
  filename: string
  apiBase?: string
}) {
  const form = new FormData()
  form.set('name', params.name)
  form.set('consentConfirmed', 'true')
  form.set('file', params.file, params.filename)

  const res = await fetch(`${params.apiBase ?? ''}/api/voices/clone`, {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'X-Idempotency-Key': crypto.randomUUID() }),
    body: form,
    signal: AbortSignal.timeout(35_000),
  })
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    return {
      ok: false as const,
      status: res.status,
      error: typeof body.error === 'string' ? body.error : 'UNKNOWN',
      refunded: Boolean(body.refunded),
    }
  }
  const parsed = ClonedVoiceEnvelopeSchema.parse(body)
  return { ok: true as const, voice: parsed.voice }
}

export async function pollClonedVoiceStatus(voiceId: string, apiBase = '') {
  const res = await fetch(`${apiBase}/api/voices/cloned/${encodeURIComponent(voiceId)}`, {
    credentials: 'include',
    headers: authHeaders(),
    signal: AbortSignal.timeout(8_000),
  })
  if (!res.ok) return null
  return ClonedVoiceEnvelopeSchema.parse(await res.json()).voice
}

export async function requestClonedVoicePreview(params: {
  voiceId: string
  text: string
  audioTag: 'none' | '[whispering]' | '[excited]' | '[playful]' | '[warm]'
  apiBase?: string
}) {
  const res = await fetch(
    `${params.apiBase ?? ''}/api/voices/cloned/${encodeURIComponent(params.voiceId)}/preview`,
    {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text: params.text, audioTag: params.audioTag }),
      signal: AbortSignal.timeout(15_000),
    },
  )
  if (!res.ok) return null
  return VoicePreviewEnvelopeSchema.parse(await res.json()).audioUrl
}

export async function deleteClonedVoice(voiceId: string, apiBase = ''): Promise<boolean> {
  const res = await fetch(`${apiBase}/api/voices/cloned/${encodeURIComponent(voiceId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(),
    signal: AbortSignal.timeout(10_000),
  })
  return res.ok
}
