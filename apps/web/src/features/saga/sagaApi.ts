import type {
  CreateFrameClipRequest,
  FrameClipItem,
  ResolvedSagaFrame,
  SagaAccentTone,
  SagaChoice,
  SagaCoverTypography,
  SagaEventCg,
  SagaEventEdge,
  SagaPresentation,
  SagaRomanceSubGenre,
  SagaSessionState,
  SagaTtsStyle,
  SagaTurnRequest,
  SagaTurnStreamEvent,
  SagaWorldBible,
  StoryFormat,
} from '@ep/contracts'

export interface PublicSagaOpeningRoute {
  id: string
  title: string
  subtitle: string
  badge?: string
  coverAssetId: string
  coverUrl?: string
  startNodeId: string
  scriptedFrames?: ResolvedSagaFrame[]
  openingChoices?: SagaChoice[]
}

export interface PublicSagaCommand {
  command: string
  label: string
  description: string
  badge?: string
}

export interface PublicSagaNode {
  id: string
  kind: 'prologue' | 'main' | 'side' | 'ending'
  act: number
  title: string
  summary?: string
  defaultBackdrop: string
  timeOfDay: 'morning' | 'noon' | 'sunset' | 'midnight'
  defaultBgmMood:
    | 'academy'
    | 'midnight'
    | 'duel'
    | 'tension'
    | 'romance'
    | 'victory'
    | 'cozy-cafe'
    | 'gothic-waltz'
    | 'cyber-synth'
    | 'palace-flute'
  featuredCastIds: string[]
  videoUrl?: string
  endingTone?: string
}

export interface PublicSagaCast {
  id: string
  name: string
  title?: string
  archetype: string
  expressionAssets: Record<string, string>
  blinkAssetId?: string
  accentTone?: SagaAccentTone
}

export interface PublicSagaSpec {
  worldBible: Omit<SagaWorldBible, 'openings' | 'commands'> & {
    openings?: PublicSagaOpeningRoute[]
    commands?: PublicSagaCommand[]
  }
  castVoices: Record<string, PublicSagaCast>
  eventGraph: {
    startNodeId: string
    nodes: PublicSagaNode[]
    edges: SagaEventEdge[]
  }
  eventCgs: SagaEventCg[]
  coverTypography?: SagaCoverTypography
  presentation?: SagaPresentation
  romanceSubGenre?: SagaRomanceSubGenre
  sourceFormat?: StoryFormat
  totalMediaCount: number
}

export interface SagaSpecResponse {
  storyId: string
  storyKind: 'catalog' | 'story'
  languageSupport?: {
    level: string
    fallbackLocale?: string
  }
  translation?: {
    locale: string
    title?: string
    tagline?: string
  }
  saga: PublicSagaSpec
}

export interface SagaSessionResponse {
  session: SagaSessionState | null
  frames: ResolvedSagaFrame[]
  lastChoices: SagaChoice[]
  unlockedMedia: Array<{ assetId: string; category: 'character' | 'situation' | 'backdrop' }>
}

export async function fetchSagaSpec(
  storyId: string,
  locale = 'th',
): Promise<SagaSpecResponse | null> {
  const res = await fetch(
    `/api/solo/${encodeURIComponent(storyId)}/saga-spec?locale=${encodeURIComponent(locale)}`,
    {
      credentials: 'include',
    },
  )
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`saga-spec ${res.status}`)
  return (await res.json()) as SagaSpecResponse
}

export async function fetchSagaSession(
  storyId: string,
  sessionId?: string,
): Promise<SagaSessionResponse> {
  const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''
  const res = await fetch(`/api/solo/${encodeURIComponent(storyId)}/saga-session${qs}`, {
    credentials: 'include',
  })
  if (!res.ok) return { session: null, frames: [], lastChoices: [], unlockedMedia: [] }
  return (await res.json()) as SagaSessionResponse
}

