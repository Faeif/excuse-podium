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
/** An AI reads the whole story first, and another one if the first does not answer. */
const PUBLISH_TIMEOUT_MS = 40_000

async function call(
  path: string,
  method = 'GET',
  body?: unknown,
  key?: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
) {
  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers: {
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(key && { 'X-Idempotency-Key': key }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) throw new SaveRejected(response.status)
  return response.status === 204 ? null : response.json()
}

const mine = (id: string) => `/api/my-stories/${encodeURIComponent(id)}`

export const fetchMyStory = async (id: string) => SavedStory.parse(await call(mine(id)))

/** `key` stays the same for one new story, so retrying never saves it twice. */
export const addMyStory = async (story: CreatedStory, key: string) =>
  SavedStory.parse(await call('/api/my-stories', 'POST', story, key))

export const saveMyStory = async (id: string, story: CreatedStory) =>
  SavedStory.parse(await call(mine(id), 'PUT', story))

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
