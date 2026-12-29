import { createHash, createHmac, createSign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  EXCLUDED_VOICE_IDS,
  Locale,
  RoomCode,
  Slug,
  StageContent,
  StorageObjectKey,
} from '@ep/contracts'
import { z } from 'zod'
import { AppError } from '../lib/errors.ts'

export const SONIOX_STT_MODEL = 'stt-rt-v6' as const
export const SONIOX_TTS_MODEL = 'tts-rt-v2' as const
export const SONIOX_WS_URL = 'wss://stt-rt.soniox.com/transcribe-websocket'
export const SONIOX_TEMP_KEY_URL = 'https://api.soniox.com/v1/auth/temporary-api-key'
export const SONIOX_VOICES_URL = 'https://api.soniox.com/v1/voices'
export const SONIOX_TTS_MODELS_URL = 'https://api.soniox.com/v1/tts-models'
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
      .array(z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/))
      .max(8)
      .default(['th', 'en']),
    contextTerms: z.array(z.string().trim().min(1).max(40)).max(40).default([]),
    enableSpeakerDiarization: z.boolean().default(false),
    enableAgentTextInput: z.boolean().default(false),
    maxEndpointDelayMs: z.number().int().min(300).max(2000).default(800),
    translationTargetLanguage: z
      .string()
      .regex(/^[a-z]{2,3}$/)
      .optional(),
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
  gender?: 'male' | 'female' | 'neutral'
  source: 'builtin' | 'cloned'
  speed?: number
  styleHint: string
  dialectHint: 'thai-central' | 'thai-south' | 'thai-isan' | 'thai-north' | 'anime' | 'free'
  supportedAudioTags: readonly string[]
}

export const EXPRESSIVE_AUDIO_TAGS = [
  '[laughs]',
  '[laughing]',
  '[chuckles]',
  '[giggles]',
  '[gasps]',
  '[sigh]',
  '[sighs]',
  '[whispering]',
  '[excited]',
  '[playful]',
  '[sarcastic]',
  '[flirty]',
  '[deadpan]',
  '[dramatically]',
  '[mockingly]',
  '[warm]',
  '[stern]',
  '[angry]',
  '[surprised]',
  '[nervous]',
  '[sobs]',
] as const

