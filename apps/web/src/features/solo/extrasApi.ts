import {
  type ChallengeReplyRequest,
  ChallengeView,
  CharacterInboxResponse,
  type CharacterMemoryCreateRequest,
  type CharacterMemoryItem,
  CharacterMemoryListResponse,
  type CharacterReplyBilling,
  type CharacterReplyRequest,
  type CharacterStartRequest,
  type CharacterThread,
  type CreateChallengeRequest,
  type InboxQuotaStatus,
  type Locale,
  SoloWatchHeckle,
  type SoloWatchHeckleRequest,
  SoloWatchState,
  type SoloWatchSyncRequest,
  TrophyShelfResponse,
  WeeklyPromptView,
} from '@ep/contracts'

const REQUEST_TIMEOUT_MS = 10_000
const REPLY_TIMEOUT_MS = 45_000

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

export async function fetchTrophies(locale: Locale): Promise<TrophyShelfResponse | 'signedOut'> {
  const res = await fetch(`/api/trophies?locale=${locale}`, {
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (res.status === 401) return 'signedOut'
  return TrophyShelfResponse.parse(await readJson(res))
}

export async function createChallenge(
  body: CreateChallengeRequest,
): Promise<{ id: string; challenge: ChallengeView }> {
  const res = await fetch('/api/challenges', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const data = await readJson<{ id: string; challenge: unknown }>(res)
  return { id: data.id, challenge: ChallengeView.parse(data.challenge) }
}

export async function fetchChallenge(id: string): Promise<ChallengeView | null> {
  const res = await fetch(`/api/challenges/${encodeURIComponent(id)}`, {
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (res.status === 404) return null
  return ChallengeView.parse(await readJson(res))
}

export async function answerChallenge(
  id: string,
  body: ChallengeReplyRequest,
): Promise<ChallengeView> {
  const res = await fetch(`/api/challenges/${encodeURIComponent(id)}/answer`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const data = await readJson<{ challenge: unknown }>(res)
  return ChallengeView.parse(data.challenge)
}

export async function fetchInbox(locale: Locale): Promise<CharacterInboxResponse | 'signedOut'> {
  const res = await fetch(`/api/inbox?locale=${locale}`, {
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (res.status === 401) return 'signedOut'
  return CharacterInboxResponse.parse(await readJson(res))
}

export class InboxReplyError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function startInboxThread(
  storyId: string,
  body: CharacterStartRequest,
): Promise<{ thread: CharacterThread; quota?: InboxQuotaStatus } | 'signedOut'> {
  const res = await fetch(`/api/inbox/${encodeURIComponent(storyId)}/start`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (res.status === 401) return 'signedOut'
  return readJson<{ thread: CharacterThread; quota?: InboxQuotaStatus }>(res)
}

export async function deleteInboxThread(
  storyId: string,
  opts?: { resetOnly?: boolean; channel?: 'dm' | 'scene' },
): Promise<void> {
  const qs = new URLSearchParams()
  if (opts?.resetOnly) qs.set('reset', '1')
  if (opts?.channel) qs.set('channel', opts.channel)
  const suffix = qs.size > 0 ? `?${qs.toString()}` : ''
  const res = await fetch(`/api/inbox/${encodeURIComponent(storyId)}${suffix}`, {
    method: 'DELETE',
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

export async function updateInboxPersona(storyId: string, persona: string): Promise<string | null> {
  const res = await fetch(`/api/inbox/${encodeURIComponent(storyId)}/persona`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ persona }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const data = await readJson<{ persona: string | null }>(res)
  return data.persona
}

export async function fetchInboxMemories(storyId: string): Promise<CharacterMemoryItem[]> {
  const res = await fetch(`/api/inbox/${encodeURIComponent(storyId)}/memories`, {
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!res.ok) return []
  return CharacterMemoryListResponse.parse(await res.json()).memories
}

export async function addInboxMemory(
  storyId: string,
  body: CharacterMemoryCreateRequest,
): Promise<CharacterMemoryItem> {
  const res = await fetch(`/api/inbox/${encodeURIComponent(storyId)}/memories`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const data = await readJson<{ memory: CharacterMemoryItem }>(res)
  return data.memory
}

export async function deleteInboxMemory(storyId: string, memoryId: string): Promise<void> {
  const res = await fetch(
    `/api/inbox/${encodeURIComponent(storyId)}/memories/${encodeURIComponent(memoryId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  )
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

export async function replyInbox(
  storyId: string,
  body: CharacterReplyRequest,
  idempotencyKey?: string,
): Promise<{
  thread: CharacterThread
  newMessages?: CharacterThread['messages']
  newMemories?: CharacterMemoryItem[]
  billing?: CharacterReplyBilling
  quota?: InboxQuotaStatus
}> {
  const idem =
    idempotencyKey ??
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)
  const res = await fetch(`/api/inbox/${encodeURIComponent(storyId)}/reply`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Idempotency-Key': idem,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
  })
  if (!res.ok) throw new InboxReplyError(res.status, `HTTP ${res.status}`)
  return (await res.json()) as {
    thread: CharacterThread
    newMessages?: CharacterThread['messages']
    newMemories?: CharacterMemoryItem[]
    billing?: CharacterReplyBilling
    quota?: InboxQuotaStatus
  }
}

export async function fetchWeeklyPrompt(locale: Locale): Promise<WeeklyPromptView> {
  const res = await fetch(`/api/weekly-prompt?locale=${locale}`, {
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  return WeeklyPromptView.parse(await readJson(res))
}

export async function startSoloWatch(
  initial: SoloWatchSyncRequest,
): Promise<{ code: string; watchToken: string; state: SoloWatchState }> {
  const res = await fetch('/api/watch', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(initial),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const data = await readJson<{ code: string; watchToken: string; state: unknown }>(res)
  return { code: data.code, watchToken: data.watchToken, state: SoloWatchState.parse(data.state) }
}

export async function syncSoloWatch(
  code: string,
  watchToken: string,
  state: SoloWatchSyncRequest,
): Promise<void> {
  await fetch(`/api/watch/${encodeURIComponent(code)}/sync`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${watchToken}`,
    },
    body: JSON.stringify(state),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
}

export async function sendWatchHeckle(
  code: string,
  body: SoloWatchHeckleRequest,
): Promise<{ ok: true; heckle: SoloWatchHeckle } | { ok: false; status: number }> {
  const res = await fetch(`/api/watch/${encodeURIComponent(code)}/heckle`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!res.ok) return { ok: false, status: res.status }
  const data = (await res.json()) as { heckle: unknown }
  return { ok: true, heckle: SoloWatchHeckle.parse(data.heckle) }
}

export function watchStreamUrl(code: string, role: 'viewer' | 'host' = 'viewer'): string {
  const suffix = role === 'host' ? '?role=host' : ''
  return `/api/watch/${encodeURIComponent(code)}/stream${suffix}`
}
