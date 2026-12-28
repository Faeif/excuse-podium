import { assetUrl, hasAsset } from '@ep/assets'
import type { CreatorFrame } from '@ep/contracts'

export const RING: Record<CreatorFrame, string> = {
  marquee: 'border-marquee',
  onair: 'border-onair',
  saved: 'border-saved',
  logic: 'border-logic',
  chaos: 'border-chaos',
  drama: 'border-drama',
}

interface CreatorFaceProps {
  face: string
  frame?: CreatorFrame
  className?: string
}

/** The character somebody goes by, cut to a round picture of the head. */
export function CreatorFace({ face, frame = 'marquee', className = 'size-12' }: CreatorFaceProps) {
  return (
    <span
      className={`inline-flex shrink-0 overflow-hidden rounded-pill border-2 bg-ink-soft ${RING[frame]} ${className}`}
    >
      {hasAsset(face) && (
        <img
          src={assetUrl(face, 256)}
          alt=""
          loading="lazy"
          className="size-full translate-y-1/4 scale-150 object-cover object-top"
        />
      )}
    </span>
  )
}