// Verified against live `GET https://api.soniox.com/v1/tts-models` (`tts-rt-v2` 200-voice catalog)
export const CURATED_VOICE_PROFILES: readonly VoiceProfile[] = [
  {
    id: 'vp-ajarn-pae',
    castId: 'ajarn-pae',
    name: 'อ.เป๊ะ (เข้ม · จับผิด)',
    voiceId: 'Daniel',
    gender: 'male',
    speed: 0.96,
    source: 'builtin',
    styleHint: 'อาจารย์สุดเนี้ยบ จับผิดทุกจุด แต่หลุดขำแห้งเวลาข้ออ้างมั่วเกินเบอร์',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[sighs]', '[chuckles]', '[stern]', '[sarcastic]', '[surprised]'],
  },
  {
    id: 'vp-gossip-queen',
    castId: 'gossip-queen',
    name: 'เจ้าแม่หลังข่าว (แซ่บ · จริตตัวแม่)',
    voiceId: 'Reyna',
    gender: 'female',
    speed: 1.1,
    source: 'builtin',
    styleHint: 'จริตตัวแม่จัดจ้าน แซวแรง ตกใจโอเวอร์ ขยายข่าวเก่งเหมือนเม้าท์หลังไมค์',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[gasps]', '[mockingly]', '[whispering]', '[dramatically]', '[surprised]'],
  },
  {
    id: 'vp-captain-joke',
    castId: 'captain-joke',
    name: 'กัปตันระเบิดมุก (สายอนิเมะ · ตบมุกไว)',
    voiceId: 'Shane',
    gender: 'male',
    speed: 1.1,
    source: 'builtin',
    styleHint: 'พากย์เวอร์สไตล์พระเอกอนิเมะโชเน็น ชงมุกแรง ฮาดัง ตบมุกไม่พัก',
    dialectHint: 'anime',
    supportedAudioTags: ['[laughs]', '[playful]', '[excited]', '[dramatically]', '[gasps]'],
  },
  {
    id: 'vp-ton-dorm',
    castId: 'ton',
    name: 'ต้น เจ้าของหอ (เดือด · ถามจี้)',
    voiceId: 'Bryce',
    gender: 'male',
    speed: 1.08,
    source: 'builtin',
    styleHint: 'เพื่อนร่วมหอที่ของหายแล้วขึ้นง่าย พูดเร็ว ถามจี้หาความจริง',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[angry]', '[sighs]', '[gasps]', '[chuckles]'],
  },
  {
    id: 'vp-jay-dorm',
    castId: 'jay',
    name: 'เจย์ สายสืบหอพัก (กวน · จับพิรุธ)',
    voiceId: 'Gilang',
    gender: 'male',
    speed: 1.02,
    source: 'builtin',
    styleHint: 'รูมเมทสายสืบ ช่างสังเกต ชอบจับผิดพิรุธแบบกวนๆ',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[chuckles]', '[sarcastic]', '[whispering]'],
  },
  {
    id: 'vp-somjeed-cat',
    castId: 'somjeed',
    name: 'ส้มจี๊ด แมวพูดได้ (กวน · หยิ่ง)',
    voiceId: 'Rina',
    gender: 'female',
    speed: 1.12,
    source: 'builtin',
    styleHint: 'เสียงเล็กแสบๆ หยิ่งแต่รู้ทุกความลับในหอ ชอบแฉหน้าตาย',
    dialectHint: 'anime',
    supportedAudioTags: ['[giggles]', '[deadpan]', '[whispering]', '[mockingly]', '[sighs]'],
  },
  {
    id: 'vp-mind-romcom',
    castId: 'mind',
    name: 'มายด์ (เขินแต่ฟอร์มจัด · จับผิดเนียน)',
    voiceId: 'Aoi',
    gender: 'female',
    speed: 1.02,
    source: 'builtin',
    styleHint: 'เขินแต่เก๊กฟอร์มเก่ง แซวหยอกล้อเก่ง และแอบจับผิด/หึงแบบเนียนๆ',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[giggles]', '[flirty]', '[playful]', '[whispering]', '[surprised]'],
  },
  {
    id: 'vp-guy-rival',
    castId: 'guy',
    name: 'คู่แข่งสายหล่อ (นุ่ม · ปั่นประสาท)',
    voiceId: 'Hyunwoo',
    gender: 'male',
    speed: 0.98,
    source: 'builtin',
    styleHint: 'น้ำเสียงนุ่มมั่นใจ แหย่คู่แข่งนิ่มๆ แต่เจ็บจี๊ด',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[chuckles]', '[flirty]', '[sarcastic]', '[whispering]'],
  },
  {
    id: 'vp-palm-isan',
    castId: 'palm',
    name: 'ปาล์ม เพื่อนแอบถ่าย (สายอีสาน · ชงมุก)',
    voiceId: 'Nina',
    gender: 'female',
    speed: 1.1,
    source: 'builtin',
    styleHint: 'เพื่อนซี้ขี้แกล้ง ชงเก่ง แทรกคำอีสานม่วนๆ เวลาแซว',
    dialectHint: 'thai-isan',
    supportedAudioTags: ['[laughing]', '[playful]', '[excited]', '[whispering]'],
  },
  {
    id: 'vp-hr-head',
    castId: 'hr-head',
    name: 'หัวหน้าฝ่าย HR (นิ่ง · กดดัน)',
    voiceId: 'Margo',
    gender: 'female',
    speed: 0.94,
    source: 'builtin',
    styleHint: 'สุภาพเยือกเย็น ยิ้มเชือด ถามคำเดียวเหงื่อตกทั้งห้องประชุม',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[deadpan]', '[sarcastic]', '[sighs]'],
  },
  {
    id: 'vp-senior-hype',
    castId: 'senior-hype',
    name: 'รุ่นพี่ออฟฟิศ (สายชง · ขี้เล่น)',
    voiceId: 'Owen',
    gender: 'male',
    speed: 1.04,
    source: 'builtin',
    styleHint: 'รุ่นพี่ออฟฟิศตัวชง ขี้เล่น ชอบแซวเพื่อนร่วมทีมตอนพรีเซนต์',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[laughs]', '[playful]', '[chuckles]', '[excited]'],
  },
  {
    id: 'vp-vip-client',
    castId: 'vip-client',
    name: 'ลูกค้า VIP (นิ่ง · กดดัน)',
    voiceId: 'Victoria',
    gender: 'female',
    speed: 0.94,
    source: 'builtin',
    styleHint: 'ลูกค้า VIP จริงจัง คาดหวังสูง แต่ใจอ่อนถ้ามุกฮาจริง',
    dialectHint: 'thai-central',
    supportedAudioTags: ['[stern]', '[sighs]', '[surprised]', '[chuckles]'],
  },
  {
    id: 'vp-fantasy-king',
    castId: 'king',
    name: 'พระราชาเครายาว (ก้อง · ดราม่า)',
    voiceId: 'Arthur',
    gender: 'male',
    speed: 0.9,
    source: 'builtin',
    styleHint: 'เสียงทุ้มใหญ่สไตล์ราชาแฟนตาซี โอเวอร์แอคติ้งทุกประโยค',
    dialectHint: 'anime',
    supportedAudioTags: ['[dramatically]', '[laughs]', '[angry]', '[gasps]'],
  },
  {
    id: 'vp-fantasy-mage',
    castId: 'mage',
    name: 'นักเวทย์ร่วมตี้ (หลักการ · เหน็บแรง)',
    voiceId: 'Freya',
    gender: 'female',
    speed: 1.0,
    source: 'builtin',
    styleHint: 'นักเวทย์ร่วมตี้ พูดจามีหลักการแต่ชอบเหน็บแรงๆ',
    dialectHint: 'anime',
    supportedAudioTags: ['[sarcastic]', '[sighs]', '[chuckles]', '[gasps]'],
  },
  {
    id: 'vp-pawn-uncle',
    castId: 'pawn-uncle',
    name: 'ลุงร้านจำนำ (สายใต้ · ดุดันแต่ใจดี)',
    voiceId: 'Russell',
    gender: 'male',
    speed: 1.04,
    source: 'builtin',
    styleHint: 'จังหวะฉะฉานต่อรองเก่ง สอดแทรกสำนวนใต้ให้มีสีสัน',
    dialectHint: 'thai-south',
    supportedAudioTags: ['[laughs]', '[warm]', '[chuckles]', '[gasps]'],
  },
]

