import { createHash, createHmac, createSign } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { RoomCode, Slug, StorageObjectKey } from '@ep/contracts'
import { z } from 'zod'
import { AppError } from '../lib/errors.ts'

export const SONIOX_STT_MODEL = 'stt-rt-v6' as const
export const SONIOX_WS_URL = 'wss://stt-rt.soniox.com/transcribe-websocket'
export const SONIOX_TEMP_KEY_URL = 'https://api.soniox.com/v1/auth/temporary-api-key'
export const SONIOX_VOICES_URL = 'https://api.soniox.com/v1/voices'
export const SONIOX_TEMP_KEY_TTL_SECONDS = 60
export const MAX_AUDIO_CLIP_BYTES = 1_048_576
export const UPLOAD_PUT_TTL_SECONDS = 60

export const ALLOWED_AUDIO_MIMES = {
  'audio/webm': 'webm',
  'audio/webm;codecs=opus': 'webm',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/ogg;codecs=opus': 'ogg',
  'audio/wav': 'wav',
  'audio/mpeg': 'mp3',
} as const

export type AllowedAudioMime = keyof typeof ALLOWED_AUDIO_MIMES

export const SttTokenRequest = z
  .object({
    stageId: Slug.optional(),
    languageHints: z
      .array(z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/))
      .max(8)
      .default(['th', 'en']),
    contextTerms: z.array(z.string().trim().min(1).max(40)).max(40).default([]),
    enableSpeakerDiarization: z.boolean().default(false),
  })
  .strict()

export const UploadUrlRequest = z
  .object({
    turnId: z.string().regex(/^[a-zA-Z0-9_-]{4,64}$/),
    contentType: z
      .string()
      .trim()
      .transform((v) => v.toLowerCase().replace(/\s+/g, ''))
      .refine((v): v is AllowedAudioMime => v in ALLOWED_AUDIO_MIMES, {
        message: 'Unsupported audio MIME type',
      }),
    sizeBytes: z.number().int().min(1).max(MAX_AUDIO_CLIP_BYTES),
  })
  .strict()

export type VoiceProfile = {
  id: string
  castId: string | null
  name: string
  voiceId: string
  source: 'builtin' | 'cloned'
  styleHint: string
  dialectHint: 'thai-central' | 'thai-south' | 'thai-isan' | 'thai-north' | 'anime' | 'free'
  supportedAudioTags: readonly string[]
}

export const EXPRESSIVE_AUDIO_TAGS = [
  '[laughs]',
  '[laughing]',
  '[chuckles]',
  '[giggles]',
  '[gasp]',
  '[sighs]',
  '[whispering]',
  '[excited]',
  '[angry]',
  '[surprised]',
  '[sobs]',
] as const

