import { CatalogListResponse, PublicCatalogEpisode } from '@ep/contracts'

const REQUEST_TIMEOUT_MS = 8_000

/** Asks once more: a server that was asleep takes longer to wake than the first request waits. */
async function load(path: string): Promise<Response> {
  const ask = () => fetch(path, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  const first = await ask().catch(() => null)
  return first && first.status < 500 ? first : ask()
}

export async function fetchCatalogList(): Promise<CatalogListResponse> {
  const response = await load('/api/catalog')
  if (!response.ok) throw new Error(`catalog ${response.status}`)
  return CatalogListResponse.parse(await response.json())
}

export async function fetchCatalogEpisode(id: string): Promise<PublicCatalogEpisode | null> {
  const response = await load(`/api/catalog/${encodeURIComponent(id)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`catalog episode ${response.status}`)
  return PublicCatalogEpisode.parse(await response.json())
}

export const ACCENT_TAG: Record<CatalogListResponse['seasons'][number]['accentTone'], string> = {
  marquee: 'bg-marquee text-ink',
  onair: 'bg-onair text-cream',
  saved: 'bg-saved text-ink',
  logic: 'bg-logic text-cream',
  chaos: 'bg-chaos text-ink',
  drama: 'bg-drama text-cream',
}