/** Progressive NDJSON streaming client (<600ms TTFB) with clean AbortController support. */
export async function streamSagaTurn(
  storyId: string,
  req: SagaTurnRequest,
  onEvent: (event: SagaTurnStreamEvent) => void,
  signal?: AbortSignal,
): Promise<{ status: number; errorCode?: string }> {
  const res = await fetch(`/api/solo/${encodeURIComponent(storyId)}/saga-turn`, {
    method: 'POST',
    credentials: 'include',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/x-ndjson',
      'X-Idempotency-Key': `st-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    },
    body: JSON.stringify(req),
  })

  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null
    return { status: res.status, errorCode: err?.error ?? 'REQUEST_FAILED' }
  }
  if (!res.body) return { status: 500, errorCode: 'EMPTY_STREAM' }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buf += decoder.decode(value, { stream: true })
      let nl = buf.indexOf('\n')
      while (nl >= 0) {
        const line = buf.slice(0, nl).trim()
        buf = buf.slice(nl + 1)
        if (line) {
          try {
            onEvent(JSON.parse(line) as SagaTurnStreamEvent)
          } catch {
            // ignore malformed line
          }
        }
        nl = buf.indexOf('\n')
      }
    }
    if (buf.trim()) {
      try {
        onEvent(JSON.parse(buf.trim()) as SagaTurnStreamEvent)
      } catch {
        // ignore trailing fragment
      }
    }
  } finally {
    reader.releaseLock()
  }
  return { status: 200 }
}

export async function forkSagaSession(
  storyId: string,
  sessionId: string,
  frameIndex: number,
): Promise<{ session: SagaSessionState; frames: ResolvedSagaFrame[] } | null> {
  const res = await fetch(`/api/solo/${encodeURIComponent(storyId)}/saga-fork`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, frameIndex }),
  })
  if (!res.ok) return null
  return (await res.json()) as { session: SagaSessionState; frames: ResolvedSagaFrame[] }
}

const ttsUrlCache = new Map<string, string | null>()
const ttsInflight = new Map<string, Promise<string | null>>()

/** Fetches (or returns cached) per-character neural voice URL for a Saga dialogue beat. */
export async function fetchSagaTtsUrl(
  storyId: string,
  input: {
    text: string
    speaker?: string
    expression?: string
    speed?: number
    style?: SagaTtsStyle
    locale: 'th' | 'en'
  },
): Promise<string | null> {
  const key = `${storyId}:${input.speaker ?? ''}:${input.expression ?? ''}:${input.speed ?? 1}:${input.style ?? 'natural'}:${input.text}`
  if (ttsUrlCache.has(key)) return ttsUrlCache.get(key) ?? null
  const pending = ttsInflight.get(key)
  if (pending) return pending

  const job = (async () => {
    try {
      const res = await fetch(`/api/solo/${encodeURIComponent(storyId)}/saga-tts`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      if (res.status !== 200) {
        return null
      }
      const blob = await res.blob()
      if (blob.size === 0) return null
      if (ttsUrlCache.size >= 40) {
        const oldestKey = ttsUrlCache.keys().next().value
        if (oldestKey) {
          const oldUrl = ttsUrlCache.get(oldestKey)
          if (oldUrl) URL.revokeObjectURL(oldUrl)
          ttsUrlCache.delete(oldestKey)
        }
      }
      const url = URL.createObjectURL(blob)
      ttsUrlCache.set(key, url)
      return url
    } catch {
      return null
    } finally {
      ttsInflight.delete(key)
    }
  })()

  ttsInflight.set(key, job)
  return job
}

export async function fetchFrameClips(opts?: {
  creatorId?: string
  storyId?: string
  limit?: number
}): Promise<FrameClipItem[]> {
  const qs = new URLSearchParams()
  if (opts?.creatorId) qs.set('creatorId', opts.creatorId)
  if (opts?.storyId) qs.set('storyId', opts.storyId)
  if (opts?.limit) qs.set('limit', String(opts.limit))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`/api/frame-clips${suffix}`, { credentials: 'include' })
  if (!res.ok) return []
  const data = (await res.json()) as { clips?: FrameClipItem[] }
  return data.clips ?? []
}

export async function publishFrameClip(
  input: CreateFrameClipRequest,
): Promise<FrameClipItem | null> {
  const res = await fetch('/api/frame-clips', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) return null
  const data = (await res.json()) as { clip?: FrameClipItem }
  return data.clip ?? null
}

export async function setFrameClipHeart(
  clipId: string,
  hearted: boolean,
): Promise<{ heartsCount: number; isHearted: boolean } | null> {
  const res = await fetch(`/api/frame-clips/${encodeURIComponent(clipId)}/heart`, {
    method: hearted ? 'PUT' : 'DELETE',
    credentials: 'include',
  })
  if (!res.ok) return null
  return (await res.json()) as { heartsCount: number; isHearted: boolean }
}
