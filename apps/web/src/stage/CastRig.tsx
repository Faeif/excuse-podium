import { type AssetId, assetSrcSet, assetUrl, hasAsset } from '@ep/assets'
import type { ActorRig, ActorVisual, CastPose } from '@ep/contracts'
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LivingPortraitRenderer } from './renderers/LivingPortraitRenderer.tsx'
import { Pixel2DRenderer } from './renderers/Pixel2DRenderer.tsx'
import { Stickman2DRenderer } from './renderers/Stickman2DRenderer.tsx'
import { SandboxHost } from './SandboxHost.tsx'
import { LazyModel3D } from './three/LazyModel3D.tsx'
import { LazyThreeStage } from './three/LazyThreeStage.tsx'

export type MouthFrame = 'closed' | 'half' | 'wide'

export interface CastRigProps {
  stageId?: string
  castId: string
  castName: string
  pose: CastPose
  /** Optional custom HTTPS URL for User-Created or AI-Generated UGC character art. */
  asset?: string
  /** Optional multi-style procedural / 3D / enhanced-motion visual config. */
  visual?: ActorVisual | undefined
  /** Sandboxed custom-2d actor rig code (when `visual.kind === 'custom-2d'`). */
  customRig?: ActorRig | undefined
  isSpeaking?: boolean
  /** Live RMS loudness callback (`0..1`) from `HostAudioMixer.getVoiceRmsLevel()`. */
  getVoiceRmsLevel?: () => number
  size?: 'sm' | 'md' | 'lg' | 'scene'
  className?: string
}

const RMS_NOISE_GATE = 0.04

export function computeMouthOpenness(rmsLevel: number): number {
  if (!Number.isFinite(rmsLevel) || rmsLevel <= RMS_NOISE_GATE) return 0
  return Math.min(1, Math.max(0, (rmsLevel - RMS_NOISE_GATE) / (1 - RMS_NOISE_GATE)))
}

/** Map already-gated `openness` (`0..1`) to discrete mouth frame without double-gating. */
export function selectMouthFrameFromOpenness(openness: number): MouthFrame {
  if (!Number.isFinite(openness) || openness <= 0) return 'closed'
  if (openness < 0.45) return 'half'
  return 'wide'
}

export function selectMouthFrame(rmsLevel: number): MouthFrame {
  return selectMouthFrameFromOpenness(computeMouthOpenness(rmsLevel))
}

/** Reject XSS/non-HTTPS URLs (e.g. `javascript:`, `data:`, `http:`, `//evil.com`). */
export function sanitizePortraitUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed || /[\p{Cc}\p{Cf}]/u.test(trimmed)) return null

  if (trimmed.startsWith('/files/') && !trimmed.startsWith('//') && !trimmed.includes('..')) {
    return trimmed
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:') {
      return parsed.toString()
    }
  } catch {
    return null
  }
  return null
}

/** Grapheme-safe initials so Thai tone marks and emoji surrogate pairs are never split. */
export function extractGraphemeInitials(name: string, maxGraphemes = 2): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter('th', { granularity: 'grapheme' })
    const clusters = [...seg.segment(trimmed)].map((s) => s.segment)
    return clusters.slice(0, maxGraphemes).join('') || '?'
  }
  return [...trimmed].slice(0, maxGraphemes).join('') || '?'
}

const SIZE_MIN_WIDTH: Record<NonNullable<CastRigProps['size']>, number> = {
  sm: 360,
  md: 480,
  lg: 768,
  scene: 1024,
}

export function resolveCastRigAsset(
  stageId: string | undefined,
  castId: string,
  pose: CastPose,
  asset?: string,
  size: NonNullable<CastRigProps['size']> = 'md',
): { src: string; srcSet?: string } | null {
  const minW = SIZE_MIN_WIDTH[size]
  const names = [asset, stageId && `cast.${stageId}.${castId}`].filter((name) => name !== undefined)
  const art = names
    .flatMap((name) => [`${name}.${pose}`, `${name}.neutral`, name])
    .find((name): name is AssetId => hasAsset(name))
  return art ? { src: assetUrl(art, minW), srcSet: assetSrcSet(art) } : null
}

const SIZE_CLASS: Record<NonNullable<CastRigProps['size']>, string> = {
  sm: 'h-32 w-32',
  md: 'h-56 w-56',
  lg: 'h-72 w-72',
  scene: 'aspect-square h-full max-w-full',
}

const POSE_KICK_ROTATE: Record<CastPose, number> = {
  neutral: 0,
  'roast-laugh': -3,
  'shocked-rage': 3,
  'facepalm-done': -4,
}