const SCENARIOS_STAGES_DIR = resolve(import.meta.dirname, '../../../../packages/scenarios/stages')
const stageVocabCache = new Map<string, string[]>()

export function loadStageContextTerms(stageId: string): string[] {
  const parsed = Slug.safeParse(stageId)
  if (!parsed.success) return []
  const cached = stageVocabCache.get(parsed.data)
  if (cached) return cached

  const dir = resolve(SCENARIOS_STAGES_DIR, parsed.data)
  try {
    // People mix both languages in one sentence, so the recogniser knows the words of both.
    const contents = Locale.options.map((locale) =>
      StageContent.parse(JSON.parse(readFileSync(resolve(dir, `${locale}.json`), 'utf8'))),
    )
    const terms = sanitizeContextTerms(
      contents.flatMap(({ words, cast }) => [
        ...words.must,
        ...words.banned,
        ...Object.values(cast).map(({ name }) => name),
      ]),
    )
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
  enableAgentTextInput?: boolean
  maxEndpointDelayMs?: number
  translationTargetLanguage?: string
  maxSessionSeconds?: number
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
    enableAgentTextInput: params.enableAgentTextInput ?? false,
    maxEndpointDelayMs: params.maxEndpointDelayMs ?? 800,
    ...(params.translationTargetLanguage
      ? {
          translation: {
            type: 'one_way' as const,
            targetLanguage: params.translationTargetLanguage,
          },
        }
      : {}),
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
      max_session_duration_seconds: params.maxSessionSeconds ?? SONIOX_TEMP_KEY_TTL_SECONDS,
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
  gender?: 'male' | 'female'
  source?: 'builtin' | 'cloned'
  query?: string
  fetchFn?: typeof fetch
  nowMs?: number
}): Promise<VoiceProfile[]> {
  const applyFilters = (list: VoiceProfile[]): VoiceProfile[] => {
    const q = params.query?.trim().toLowerCase()
    return list.filter((v) => {
      if (params.gender && v.gender && v.gender !== params.gender) return false
      if (params.source && v.source !== params.source) return false
      if (q && !`${v.name} ${v.voiceId} ${v.styleHint}`.toLowerCase().includes(q)) return false
      return true
    })
  }

  const profiles: VoiceProfile[] = [...CURATED_VOICE_PROFILES]
  if (params.voiceMode !== 'soniox' || !params.sonioxApiKey) {
    return applyFilters(profiles)
  }

  const now = params.nowMs ?? Date.now()
  if (voiceCache && voiceCache.expiresAt > now) {
    return applyFilters([...voiceCache.profiles])
  }

  const seenVoiceIds = new Set(profiles.map((p) => p.voiceId))
  const doFetch = params.fetchFn ?? fetch
  const headers = { Authorization: `Bearer ${params.sonioxApiKey}` }

  try {
    const [clonedRes, modelsRes] = await Promise.allSettled([
      doFetch(`${SONIOX_VOICES_URL}?limit=50`, { headers, signal: AbortSignal.timeout(3000) }),
      doFetch(SONIOX_TTS_MODELS_URL, { headers, signal: AbortSignal.timeout(3000) }),
    ])

    if (clonedRes.status === 'fulfilled' && clonedRes.value.ok) {
      const data = (await clonedRes.value.json()) as {
        voices?: Array<{ id?: string; name?: string; models?: Array<{ status?: string }> }>
      }
      for (const v of data.voices ?? []) {
        if (!v.id || !v.name) continue
        if (v.models && v.models.length > 0 && !v.models.some((m) => m.status === 'ready')) {
          continue
        }
        seenVoiceIds.add(v.id)
        profiles.push({
          id: `cloned-${v.id}`,
          castId: null,
          name: v.name,
          voiceId: v.id,
          source: 'cloned',
          speed: 1.0,
          styleHint: 'Custom Cloned Voice (Soniox Voice Cloning)',
          dialectHint: 'free',
          supportedAudioTags: EXPRESSIVE_AUDIO_TAGS,
        })
      }
    }

    if (modelsRes.status === 'fulfilled' && modelsRes.value.ok) {
      const data = (await modelsRes.value.json()) as {
        models?: Array<{
          id?: string
          voices?: Array<{ id?: string; gender?: string; description?: string }>
        }>
      }
      const v2 = data.models?.find((m) => m.id === SONIOX_TTS_MODEL)
      for (const v of v2?.voices ?? []) {
        if (!v.id || seenVoiceIds.has(v.id) || EXCLUDED_VOICE_IDS.has(v.id)) continue
        seenVoiceIds.add(v.id)
        profiles.push({
          id: `soniox-${v.id.toLowerCase()}`,
          castId: null,
          name: v.id,
          voiceId: v.id,
          gender: v.gender === 'male' || v.gender === 'female' ? v.gender : 'neutral',
          source: 'builtin',
          speed: 1.0,
          styleHint: v.description ?? 'Soniox TTS v2 built-in voice (63 languages)',
          dialectHint: 'free',
          supportedAudioTags: EXPRESSIVE_AUDIO_TAGS,
        })
      }
    }

    voiceCache = { expiresAt: now + 60_000, profiles: [...profiles] }
  } catch {
    // Graceful degradation to curated built-in voices if Soniox list times out
  }
  return applyFilters(profiles)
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

function buildGcsV4SigningComponents(params: {
  method: 'PUT' | 'GET' | 'HEAD'
  bucket: string
  objectKey: string
  signerEmail: string
  expiresSeconds: number
  contentType?: string
  contentLengthRange?: string
  createOnly?: boolean
  now?: Date
}): { host: string; encodedPath: string; canonicalQuery: string; stringToSign: string } {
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
  if (params.createOnly && params.method === 'PUT') headers['x-goog-if-generation-match'] = '0'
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
  return { host, encodedPath, canonicalQuery, stringToSign }
}

export function buildGcsV4SignedUrl(params: {
  method: 'PUT' | 'GET' | 'HEAD'
  bucket: string
  objectKey: string
  signerEmail: string
  privateKeyPem: string
  expiresSeconds: number
  contentType?: string
  contentLengthRange?: string
  createOnly?: boolean
  now?: Date
}): string {
  const { host, encodedPath, canonicalQuery, stringToSign } = buildGcsV4SigningComponents(params)
  const signer = createSign('RSA-SHA256')
  signer.update(stringToSign)
  const signature = signer.sign(params.privateKeyPem, 'hex')

  return `https://${host}${encodedPath}?${canonicalQuery}&X-Goog-Signature=${signature}`
}

const METADATA_IAM_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/iam'

let cachedIamToken: { value: string; expiresAtMs: number } | null = null

async function signBlobViaIam(
  signerEmail: string,
  stringToSign: string,
  fetchFn: typeof fetch,
): Promise<string> {
  const nowMs = Date.now()
  let token = cachedIamToken && nowMs < cachedIamToken.expiresAtMs ? cachedIamToken.value : null
  if (!token) {
    const tokenRes = await fetchFn(METADATA_IAM_TOKEN_URL, {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: AbortSignal.timeout(2_500),
    })
    if (!tokenRes.ok) {
      throw new AppError(503, 'INTERNAL_ERROR')
    }
    const body = (await tokenRes.json()) as { access_token?: unknown; expires_in?: unknown }
    if (typeof body.access_token !== 'string' || !body.access_token.trim()) {
      throw new AppError(503, 'INTERNAL_ERROR')
    }
    token = body.access_token
    const ttlSec =
      typeof body.expires_in === 'number' && Number.isFinite(body.expires_in)
        ? body.expires_in
        : 300
    const safeTtlMs = Math.max(0, (ttlSec - 60) * 1_000)
    if (safeTtlMs > 0) cachedIamToken = { value: token, expiresAtMs: nowMs + safeTtlMs }
  }

  const endpoint = `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(signerEmail)}:signBlob`
  const signRes = await fetchFn(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload: Buffer.from(stringToSign, 'utf8').toString('base64') }),
    signal: AbortSignal.timeout(4_000),
  })
  if (!signRes.ok) {
    throw new AppError(503, 'INTERNAL_ERROR')
  }
  const signed = (await signRes.json()) as { signedBlob?: unknown }
  if (typeof signed.signedBlob !== 'string' || !signed.signedBlob) {
    throw new AppError(503, 'INTERNAL_ERROR')
  }
  return Buffer.from(signed.signedBlob, 'base64').toString('hex')
}

