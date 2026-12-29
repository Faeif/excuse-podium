import type { ActorVisual, CastPose } from '@ep/contracts'
import { color } from '@ep/tokens'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { computeMouthOpenness } from '../CastRig.tsx'

type PixelConfig = Extract<ActorVisual, { kind: 'pixel-2d' }>

interface Pixel2DRendererProps {
  config: PixelConfig
  castName: string
  pose: CastPose
  isSpeaking: boolean
  getVoiceRmsLevel?: (() => number) | undefined
  className?: string
}

/** Crisp 16x24 procedural pixel-art sprite renderer with archetype headgear, 4 poses, and live mouth animation. */
export function renderPixelFrame(
  ctx: CanvasRenderingContext2D,
  config: PixelConfig,
  pose: CastPose,
  mouthOpen: number,
  tick: number,
) {
  const [
    primary = color.logic,
    secondary = color.ink,
    skin = color['cream-warm'],
    accent = color.onair,
  ] = config.palette
  const px = 16
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, 16 * px, 24 * px)

  const bob = Math.round(Math.sin(tick * 3) * 0.5)
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(x * px, (y + bob) * px, w * px, h * px)
  }

  // Headgear / Archetype silhouette
  if (config.archetype === 'mage') {
    rect(6, 0, 4, 2, primary)
    rect(4, 2, 8, 2, primary)
    rect(2, 4, 12, 1, accent)
  } else if (config.archetype === 'detective') {
    rect(4, 2, 8, 2, secondary)
    rect(2, 4, 12, 1, secondary)
  } else if (config.archetype === 'cat') {
    rect(4, 2, 2, 2, primary)
    rect(10, 2, 2, 2, primary)
  } else if (config.archetype === 'villain') {
    rect(3, 1, 2, 3, accent)
    rect(11, 1, 2, 3, accent)
  } else if (config.archetype === 'robot') {
    rect(7, 1, 2, 2, accent)
  } else {
    rect(4, 3, 8, 2, primary)
  }

  // Head
  const headColor =
    config.archetype === 'ghost'
      ? color.cream
      : config.archetype === 'robot'
        ? color['cream-dim']
        : skin
  rect(4, 5, 8, 6, headColor)

  // Eyes
  const eyeColor = config.archetype === 'robot' ? accent : color.ink
  if (pose === 'roast-laugh') {
    rect(5, 7, 2, 1, eyeColor)
    rect(9, 7, 2, 1, eyeColor)
  } else {
    rect(5, 6, 2, 2, eyeColor)
    rect(9, 6, 2, 2, eyeColor)
  }

  // Mouth synced to voice RMS
  if (mouthOpen > 0.35) {
    rect(6, 9, 4, 2, accent)
  } else if (mouthOpen > 0.1) {
    rect(7, 9, 2, 1, accent)
  } else {
    rect(6, 9, 4, 1, secondary)
  }

  // Torso
  rect(4, 11, 8, 7, primary)
  rect(6, 12, 4, 4, secondary)

  // Arms by pose
  if (pose === 'shocked-rage') {
    rect(2, 7, 2, 5, primary)
    rect(12, 7, 2, 5, primary)
  } else if (pose === 'facepalm-done') {
    rect(3, 8, 3, 3, headColor)
    rect(12, 12, 2, 5, primary)
  } else {
    const armShift = mouthOpen > 0.2 ? -1 : 0
    rect(2, 12 + armShift, 2, 5, primary)
    rect(12, 12 - armShift, 2, 5, primary)
  }

  // Legs (ghost floats)
  if (config.archetype === 'ghost') {
    rect(4, 18, 2, 3, headColor)
    rect(7, 18, 2, 2, headColor)
    rect(10, 18, 2, 3, headColor)
  } else {
    rect(5, 18, 2, 5, secondary)
    rect(9, 18, 2, 5, secondary)
  }

  // Simple prop block in right hand
  if (config.prop !== 'none') {
    rect(14, 10, 2, 5, accent)
  }
}

export function Pixel2DRenderer({
  config,
  castName,
  pose,
  isSpeaking,
  getVoiceRmsLevel,
  className = '',
}: Pixel2DRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = useReducedMotion()
  const rmsRef = useRef(getVoiceRmsLevel)
  rmsRef.current = getVoiceRmsLevel

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = 16 * 16
    canvas.height = 24 * 16

    if (reducedMotion) {
      renderPixelFrame(ctx, config, pose, isSpeaking ? 0.5 : 0, 0)
      return
    }

    let rafId = 0
    const start = performance.now()
    const loop = (now: number) => {
      let level = 0
      if (isSpeaking) {
        try {
          level = rmsRef.current?.() ?? 0.45
        } catch {
          level = 0.45
        }
      }
      const openness = isSpeaking ? Math.max(0.2, computeMouthOpenness(level)) : 0
      renderPixelFrame(ctx, config, pose, openness, (now - start) / 1000)
      rafId = requestAnimationFrame(loop)
    }
    rafId = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafId)
  }, [config, pose, isSpeaking, reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={castName}
      style={{ imageRendering: 'pixelated' }}
      className={`h-full w-full object-contain ${className}`}
    />
  )
}