export function CastRig({
  stageId,
  castId,
  castName,
  pose,
  asset,
  visual,
  customRig,
  isSpeaking = false,
  getVoiceRmsLevel,
  size = 'md',
  className = '',
}: CastRigProps) {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion()
  const [mouthFrame, setMouthFrame] = useState<MouthFrame>('closed')
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null)
  const [rigFailed, setRigFailed] = useState(false)

  const rmsGetterRef = useRef(getVoiceRmsLevel)
  rmsGetterRef.current = getVoiceRmsLevel
  const mouthFrameRef = useRef<MouthFrame>('closed')

  // MotionValues drive 60fps squash-and-stretch with ZERO React re-renders per frame
  const rawScaleX = useMotionValue(1)
  const rawScaleY = useMotionValue(1)
  const rawY = useMotionValue(0)
  const scaleX = useSpring(rawScaleX, { stiffness: 520, damping: 24, mass: 0.5 })
  const scaleY = useSpring(rawScaleY, { stiffness: 520, damping: 24, mass: 0.5 })
  const y = useSpring(rawY, { stiffness: 460, damping: 22, mass: 0.5 })

  const resolved = resolveCastRigAsset(stageId, castId, pose, asset, size)
  const resolvedSrc = resolved?.src ?? null
  const imgBroken = resolvedSrc !== null && brokenSrc === resolvedSrc

  const bounceScale =
    visual?.kind === 'portrait' ? visual.bounce * (visual.motion === 'pngtuber' ? 1.8 : 1) : 1

  // Sync live RMS mouth-flap ONLY while speaking (zero idle rAF drain, zero 60fps setState!)
  useEffect(() => {
    if (!isSpeaking || reducedMotion) {
      rawScaleX.set(1)
      rawScaleY.set(1)
      rawY.set(0)
      if (mouthFrameRef.current !== 'closed') {
        mouthFrameRef.current = 'closed'
        setMouthFrame('closed')
      }
      return
    }
    let rafId = 0
    const tick = () => {
      let level = 0
      try {
        level = rmsGetterRef.current?.() ?? 0
      } catch {
        level = 0
      }
      const openness = computeMouthOpenness(level)
      rawScaleY.set(1 + openness * 0.05 * bounceScale)
      rawScaleX.set(1 - openness * 0.028 * bounceScale)
      rawY.set(-openness * 7 * bounceScale)

      const nextFrame = selectMouthFrameFromOpenness(openness)
      if (nextFrame !== mouthFrameRef.current) {
        mouthFrameRef.current = nextFrame
        setMouthFrame(nextFrame)
      }
      rafId = window.requestAnimationFrame(tick)
    }
    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [isSpeaking, reducedMotion, rawScaleX, rawScaleY, rawY, bounceScale])

  // Organic jittered micro-blink dip (no robotic lockstep, no glitch horizontal line!)
  useEffect(() => {
    if (reducedMotion || isSpeaking) return
    let active = true
    let outerTimer: ReturnType<typeof setTimeout> | null = null
    let dipTimer: ReturnType<typeof setTimeout> | null = null

    const scheduleNext = () => {
      const delay = 2400 + Math.floor(Math.random() * 2800)
      outerTimer = setTimeout(() => {
        if (!active) return
        rawScaleY.set(0.98)
        rawScaleX.set(1.012)
        dipTimer = setTimeout(() => {
          if (!active) return
          rawScaleY.set(1)
          rawScaleX.set(1)
          scheduleNext()
        }, 120)
      }, delay)
    }
    scheduleNext()

    return () => {
      active = false
      if (outerTimer) clearTimeout(outerTimer)
      if (dipTimer) clearTimeout(dipTimer)
    }
  }, [reducedMotion, isSpeaking, rawScaleX, rawScaleY])

  return (
    <div
      data-pose={pose}
      data-mouth={mouthFrame}
      data-speaking={isSpeaking ? 'true' : 'false'}
      className={`relative inline-flex flex-col items-center justify-end select-none ${SIZE_CLASS[size]} ${className}`}
    >
      {/* Full-bleed cutout sprite anchored at origin-bottom (ZERO rectangular box/border!) */}
      <motion.div
        key={pose}
        initial={reducedMotion ? false : { rotate: POSE_KICK_ROTATE[pose], scale: 0.96 }}
        animate={{
          rotate:
            visual?.kind === 'portrait' && visual.motion === 'cutout' && isSpeaking
              ? POSE_KICK_ROTATE[pose] * 0.65
              : 0,
          scale: 1,
        }}
        transition={
          reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 18 }
        }
        style={reducedMotion ? undefined : { scaleX, scaleY, y, transformOrigin: '50% 100%' }}
        className="relative flex h-full w-full items-end justify-center"
      >
        {visual?.kind === 'stickman-2d' ? (
          <Stickman2DRenderer
            config={visual}
            castName={castName}
            pose={pose}
            isSpeaking={isSpeaking}
            getVoiceRmsLevel={getVoiceRmsLevel}
          />
        ) : visual?.kind === 'pixel-2d' ? (
          <Pixel2DRenderer
            config={visual}
            castName={castName}
            pose={pose}
            isSpeaking={isSpeaking}
            getVoiceRmsLevel={getVoiceRmsLevel}
          />
        ) : visual?.kind === 'blocky-3d' ? (
          <LazyThreeStage
            transparent
            actors={[
              {
                id: castId,
                name: castName,
                pose,
                config: visual,
                isSpeaking,
                slotIndex: 0,
                slotCount: 1,
              },
            ]}
            getVoiceRmsLevel={getVoiceRmsLevel}
          />
        ) : visual?.kind === 'custom-2d' && customRig && !rigFailed ? (
          <SandboxHost
            mode="actor"
            title={castName}
            code={customRig.code}
            width={360}
            height={420}
            knobs={Object.fromEntries(customRig.knobs.map((k) => [k.id, k.value]))}
            liveState={{ pose, speaking: isSpeaking, prop: visual.prop }}
            onFallback={() => setRigFailed(true)}
            className="h-full w-full"
          />
        ) : visual?.kind === 'model-3d' && visual.assetId ? (
          <LazyModel3D
            config={visual}
            castName={castName}
            pose={pose}
            isSpeaking={isSpeaking}
            getVoiceRmsLevel={getVoiceRmsLevel}
          />
        ) : visual?.kind === 'living-portrait' && resolved && !imgBroken ? (
          <LivingPortraitRenderer
            src={resolved.src}
            alt={castName}
            pose={pose}
            config={visual}
            isSpeaking={isSpeaking}
            getVoiceRmsLevel={getVoiceRmsLevel}
          />
        ) : resolved && !imgBroken ? (
          <img
            src={resolved.src}
            srcSet={resolved.srcSet}
            alt={castName}
            draggable={false}
            onError={() => setBrokenSrc(resolved.src)}
            className={`h-full w-full origin-bottom animate-breathe object-contain object-bottom motion-reduce:animate-none ${
              isSpeaking ? 'drop-shadow-lg' : 'drop-shadow-md'
            }`}
          />
        ) : (
          <div className="flex h-24 w-24 items-center justify-center rounded-pill border-3 border-ink bg-ink-soft font-display text-heading font-black text-marquee shadow-stage">
            {extractGraphemeInitials(castName)}
          </div>
        )}
      </motion.div>

      {/* Fixed-height 3-bar EQ speaking pill so the badge never jitters vertically */}
      {isSpeaking && size !== 'scene' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 flex h-7 items-center gap-1.5 rounded-pill border-2 border-ink bg-marquee px-3 shadow-offset-onair"
        >
          <span className="flex h-4 items-end gap-0.5">
            <span
              className={`w-1 rounded-pill bg-onair transition-all duration-fast motion-reduce:transition-none ${
                reducedMotion
                  ? 'h-2.5 bg-saved'
                  : mouthFrame === 'wide'
                    ? 'h-4'
                    : mouthFrame === 'half'
                      ? 'h-2.5'
                      : 'h-1'
              }`}
            />
            <span
              className={`w-1 rounded-pill bg-onair transition-all duration-fast motion-reduce:transition-none ${
                reducedMotion
                  ? 'h-3.5 bg-saved'
                  : mouthFrame === 'wide'
                    ? 'h-3'
                    : mouthFrame === 'half'
                      ? 'h-3.5'
                      : 'h-1.5'
              }`}
            />
            <span
              className={`w-1 rounded-pill bg-onair transition-all duration-fast motion-reduce:transition-none ${
                reducedMotion
                  ? 'h-2 bg-saved'
                  : mouthFrame === 'wide'
                    ? 'h-4'
                    : mouthFrame === 'half'
                      ? 'h-2'
                      : 'h-1'
              }`}
            />
          </span>
          <span className="font-display text-micro font-extrabold text-ink">
            {reducedMotion
              ? t('stage.castRig.speakingReduced')
              : mouthFrame === 'wide'
                ? t('stage.castRig.speakingLoud')
                : t('stage.castRig.speakingLive')}
          </span>
        </div>
      )}
    </div>
  )
}
