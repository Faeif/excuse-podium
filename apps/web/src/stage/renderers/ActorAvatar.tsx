import { assetUrl, hasAsset } from '@ep/assets'
import type { ActorVisual, CastPose } from '@ep/contracts'
import { memo, useEffect, useState } from 'react'
import { peekActorSnapshotUrl, requestActorSnapshotUrl } from './actorSnapshotCache.ts'

interface ActorAvatarProps {
  visual?: ActorVisual | undefined
  portrait?: string | undefined
  alt?: string
  pose?: CastPose
  /** True for square head/shoulder thumbnails (CastCard, Also listening, Inbox); false for full-body poster covers. */
  avatar?: boolean
  size?: 256 | 512 | 1024
  className?: string
}

/**
 * Single Source of Truth for static character artwork across Explore, StoryDetail, CastCard, Inbox, and HUD.
 * Always renders a lightweight `<img>` backed by our non-blocking idle/toBlob snapshot cache — ZERO live `<canvas>` loops
 * and ZERO cold-start main-thread Long Tasks!
 */
export const ActorAvatar = memo(function ActorAvatar({
  visual,
  portrait,
  alt = '',
  pose = 'neutral',
  avatar = false,
  size = 256,
  className = '',
}: ActorAvatarProps) {
  const isCustom = Boolean(
    visual &&
      visual.kind !== 'portrait' &&
      visual.kind !== 'living-portrait' &&
      visual.kind !== 'model-3d',
  )
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(() =>
    visual && isCustom ? peekActorSnapshotUrl(visual, { pose, avatar }) : null,
  )

  useEffect(() => {
    if (!visual || !isCustom) {
      setSnapshotUrl(null)
      return
    }
    const immediate = peekActorSnapshotUrl(visual, { pose, avatar })
    if (immediate) {
      setSnapshotUrl(immediate)
      return
    }
    let active = true
    requestActorSnapshotUrl(visual, { pose, avatar }).then((url) => {
      if (active) setSnapshotUrl(url)
    })
    return () => {
      active = false
    }
  }, [visual, isCustom, pose, avatar])

  if (isCustom) {
    if (!snapshotUrl) {
      return (
        <span
          aria-hidden="true"
          className={`block animate-pulse rounded-md bg-cream/5 ${className}`}
        />
      )
    }
    return (
      <img
        src={snapshotUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        style={visual?.kind === 'pixel-2d' ? { imageRendering: 'pixelated' } : undefined}
        className={className}
      />
    )
  }

  if (portrait && hasAsset(portrait)) {
    return (
      <img
        src={assetUrl(portrait, size)}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={className}
      />
    )
  }

  return null
})
