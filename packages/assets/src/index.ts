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

/** Smallest rendition at least `minWidth` wide, else the largest available. Path is relative to `public/`, which the web app serves at `/`. */
export function assetPath(id: AssetId, minWidth = 0): string {
  const renditions = Object.entries(entries[id]?.src ?? {})
    .map(([w, path]) => [Number(w), path] as const)
    .sort(([a], [b]) => a - b)
  const pick = renditions.find(([w]) => w >= minWidth) ?? renditions.at(-1)
  if (!pick) throw new Error(`asset ${id} has no renditions`)
  return pick[1]
}
