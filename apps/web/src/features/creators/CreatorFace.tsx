import { assetUrl, hasAsset } from '@ep/assets'

/** The character somebody goes by, cut to a round picture of the head. */
export function CreatorFace({ face, className = 'size-12' }: { face: string; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 overflow-hidden rounded-pill border-2 border-marquee bg-ink-soft ${className}`}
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