export const CURATED_VOICE_PROFILES: readonly VoiceProfile[] = [
  {
    id: 'vp-ajarn-pae',
    castId: 'ajarn-pae',
    name: 'อ.เป๊ะ (เข้ม · จับผิด)',
    voiceId: 'Daniel',
    source: 'builtin',
    styleHint: 'อาจารย์สุดเนี้ยบ จับผิดทุกจุด แต่หลุดขำแห้งเวลาข้ออ้างมั่วเกินเบอร์',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[sighs]', '[chuckles]', '[angry]', '[surprised]'],
  },
  {
    id: 'vp-gossip-queen',
    castId: 'gossip-queen',
    name: 'เจ้าแม่หลังข่าว (แซ่บ · จริตตัวแม่)',
    voiceId: 'Aria',
    source: 'builtin',
    styleHint: 'จริตตัวแม่จัดจ้าน แซวแรง ตกใจโอเวอร์ ขยายข่าวเก่งเหมือนเม้าท์หลังไมค์',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[gasp]', '[laughing]', '[whispering]', '[excited]', '[surprised]'],
  },
  {
    id: 'vp-captain-joke',
    castId: 'captain-joke',
    name: 'กัปตันระเบิดมุก (สายอนิเมะ · ตบมุกไว)',
    voiceId: 'Liam',
    source: 'builtin',
    styleHint: 'พากย์เวอร์สไตล์พระเอกอนิเมะโชเน็น ชงมุกแรง ฮาดัง ตบมุกไม่พัก',
    dialectHint: 'anime',
    supportedAudioTags: ['[laughs]', '[laughing]', '[excited]', '[gasp]'],
  },
  {
    id: 'vp-ton-dorm',
    castId: 'ton',
    name: 'ต้น เจ้าของหอ (เดือด · ถามจี้)',
    voiceId: 'Ethan',
    source: 'builtin',
    styleHint: 'เพื่อนร่วมหอที่ของหายแล้วขึ้นง่าย พูดเร็ว ถามจี้หาความจริง',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[angry]', '[sighs]', '[gasp]', '[chuckles]'],
  },
  {
    id: 'vp-somjeed-cat',
    castId: 'somjeed',
    name: 'ส้มจี๊ด แมวพูดได้ (กวน · หยิ่ง)',
    voiceId: 'Chloe',
    source: 'builtin',
    styleHint: 'เสียงเล็กแสบๆ หยิ่งแต่รู้ทุกความลับในหอ ชอบแฉหน้าตาย',
    dialectHint: 'anime',
    supportedAudioTags: ['[giggles]', '[sighs]', '[whispering]', '[chuckles]'],
  },
  {
    id: 'vp-mind-romcom',
    castId: 'mind',
    name: 'มายด์ (เขินแต่ฟอร์มจัด · จับผิดเนียน)',
    voiceId: 'Clara',
    source: 'builtin',
    styleHint: 'เขินแต่เก๊กฟอร์มเก่ง แซวหยอกล้อเก่ง และแอบจับผิด/หึงแบบเนียนๆ',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[giggles]', '[sighs]', '[whispering]', '[surprised]', '[chuckles]'],
  },
  {
    id: 'vp-guy-rival',
    castId: 'guy',
    name: 'คู่แข่งสายหล่อ (นุ่ม · ปั่นประสาท)',
    voiceId: 'Marcus',
    source: 'builtin',
    styleHint: 'น้ำเสียงนุ่มมั่นใจ แหย่คู่แข่งนิ่มๆ แต่เจ็บจี๊ด',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[chuckles]', '[sighs]', '[whispering]'],
  },
  {
    id: 'vp-hr-head',
    castId: 'hr-head',
    name: 'หัวหน้าฝ่าย HR (นิ่ง · กดดัน)',
    voiceId: 'Elena',
    source: 'builtin',
    styleHint: 'สุภาพเยือกเย็น ยิ้มเชือด ถามคำเดียวเหงื่อตกทั้งห้องประชุม',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[sighs]', '[chuckles]', '[surprised]'],
  },
  {
    id: 'vp-fantasy-king',
    castId: 'king',
    name: 'พระราชาเครายาว (ก้อง · ดราม่า)',
    voiceId: 'Arthur',
    source: 'builtin',
    styleHint: 'เสียงทุ้มใหญ่สไตล์ราชาแฟนตาซี โอเวอร์แอคติ้งทุกประโยค',
    dialectHint: 'anime',
    supportedAudioTags: ['[laughs]', '[angry]', '[gasp]', '[sighs]'],
  },
  {
    id: 'vp-pawn-uncle',
    castId: 'pawn-uncle',
    name: 'ลุงร้านจำนำ (สายใต้ · ดุดันแต่ใจดี)',
    voiceId: 'Noah',
    source: 'builtin',
    styleHint: 'จังหวะฉะฉานต่อรองเก่ง สอดแทรกสำนวนใต้ให้มีสีสัน',
    dialectHint: 'thai-south',
    supportedAudioTags: ['[laughs]', '[chuckles]', '[gasp]', '[sighs]'],
  },
  {
    id: 'vp-palm-isan',
    castId: 'palm',
    name: 'ปาล์ม เพื่อนแอบถ่าย (สายอีสาน · ชงมุก)',
    voiceId: 'Maya',
    source: 'builtin',
    styleHint: 'เพื่อนซี้ขี้แกล้ง ชงเก่ง แทรกคำอีสานม่วนๆ เวลาแซว',
    dialectHint: 'thai-isan',
    supportedAudioTags: ['[laughing]', '[giggles]', '[excited]', '[whispering]'],
  },
]

