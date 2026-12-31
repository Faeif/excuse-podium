import catalogMetaJson from '../../../../packages/assets/catalog-meta.json' with { type: 'json' }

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
