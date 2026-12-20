import manifest from '../manifest.json' with { type: 'json' }

export type AssetId = keyof typeof manifest
export type AssetEntry = {
  kind: string
  width: number
  height: number
  src: Record<string, string>
}

const entries: Record<string, AssetEntry> = manifest

export const hasAsset = (id: string): id is AssetId => id in entries

function sortedRenditions(id: AssetId): readonly (readonly [width: number, path: string])[] {
  return Object.entries(entries[id]?.src ?? {})
    .map(([w, path]) => [Number(w), path] as const)
    .sort(([a], [b]) => a - b)
}

/** Smallest rendition at least `minWidth` wide, else the largest available. Path is relative to `public/`, which the web app serves at `/`. */
export function assetPath(id: AssetId, minWidth = 0): string {
  const renditions = sortedRenditions(id)
  const pick = renditions.find(([w]) => w >= minWidth) ?? renditions.at(-1)
  if (!pick) throw new Error(`asset ${id} has no renditions`)
  return pick[1]
}

/** Root-relative URL (`/files/...`) for a statically validated `AssetId`. */
export const assetUrl = (id: AssetId, minWidth = 0): string => `/${assetPath(id, minWidth)}`

/** Responsive `srcSet` string (`/<path> <w>w, ...`) for DPR-aware `<img>` tags. */
export function assetSrcSet(id: AssetId): string {
  const renditions = sortedRenditions(id)
  if (renditions.length === 0) throw new Error(`asset ${id} has no renditions`)
  return renditions.map(([w, path]) => `/${path} ${w}w`).join(', ')
}
