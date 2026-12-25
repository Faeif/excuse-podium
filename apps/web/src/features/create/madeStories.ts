import {
  CreatedStory,
  type Locale,
  SavedStory,
  SoloTurnResponse,
  StoryCard,
  StoryPlays,
  StoryPoster,
} from '@ep/contracts'
import { z } from 'zod'
import { SaveRejected } from './savedEpisodes.ts'

/** Longer than the server lets a character think about an excuse. */
const REQUEST_TIMEOUT_MS = 10_000
/** An AI reads the whole story and looks at new pictures first, and another one if it does not answer. */
const PUBLISH_TIMEOUT_MS = 60_000

/** The version of each story this page last saw, so that saving never wipes out a newer one. */
const seen = new Map<string, string>()

export async function call(
  path: string,
  method = 'GET',
  body?: unknown,
  key?: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
  condition?: Record<string, string>,
) {
  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers: {
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(key && { 'X-Idempotency-Key': key }),
      ...condition,
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (response.status === 204 || response.status === 304) return null
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}))
    throw new SaveRejected(response.status, error)
  }
  const answer = await response.json()
  const version = response.headers.get('ETag')
  if (version && typeof answer.id === 'string') seen.set(answer.id, version)
  return answer
}

/** Only with a version to compare to: the first look at a story has none. */
const when = (header: 'If-Match' | 'If-None-Match', id: string) => {
  const version = seen.get(id)
  return version ? { [header]: version } : undefined
}

/** Changes with every change of the story, wherever it was made. */
export const versionOf = (id: string) => seen.get(id) ?? null

export const mine = (id: string) => `/api/my-stories/${encodeURIComponent(id)}`

export const fetchMyStory = async (id: string) => SavedStory.parse(await call(mine(id)))

/** `key` stays the same for one new story, so retrying never saves it twice. */
export const addMyStory = async (story: CreatedStory, key: string) =>
  SavedStory.parse(await call('/api/my-stories', 'POST', story, key))

/** Rejected with 412 when somebody's AI app or another tab changed the story since. */
export const saveMyStory = async (id: string, story: CreatedStory) =>
  SavedStory.parse(await call(mine(id), 'PUT', story, undefined, undefined, when('If-Match', id)))

/** The story as it is now, if anybody changed it since this page last saw it. */
export async function fetchNewerStory(id: string): Promise<SavedStory | null> {
  const condition = when('If-None-Match', id)
  const story = await call(mine(id), 'GET', undefined, undefined, undefined, condition)
  return story === null ? null : SavedStory.parse(story)
}

export const publishMyStory = async (id: string) =>
  SavedStory.parse(
    await call(`${mine(id)}/publish`, 'POST', undefined, undefined, PUBLISH_TIMEOUT_MS),
  )

export const fetchPlays = async (id: string) => StoryPlays.parse(await call(`${mine(id)}/plays`))

export const deleteMyStory = (id: string) => call(mine(id), 'DELETE')

/** Empty when signed out: these only exist for an account. */
export async function fetchMyStories(): Promise<StoryCard[]> {
  try {
    return z.array(StoryCard).parse(await call('/api/my-stories'))
  } catch (error) {
    if (error instanceof SaveRejected && error.status === 401) return []
    throw error
  }
}

/** Nothing when the link leads nowhere. */
export async function fetchPoster(slug: string): Promise<StoryPoster | null> {
  try {
    return StoryPoster.parse(await call(`/api/shared-stories/${encodeURIComponent(slug)}`))
  } catch (error) {
    if (error instanceof SaveRejected && error.status === 404) return null
    throw error
  }
}

export const copyStory = async (id: string, locale: Locale) =>
  CreatedStory.parse(await call(`/api/solo/${encodeURIComponent(id)}/copy?locale=${locale}`))

export const tryExcuse = async (story: CreatedStory, scene: string, text: string) =>
  SoloTurnResponse.parse(await call('/api/my-stories/try', 'POST', { story, scene, text }))
