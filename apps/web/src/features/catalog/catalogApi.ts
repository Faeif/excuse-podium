import { CatalogListResponse, PublicCatalogEpisode } from '@ep/contracts'

const REQUEST_TIMEOUT_MS = 8_000

export async function fetchCatalogList(): Promise<CatalogListResponse> {
  const response = await fetch('/api/catalog', { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`catalog ${response.status}`)
  return CatalogListResponse.parse(await response.json())
}

export async function fetchCatalogEpisode(id: string): Promise<PublicCatalogEpisode | null> {
  const response = await fetch(`/api/catalog/${encodeURIComponent(id)}`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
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
