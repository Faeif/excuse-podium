import { assetUrl, hasAsset } from '@ep/assets'
import type { ActorVisual, CastPose } from '@ep/contracts'
import { useMemo } from 'react'
import { getActorSnapshotUrl } from './actorSnapshotCache.ts'

interface ActorAvatarProps {
  visual?: ActorVisual | undefined
  portrait?: string | undefined
  alt?: string
  pose?: CastPose
  /** True for square head/shoulder thumbnails (CastCard, Also listening); false for full-body poster covers. */
  avatar?: boolean
  size?: 256 | 512 | 1024
  className?: string
}

/**
 * Single Source of Truth for static character artwork across Explore, StoryDetail, CastCard, and HUD.
 * Always renders a lightweight `<img>` (backed by the singleton offscreen snapshot cache for procedural
 * 2.5D/Pixel/Blocky-3D visuals, or CDN/static WebP for standard portraits) — ZERO live `<canvas>` loops.
 */
export function ActorAvatar({
  visual,
  portrait,
  alt = '',
  pose = 'neutral',
  avatar = false,
  size = 256,
  className = '',
}: ActorAvatarProps) {
  const snapshotUrl = useMemo(() => {
    if (!visual || visual.kind === 'portrait') return null
    return getActorSnapshotUrl(visual, { pose, avatar })
  }, [visual, pose, avatar])

  if (snapshotUrl) {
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
}
