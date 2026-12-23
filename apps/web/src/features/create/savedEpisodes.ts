import { CreatedEpisodeText, HostedMatch, type Locale, SharedEpisode, Slug } from '@ep/contracts'
import { z } from 'zod'
import type { CreateDraftState } from './EpisodeCreateWizard.tsx'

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

/** One identity per draft, so retrying after a lost reply updates it instead of saving a copy. */
export type DraftIdentity = { requestKey: string; shareSlug: string; savedId: string | null }

export const newDraftIdentity = (): DraftIdentity => ({
  requestKey: crypto.randomUUID(),
  shareSlug: crypto.randomUUID(),
  savedId: null,
})

export class SaveRejected extends Error {
  readonly status: number
  constructor(status: number) {
    super(`save rejected ${status}`)
    this.status = status
  }
}

function toCustomEpisode(
  draft: CreateDraftState,
  shareSlug: string,
  locale: 'th' | 'en',
  directorNotes: string[],
) {
  const hiddenLore = directorNotes
    .map((note) => note.trim())
    .filter(Boolean)
    .join('\n')
  return {
    id: `made-${shareSlug.slice(0, 8)}`,
    backdrop: draft.backdropAssetId,
    cast: draft.cast.map(({ id, role, portraitAssetId }) => ({ id, role, asset: portraitAssetId })),
    situations: ['s1'],
    storyBoard: draft.blocks,
    status: 'published',
    shareSlug,
    format: 'party',
    remixPolicy: 'template',
    ...(hiddenLore && { hiddenLore }),
    text: {
      locale,
      title: draft.title,
      tagline: draft.tagline,
      situation: draft.situation,
      cast: Object.fromEntries(draft.cast.map(({ id, name, bio }) => [id, { name, bio }])),
      blockTitles: draft.blockTitles,
    },
  }
}

export async function publishDraft(input: {
  draft: CreateDraftState
  identity: DraftIdentity
  locale: 'th' | 'en'
  directorNotes: string[]
}): Promise<SavedEpisode> {
  const { requestKey, shareSlug, savedId } = input.identity
  const res = await fetch(savedId ? `/api/episodes/${savedId}` : '/api/episodes', {
    method: savedId ? 'PUT' : 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', 'X-Idempotency-Key': requestKey },
    body: JSON.stringify(
      toCustomEpisode(input.draft, shareSlug, input.locale, input.directorNotes),
    ),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!res.ok) throw new SaveRejected(res.status)
  return SavedEpisode.parse(await res.json())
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
