import { CreatedEpisodeText, HostedMatch, type Locale, SharedEpisode, Slug } from '@ep/contracts'
import { z } from 'zod'

const REQUEST_TIMEOUT_MS = 10_000

const SavedEpisode = z
  .object({
    id: z.uuid(),
    episode: z.object({
      shareSlug: Slug,
      status: z.enum(['draft', 'published']),
      text: CreatedEpisodeText.optional(),
      backdrop: z.string().optional(),
      cast: z.array(z.object({ asset: z.string() })).optional(),
    }),
  })
  .transform(({ id, episode }) => ({
    id,
    title: episode.text?.title,
    tagline: episode.text?.tagline,
    backdrop: episode.backdrop,
    lead: episode.cast?.[0]?.asset,
    sharePath: `/shared/${episode.shareSlug}`,
    published: episode.status === 'published',
  }))
export type SavedEpisode = z.infer<typeof SavedEpisode>

export class SaveRejected extends Error {
  readonly status: number
  /** What the server called it. */
  readonly code: string | undefined
  constructor(status: number, code?: string) {
    super(`save rejected ${status}`)
    this.status = status
    this.code = code
  }
}

const Library = z.object({ episodes: z.array(SavedEpisode), history: z.array(HostedMatch) })
export type Library = z.infer<typeof Library>

/** Empty when signed out: the library only exists for an account. */
export async function fetchLibrary(): Promise<Library> {
  const res = await fetch('/api/episodes', {
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (res.status === 401) return { episodes: [], history: [] }
  if (!res.ok) throw new SaveRejected(res.status)
  return Library.parse(await res.json())
}

export async function fetchSharedEpisode(
  slug: string,
  locale: Locale,
): Promise<SharedEpisode | null> {
  const res = await fetch(`/api/shared-episodes/${encodeURIComponent(slug)}?locale=${locale}`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (res.status === 404) return null
  if (!res.ok) throw new SaveRejected(res.status)
  return SharedEpisode.parse(await res.json())
}

export async function deleteEpisode(id: string): Promise<void> {
  const res = await fetch(`/api/episodes/${id}`, {
    method: 'DELETE',
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!res.ok) throw new SaveRejected(res.status)
}