export async function buildGcsV4SignedUrlAsync(params: {
  method: 'PUT' | 'GET' | 'HEAD'
  bucket: string
  objectKey: string
  signerEmail: string
  privateKeyPem?: string | undefined
  expiresSeconds: number
  contentType?: string
  contentLengthRange?: string
  createOnly?: boolean
  now?: Date
  fetchFn?: typeof fetch
}): Promise<string> {
  if (params.privateKeyPem) {
    return buildGcsV4SignedUrl({
      ...params,
      privateKeyPem: params.privateKeyPem.replace(/\\n/g, '\n'),
    })
  }
  const { host, encodedPath, canonicalQuery, stringToSign } = buildGcsV4SigningComponents(params)
  const signature = await signBlobViaIam(params.signerEmail, stringToSign, params.fetchFn ?? fetch)
  return `https://${host}${encodedPath}?${canonicalQuery}&X-Goog-Signature=${signature}`
}

export async function createAudioUploadPlanAsync(params: {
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
  createOnly?: boolean
  now?: Date
  fetchFn?: typeof fetch
}) {
  if (params.gcsBucket && params.gcsSignerEmail && !params.gcsPrivateKeyPem) {
    const code = RoomCode.parse(params.roomCode)
    const ext = ALLOWED_AUDIO_MIMES[params.contentType]
    const objectKey = StorageObjectKey.parse(
      `rooms/${code}/s${params.seat}-${params.turnId}.${ext}`,
    )
    const putTtl = UPLOAD_PUT_TTL_SECONDS
    const lengthRange = `0,${MAX_AUDIO_CLIP_BYTES}`
    const putUrl = await buildGcsV4SignedUrlAsync({
      method: 'PUT',
      bucket: params.gcsBucket,
      objectKey,
      signerEmail: params.gcsSignerEmail,
      expiresSeconds: putTtl,
      contentType: params.contentType,
      contentLengthRange: lengthRange,
      createOnly: params.createOnly,
      now: params.now,
      fetchFn: params.fetchFn,
    })
    return {
      storageMode: 'gcs-v4' as const,
      objectKey,
      putUrl,
      headers: {
        'Content-Type': params.contentType,
        'x-goog-content-length-range': lengthRange,
        ...(params.createOnly ? { 'x-goog-if-generation-match': '0' } : {}),
      },
      expiresInSeconds: putTtl,
    }
  }
  return createAudioUploadPlan(params)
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
  createOnly?: boolean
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
      createOnly: params.createOnly,
      now: params.now,
    })
    return {
      storageMode: 'gcs-v4' as const,
      objectKey,
      putUrl,
      headers: {
        'Content-Type': params.contentType,
        'x-goog-content-length-range': lengthRange,
        ...(params.createOnly ? { 'x-goog-if-generation-match': '0' } : {}),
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