const SCENARIOS_STAGES_DIR = resolve(import.meta.dirname, '../../../../packages/scenarios/stages')
const stageVocabCache = new Map<string, string[]>()

export function loadStageContextTerms(stageId: string): string[] {
  const parsed = Slug.safeParse(stageId)
  if (!parsed.success) return []
  const cached = stageVocabCache.get(parsed.data)
  if (cached) return cached

  const thPath = resolve(SCENARIOS_STAGES_DIR, parsed.data, 'th.json')
  if (!thPath.startsWith(SCENARIOS_STAGES_DIR) || !existsSync(thPath)) return []
  try {
    const raw = JSON.parse(readFileSync(thPath, 'utf8')) as {
      cast?: Record<string, { name?: string }>
      words?: { must?: string[]; banned?: string[] }
    }
    const terms = sanitizeContextTerms([
      ...(raw.words?.must ?? []),
      ...(raw.words?.banned ?? []),
      ...Object.values(raw.cast ?? {}).map((c) => c.name ?? ''),
    ])
    stageVocabCache.set(parsed.data, terms)
    return terms
  } catch {
    return []
  }
}

export function sanitizeContextTerms(terms: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of terms) {
    const cleaned = raw
      .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40)
    if (!cleaned) continue
    const key = cleaned.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(cleaned)
    if (out.length >= 40) break
  }
  return out
}

export async function mintSonioxTempKey(params: {
  voiceMode: 'mock' | 'soniox'
  sonioxApiKey?: string
  roomCode: string
  playerId: string
  seat: number
  stageId?: string
  languageHints: string[]
  contextTerms: string[]
  enableSpeakerDiarization: boolean
  fetchFn?: typeof fetch
}) {
  const stageTerms = params.stageId ? loadStageContextTerms(params.stageId) : []
  const cleanTerms = sanitizeContextTerms([...params.contextTerms, ...stageTerms])
  const sttConfig = {
    model: SONIOX_STT_MODEL,
    websocketUrl: SONIOX_WS_URL,
    enableLanguageIdentification: true,
    enableEndpointDetection: true,
    enableSpeakerDiarization: params.enableSpeakerDiarization,
    languageHints: params.languageHints,
    context: { terms: cleanTerms },
  }

  if (params.voiceMode === 'mock') {
    const suffix = createHash('sha256')
      .update(`${params.roomCode}:${params.playerId}`)
      .digest('hex')
      .slice(0, 16)
    return {
      tempApiKey: `mock_soniox_temp_${suffix}`,
      expiresInSeconds: SONIOX_TEMP_KEY_TTL_SECONDS,
      mock: true,
      sttConfig,
    }
  }

  if (!params.sonioxApiKey) {
    throw new AppError(503, 'INTERNAL_ERROR')
  }

  const doFetch = params.fetchFn ?? fetch
  const res = await doFetch(SONIOX_TEMP_KEY_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.sonioxApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      usage_type: 'transcribe_websocket',
      expires_in_seconds: SONIOX_TEMP_KEY_TTL_SECONDS,
      single_use: true,
      max_session_duration_seconds: SONIOX_TEMP_KEY_TTL_SECONDS,
      client_reference_id: `${params.roomCode}:${params.seat}`,
    }),
    signal: AbortSignal.timeout(4000),
  })

  if (!res.ok) {
    throw new AppError(502, 'INTERNAL_ERROR')
  }

  const data = (await res.json()) as { api_key?: string; expires_at?: string }
  if (!data.api_key) {
    throw new AppError(502, 'INTERNAL_ERROR')
  }

  return {
    tempApiKey: data.api_key,
    expiresInSeconds: SONIOX_TEMP_KEY_TTL_SECONDS,
    mock: false,
    sttConfig,
  }
}

