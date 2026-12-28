import { CatalogListResponse, PublicCatalogEpisode } from '@ep/contracts'

const REQUEST_TIMEOUT_MS = 8_000
const EPISODE_CACHE_LIMIT = 40

// In-memory LRU + inflight deduplication so hovering/revisiting a story skips redundant Singapore RTT.
const episodeCache = new Map<string, PublicCatalogEpisode>()
const episodeInflight = new Map<string, Promise<PublicCatalogEpisode | null>>()
let catalogInflight: Promise<CatalogListResponse> | null = null

/** Asks once more: a server that was asleep takes longer to wake than the first request waits. */
async function load(path: string): Promise<Response> {
  const ask = () => fetch(path, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  const first = await ask().catch(() => null)
  return first && first.status < 500 ? first : ask()
}

export async function fetchCatalogList(): Promise<CatalogListResponse> {
  if (!catalogInflight) {
    catalogInflight = (async () => {
      const response = await load('/api/catalog')
      if (!response.ok) throw new Error(`catalog ${response.status}`)
      return CatalogListResponse.parse(await response.json())
    })().finally(() => {
      catalogInflight = null
    })
  }
  return catalogInflight
}

export async function fetchCatalogEpisode(id: string): Promise<PublicCatalogEpisode | null> {
  const cached = episodeCache.get(id)
  if (cached) {
    episodeCache.delete(id)
    episodeCache.set(id, cached)
    return cached
  }
  const existing = episodeInflight.get(id)
  if (existing) return existing
  const req = (async () => {
    const response = await load(`/api/catalog/${encodeURIComponent(id)}`)
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`catalog episode ${response.status}`)
    const parsed = PublicCatalogEpisode.parse(await response.json())
    if (episodeCache.size >= EPISODE_CACHE_LIMIT) {
      const oldest = episodeCache.keys().next().value
      if (oldest !== undefined) episodeCache.delete(oldest)
    }
    episodeCache.set(id, parsed)
    return parsed
  })().finally(() => {
    episodeInflight.delete(id)
  })
  episodeInflight.set(id, req)
  return req
}

export function prefetchCatalogEpisode(id: string): void {
  if (episodeCache.has(id) || episodeInflight.has(id)) return
  void fetchCatalogEpisode(id).catch(() => {})
}

export const ACCENT_TAG: Record<CatalogListResponse['seasons'][number]['accentTone'], string> = {
  marquee: 'bg-marquee text-ink',
  onair: 'bg-onair text-cream',
  saved: 'bg-saved text-ink',
  logic: 'bg-logic text-cream',
  chaos: 'bg-chaos text-ink',
  drama: 'bg-drama text-cream',
}
