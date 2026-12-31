import { PICTURE_WIDTHS, readOwnAsset, readThingDefaults } from '@ep/contracts'
import audioManifestJson from '../audio-manifest.json' with { type: 'json' }
import catalogMetaJson from '../catalog-meta.json' with { type: 'json' }
import manifest from '../manifest.json' with { type: 'json' }
import sceneSoundJson from '../scene-sound.json' with { type: 'json' }
import thingsJson from '../things.json' with { type: 'json' }

/** One of the game's pictures, or one somebody brought themselves. */
export type AssetId = keyof typeof manifest | `own.${string}`
export type AssetEntry = {
  kind: string
  width: number
  height: number
  src: Record<string, string>
}

export type AudioAssetId = keyof typeof audioManifestJson
export type AudioAssetEntry = {
  kind: 'bgm' | 'sting'
  path: string
  durationMs: number
  lufsTarget: number
  license: string
  source: string
}

/** Steps are eighth notes: a digit plays that note of the chord, `k` a kick, `h` a hat, `.` rests. */
export interface SceneTheme {
  bpm: number
  wave: 'sine' | 'triangle' | 'sawtooth' | 'square'
  /** MIDI notes; each chord lasts one pattern. */
  chords: readonly (readonly number[])[]
  pluck: string
  bass: string
  beat: string
}
/** `cycles` and `depth` make a layer swell that many times per loop, so the loop has no seam. */
export type AirLayer = { hz: number; gain: number; cycles: number; depth: number } & (
  | { source: 'tone' }
  | { source: 'noise'; filter: 'lowpass' | 'highpass' | 'bandpass'; q: number }
)
type ThemeId = keyof typeof sceneSoundJson.themes
export type AirId = keyof typeof sceneSoundJson.air

export const sceneThemes = sceneSoundJson.themes as Record<ThemeId, SceneTheme>
export const sceneAir = sceneSoundJson.air as Record<AirId, AirLayer[]>
const scenePlaces = sceneSoundJson.places as Record<string, { theme: ThemeId; air: AirId }>

/** The music and background noise of a place, or null for a picture we know nothing about. */
export const sceneSoundOf = (backdrop: string) => scenePlaces[backdrop] ?? null

const entries: Record<string, AssetEntry> = manifest
export const audioManifest: Record<AudioAssetId, AudioAssetEntry> = audioManifestJson as Record<
  AudioAssetId,
  AudioAssetEntry
>

export const assetIds = Object.keys(manifest) as AssetId[]
export const hasAsset = (id: string): id is AssetId => id in entries || readOwnAsset(id) !== null
export const hasAudioAsset = (id: string): id is AudioAssetId => id in audioManifest

export const audioAssetUrl = (id: AudioAssetId): string => `/${audioManifest[id].path}`

function sortedRenditions(id: AssetId): readonly (readonly [width: number, path: string])[] {
  const own = readOwnAsset(id)
  if (own) {
    const file = `api/pictures/${own.id.replaceAll('-', '')}/${own.pose}`
    return PICTURE_WIDTHS[own.kind].map((width) => [width, `${file}-${width}.webp`] as const)
  }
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

export type ThingGroup = keyof typeof thingsJson
export const thingGroups: Record<ThingGroup, Record<string, unknown>> = thingsJson
export const THING_GROUPS = Object.keys(thingsJson) as ThingGroup[]
export const thingDefaults = readThingDefaults(thingGroups)

export type CatalogAssetBucket =
  'character' | 'backdrop' | 'situation_cg' | 'prop' | 'cover' | 'bgm' | 'sfx' | 'stage_3d'

export interface CatalogAssetMeta {
  id: string
  bucket: CatalogAssetBucket
  style: string
  mood: string
  timeOfDay: string
  labelEn: string
  labelTh: string
  pairedBgmId?: string
  durationMs?: number
  poses?: Record<string, string>
  tags: string[]
}

export const assetCatalog: readonly CatalogAssetMeta[] = (
  catalogMetaJson as { items: CatalogAssetMeta[] }
).items

export function searchAssetCatalog(opts: {
  bucket?: CatalogAssetBucket | undefined
  style?: string | undefined
  mood?: string | undefined
  timeOfDay?: string | undefined
  query?: string | undefined
  limit?: number | undefined
}): readonly CatalogAssetMeta[] {
  const q = opts.query?.trim().toLowerCase() ?? ''
  const limit = Math.max(1, Math.min(opts.limit ?? 30, 150))
  const out: CatalogAssetMeta[] = []
  for (const item of assetCatalog) {
    if (opts.bucket && item.bucket !== opts.bucket) continue
    if (opts.style && opts.style !== 'all' && item.style !== opts.style) continue
    if (opts.mood && opts.mood !== 'all' && item.mood !== opts.mood) continue
    if (opts.timeOfDay && opts.timeOfDay !== 'all' && item.timeOfDay !== opts.timeOfDay) continue
    if (q) {
      const hay = `${item.id} ${item.labelEn} ${item.labelTh} ${item.tags.join(' ')}`.toLowerCase()
      if (!hay.includes(q)) continue
    }
    out.push(item)
    if (out.length >= limit) break
  }
  return out
}
