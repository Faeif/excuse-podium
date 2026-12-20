import { type AssetId, assetSrcSet, assetUrl } from '@ep/assets'

export interface StickerProps {
  id: AssetId
  size?: number
  alt?: string
  className?: string
}

export function Sticker({ id, size = 48, alt = '', className = '' }: StickerProps) {
  const decorative = alt === ''
  return (
    <img
      src={assetUrl(id, size * 2)}
      srcSet={assetSrcSet(id)}
      sizes={`${size}px`}
      width={size}
      height={size}
      alt={alt}
      aria-hidden={decorative || undefined}
      draggable={false}
      className={['inline-block shrink-0 select-none object-contain', className]
        .filter(Boolean)
        .join(' ')}
    />
  )
}