let voiceCache: { expiresAt: number; profiles: VoiceProfile[] } | null = null

export function resetVoiceListCache(): void {
  voiceCache = null
}

export async function listAvailableVoices(params: {
  voiceMode: 'mock' | 'soniox'
  sonioxApiKey?: string
  fetchFn?: typeof fetch
  nowMs?: number
}): Promise<VoiceProfile[]> {
  const profiles: VoiceProfile[] = [...CURATED_VOICE_PROFILES]
  if (params.voiceMode !== 'soniox' || !params.sonioxApiKey) {
    return profiles
  }

  const now = params.nowMs ?? Date.now()
  if (voiceCache && voiceCache.expiresAt > now) {
    return [...voiceCache.profiles]
  }

  try {
    const doFetch = params.fetchFn ?? fetch
    const res = await doFetch(`${SONIOX_VOICES_URL}?limit=50`, {
      headers: { Authorization: `Bearer ${params.sonioxApiKey}` },
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return profiles
    const data = (await res.json()) as {
      voices?: Array<{
        id?: string
        name?: string
        models?: Array<{ status?: string }>
      }>
    }
    for (const v of data.voices ?? []) {
      if (!v.id || !v.name) continue
      if (v.models && v.models.length > 0 && !v.models.some((m) => m.status === 'ready')) {
        continue
      }
      profiles.push({
        id: `cloned-${v.id}`,
        castId: null,
        name: v.name,
        voiceId: v.id,
        source: 'cloned',
        styleHint: 'เสียงโคลนกำหนดเอง (Soniox Custom Voice)',
        dialectHint: 'free',
        supportedAudioTags: EXPRESSIVE_AUDIO_TAGS,
      })
    }
    voiceCache = { expiresAt: now + 60_000, profiles: [...profiles] }
  } catch {
    // Graceful degradation to curated built-in voices if Soniox list times out
  }
  return profiles
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  )
}

export function buildGcsV4SignedUrl(params: {
  method: 'PUT' | 'GET'
  bucket: string
  objectKey: string
  signerEmail: string
  privateKeyPem: string
  expiresSeconds: number
  contentType?: string
  contentLengthRange?: string
  now?: Date
}): string {
  const segments = params.objectKey.split('/')
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) {
    throw new AppError(400, 'BAD_REQUEST')
  }
  const now = params.now ?? new Date()
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = iso.slice(0, 8)
  const credentialScope = `${dateStamp}/auto/storage/goog4_request`
  const host = 'storage.googleapis.com'
  const encodedPath = `/${encodeRfc3986(params.bucket)}/${segments.map(encodeRfc3986).join('/')}`

  const headers: Record<string, string> = { host }
  if (params.contentType && params.method === 'PUT') {
    headers['content-type'] = params.contentType
  }
  if (params.contentLengthRange && params.method === 'PUT') {
    headers['x-goog-content-length-range'] = params.contentLengthRange
  }
  const headerKeys = Object.keys(headers).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const signedHeaders = headerKeys.join(';')
  const canonicalHeaders = headerKeys.map((k) => `${k}:${headers[k]}\n`).join('')

  const queryEntries: [string, string][] = [
    ['X-Goog-Algorithm', 'GOOG4-RSA-SHA256'],
    ['X-Goog-Credential', `${params.signerEmail}/${credentialScope}`],
    ['X-Goog-Date', iso],
    ['X-Goog-Expires', String(params.expiresSeconds)],
    ['X-Goog-SignedHeaders', signedHeaders],
  ]
  queryEntries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&')

  const canonicalRequest = [
    params.method,
    encodedPath,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n')

  const stringToSign = ['GOOG4-RSA-SHA256', iso, credentialScope, sha256Hex(canonicalRequest)].join(
    '\n',
  )

  const signer = createSign('RSA-SHA256')
  signer.update(stringToSign)
  const signature = signer.sign(params.privateKeyPem, 'hex')

  return `https://${host}${encodedPath}?${canonicalQuery}&X-Goog-Signature=${signature}`
}

export function createAudioUploadPlan(params: {
  roomCode: string
  seat: number
  turnId: string
  contentType: AllowedAudioMime
  sizeBytes: number
  nodeEnv: 'development' | 'test' | 'production'
  appOrigin: string
  roomTokenSecret: string
  gcsBucket?: string
  gcsSignerEmail?: string
  gcsPrivateKeyPem?: string
  now?: Date
}) {
  const code = RoomCode.parse(params.roomCode)
  const ext = ALLOWED_AUDIO_MIMES[params.contentType]
  const objectKey = StorageObjectKey.parse(`rooms/${code}/s${params.seat}-${params.turnId}.${ext}`)
  const putTtl = UPLOAD_PUT_TTL_SECONDS
  const lengthRange = `0,${MAX_AUDIO_CLIP_BYTES}`

  if (params.gcsBucket && params.gcsSignerEmail && params.gcsPrivateKeyPem) {
    const pem = params.gcsPrivateKeyPem.replace(/\\n/g, '\n')
    const putUrl = buildGcsV4SignedUrl({
      method: 'PUT',
      bucket: params.gcsBucket,
      objectKey,
      signerEmail: params.gcsSignerEmail,
      privateKeyPem: pem,
      expiresSeconds: putTtl,
      contentType: params.contentType,
      contentLengthRange: lengthRange,
      now: params.now,
    })
    return {
      storageMode: 'gcs-v4' as const,
      objectKey,
      putUrl,
      headers: {
        'Content-Type': params.contentType,
        'x-goog-content-length-range': lengthRange,
      },
      expiresInSeconds: putTtl,
    }
  }

  if (params.nodeEnv === 'production') {
    throw new AppError(503, 'INTERNAL_ERROR')
  }

  const nowSec = Math.floor((params.now?.getTime() ?? Date.now()) / 1000)
  const exp = nowSec + putTtl
  const sig = createHmac('sha256', params.roomTokenSecret)
    .update(`PUT:${objectKey}:${exp}`)
    .digest('base64url')

  const base = params.appOrigin.replace(/\/$/, '')
  return {
    storageMode: 'local-signed' as const,
    objectKey,
    putUrl: `${base}/api/dev-audio/${encodeRfc3986(objectKey)}?exp=${exp}&sig=${sig}`,
    headers: {
      'Content-Type': params.contentType,
      'x-goog-content-length-range': lengthRange,
    },
    expiresInSeconds: putTtl,
  }
}

export class SlidingWindowLimiter {
  private readonly buckets = new Map<string, number[]>()

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly maxTrackedKeys = 5000,
  ) {}

  allow(key: string, nowMs = Date.now()): boolean {
    const cutoff = nowMs - this.windowMs
    if (this.buckets.size >= this.maxTrackedKeys) {
      for (const [k, timestamps] of this.buckets) {
        if (timestamps.every((ts) => ts <= cutoff)) this.buckets.delete(k)
      }
      if (this.buckets.size >= this.maxTrackedKeys) {
        const oldestKey = this.buckets.keys().next().value
        if (oldestKey !== undefined) this.buckets.delete(oldestKey)
      }
    }
    const recent = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff)
    if (recent.length >= this.maxRequests) {
      this.buckets.set(key, recent)
      return false
    }
    recent.push(nowMs)
    this.buckets.set(key, recent)
    return true
  }
}
