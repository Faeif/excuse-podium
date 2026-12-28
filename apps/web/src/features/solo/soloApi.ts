import {
  type Locale,
  SoloAsideReply,
  type SoloAsideRequest,
  SoloChatReply,
  type SoloChatRequest,
  SoloGroupReply,
  type SoloGroupRequest,
  type SoloTurnRequest,
  SoloTurnResponse,
} from '@ep/contracts'
import { z } from 'zod'
import { readSttToken, type SonioxSttSessionConfig } from '../../voice/sonioxClient.ts'

const REQUEST_TIMEOUT_MS = 10_000

const Refused = z.object({ error: z.string() })

export type SoloMove = SoloTurnRequest['move']

/** Nothing when this story cannot be played alone, `adults` when it asks how old they are first, `signedOut` when it asks who they are, `locked` when the part before comes first, and `changed` when it is not the story they started. */
export async function sendSoloMove(
  id: string,
  request: SoloTurnRequest,
): Promise<SoloTurnResponse | 'adults' | 'signedOut' | 'locked' | 'changed' | null> {
  const response = await fetch(`/api/solo/${encodeURIComponent(id)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (response.status === 404) return null
  if (response.status === 401) return 'signedOut'
  if (response.status === 403) {
    const refused = Refused.safeParse(await response.json().catch(() => null))
    return refused.data?.error === 'PART_LOCKED' ? 'locked' : 'adults'
  }
  if (response.status === 409) return 'changed'
  if (!response.ok) throw new Error(`solo turn ${response.status}`)
  return SoloTurnResponse.parse(await response.json())
}

async function talkOutside<T>(id: string, how: string, request: object, reply: z.ZodType<T>) {
  const response = await fetch(`/api/solo/${encodeURIComponent(id)}/${how}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`solo ${how} ${response.status}`)
  return reply.parse(await response.json())
}

/** Texts somebody in the story and waits for what they text back. */
export const sendSoloChat = (id: string, request: SoloChatRequest) =>
  talkOutside(id, 'chat', request, SoloChatReply)

/** Whispers to somebody before facing the one who asks. */
export const sendSoloAside = (id: string, request: SoloAsideRequest) =>
  talkOutside(id, 'aside', request, SoloAsideReply)

/** What the cast writes in the group about the player. */
export const sendSoloGroup = (id: string, request: SoloGroupRequest) =>
  talkOutside(id, 'group', request, SoloGroupReply)

/** Lets the server stop a skipped line when this page asks for the next one. Needs https. */
const listener = globalThis.isSecureContext ? crypto.randomUUID() : ''

export const soloVoiceUrl = (line: string) =>
  `/api/solo/voice?line=${encodeURIComponent(line)}&listener=${listener}`

const SoloMic = z.looseObject({
  speakSeconds: z.number().int().positive(),
  pauseMs: z.number().int().positive(),
})

/** Stories people make change over time, so the version says which one is being played. */
export interface PlayedStory {
  id: string
  version?: number | undefined
}

export async function openSoloMic(
  { id, version }: PlayedStory,
  locale: Locale,
): Promise<{ stt: SonioxSttSessionConfig; speakSeconds: number; pauseMs: number }> {
  const response = await fetch(`/api/solo/${encodeURIComponent(id)}/mic`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ locale, version }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`solo mic ${response.status}`)
  const json: unknown = await response.json()
  const { speakSeconds, pauseMs } = SoloMic.parse(json)
  return { stt: readSttToken(json), speakSeconds, pauseMs }
}
