import { type AssetId, assetUrl, hasAsset } from '@ep/assets'

export interface StickerProps {
  id: AssetId
  size?: 'xs' | 'sm' | 'md' | 'lg'
  alt?: string
  className?: string
}

const SIZE_CLASS: Record<NonNullable<StickerProps['size']>, string> = {
  xs: 'size-5',
  sm: 'size-7',
  md: 'size-10',
  lg: 'size-14',
}

/** Renders a bundled Purist sticker from `@ep/assets` (preferred over raw Unicode emojis). */
export function Sticker({ id, size = 'sm', alt = '', className = '' }: StickerProps) {
  if (!hasAsset(id)) return null
  return (
    <img
      src={assetUrl(id, size === 'lg' ? 256 : 128)}
      alt={alt}
      draggable={false}
      className={`inline-block shrink-0 object-contain ${SIZE_CLASS[size]} ${className}`}
    />
  )
}
