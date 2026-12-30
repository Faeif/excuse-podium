import type { ActorVisual, CastPose, PropSlot } from '@ep/contracts'
import { color } from '@ep/tokens'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { computeMouthOpenness } from '../CastRig.tsx'
import { alphaHex, shadeHex, tintHex } from './colorMath.ts'

type PixelConfig = Extract<ActorVisual, { kind: 'pixel-2d' }>

interface Pixel2DRendererProps {
  config: PixelConfig
  castName: string
  pose: CastPose
  isSpeaking: boolean
  getVoiceRmsLevel?: (() => number) | undefined
  className?: string
}

const GRID_W = 32
const GRID_H = 48
const PIXEL_SCALE = 10

function drawPixelProp(
  rect: (x: number, y: number, w: number, h: number, fill: string) => void,
  prop: PropSlot,
  accent: string,
  outline: string,
) {
  if (prop === 'none') return
  switch (prop) {
    case 'sword':
      rect(26, 10, 2, 14, tintHex(color.logic, 0.55))
      rect(27, 10, 1, 14, color.paper)
      rect(24, 24, 6, 2, color.marquee)
      rect(26, 26, 2, 4, color['muted-on-cream'])
      break
    case 'pickaxe':
      rect(26, 14, 2, 15, color['muted-on-cream'])
      rect(22, 13, 10, 2, color.logic)
      rect(21, 15, 2, 2, color.logic)
      rect(31, 15, 2, 2, color.logic)
      break
    case 'flashlight':
      rect(24, 23, 6, 3, outline)
      rect(25, 24, 4, 1, color['cream-dim'])
      rect(30, 20, 2, 9, color.spot)
      break
    case 'donut':
      rect(24, 22, 6, 6, color['cream-warm'])
      rect(25, 23, 4, 4, color.drama)
      rect(26, 24, 2, 2, outline)
      break
    case 'coffee':
      rect(25, 22, 5, 6, color.paper)
      rect(25, 24, 5, 2, color.chaos)
      rect(24, 21, 7, 1, outline)
      break
    case 'mic':
      rect(26, 22, 2, 7, outline)
      rect(25, 18, 4, 4, color['ink-soft'])
      rect(26, 19, 2, 1, accent)
      break
    case 'phone':
      rect(25, 20, 4, 7, outline)
      rect(26, 21, 2, 5, color.logic)
      break
    case 'gavel':
      rect(26, 20, 2, 9, color['muted-on-cream'])
      rect(23, 17, 8, 4, color.chaos)
      break
    default:
      rect(25, 21, 4, 6, accent)
      rect(26, 22, 2, 4, tintHex(accent, 0.35))
      break
  }
}

/**
 * Crisp 32x48 modern indie pixel-art sprite renderer with 1px dark outline, 3-tone cel shading,
 * natural eye blink, archetype headgear/outfits, ground shadow, and distinct pixel props.
 */
export function renderPixelFrame(
  ctx: CanvasRenderingContext2D,
  config: PixelConfig,
  pose: CastPose,
  mouthOpen: number,
  tick: number,
) {
  const [
    primary = color.logic,
    secondary = color['ink-soft'],
    skin = color['cream-warm'],
    accent = color.onair,
  ] = config.palette
  const outline = color.ink
  const primaryDark = shadeHex(primary, 0.72)
  const primaryLight = tintHex(primary, 0.28)
  const skinDark = shadeHex(skin, 0.84)

  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, GRID_W * PIXEL_SCALE, GRID_H * PIXEL_SCALE)

  // Elliptical pixel ground shadow
  ctx.fillStyle = alphaHex(color.ink, 0.35)
  ctx.fillRect(8 * PIXEL_SCALE, 44 * PIXEL_SCALE, 16 * PIXEL_SCALE, 2 * PIXEL_SCALE)
  ctx.fillRect(10 * PIXEL_SCALE, 43 * PIXEL_SCALE, 12 * PIXEL_SCALE, 4 * PIXEL_SCALE)

  const bob = Math.round(Math.sin(tick * 3.2) * 0.6)
  const rect = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.fillRect(x * PIXEL_SCALE, (y + bob) * PIXEL_SCALE, w * PIXEL_SCALE, h * PIXEL_SCALE)
  }

  // Head silhouette (1px outline + base + cel highlight/shadow)
  const headFill =
    config.archetype === 'ghost'
      ? color.paper
      : config.archetype === 'robot'
        ? color['cream-dim']
        : skin
  rect(9, 10, 14, 12, outline)
  rect(10, 11, 12, 10, headFill)
  rect(10, 11, 3, 9, tintHex(headFill, 0.2))
  rect(19, 12, 3, 9, skinDark)

  // Archetype headgear / hair
  if (config.archetype === 'mage') {
    rect(13, 2, 6, 3, outline)
    rect(14, 3, 4, 2, primary)
    rect(10, 5, 12, 4, outline)
    rect(11, 6, 10, 3, primary)
    rect(6, 9, 20, 3, outline)
    rect(7, 10, 18, 1, accent)
  } else if (config.archetype === 'detective') {
    rect(9, 6, 14, 4, outline)
    rect(10, 7, 12, 3, secondary)
    rect(6, 10, 20, 2, outline)
    rect(7, 10, 18, 1, primaryDark)
  } else if (config.archetype === 'cat') {
    rect(9, 6, 4, 4, outline)
    rect(10, 7, 2, 3, primary)
    rect(19, 6, 4, 4, outline)
    rect(20, 7, 2, 3, primary)
    rect(10, 9, 12, 3, primary)
  } else if (config.archetype === 'villain') {
    rect(7, 4, 4, 6, outline)
    rect(8, 5, 2, 4, accent)
    rect(21, 4, 4, 6, outline)
    rect(22, 5, 2, 4, accent)
    rect(9, 9, 14, 3, secondary)
  } else if (config.archetype === 'robot') {
    rect(15, 4, 2, 6, outline)
    rect(14, 3, 4, 3, accent)
    rect(10, 11, 12, 2, primaryDark)
  } else {
    rect(8, 7, 16, 5, outline)
    rect(9, 8, 14, 3, primary)
    rect(10, 8, 6, 1, primaryLight)
    rect(9, 11, 3, 2, primary)
    rect(20, 11, 3, 2, primary)
  }

  // Expressive Eyes with natural blink
  const eyeColor = config.archetype === 'robot' ? accent : outline
  const blink = pose === 'neutral' && Math.sin(tick * 2.1) > 0.96
  if (pose === 'roast-laugh' || blink) {
    rect(11, 15, 3, 1, eyeColor)
    rect(18, 15, 3, 1, eyeColor)
  } else if (pose === 'shocked-rage') {
    rect(11, 13, 3, 4, color.paper)
    rect(18, 13, 3, 4, color.paper)
    rect(12, 15, 1, 1, eyeColor)
    rect(19, 15, 1, 1, eyeColor)
    rect(11, 12, 3, 1, outline)
    rect(18, 12, 3, 1, outline)
  } else if (pose === 'facepalm-done') {
    rect(11, 15, 3, 1, eyeColor)
    rect(18, 15, 3, 1, eyeColor)
    rect(22, 12, 2, 3, color.logic)
  } else {
    rect(11, 14, 3, 3, color.paper)
    rect(18, 14, 3, 3, color.paper)
    rect(12, 14, 2, 3, eyeColor)
    rect(19, 14, 2, 3, eyeColor)
    rect(12, 14, 1, 1, color.paper)
    rect(19, 14, 1, 1, color.paper)
  }

  // Mouth synced to RMS
  if (mouthOpen > 0.35) {
    rect(13, 18, 6, 3, outline)
    rect(14, 19, 4, 2, accent)
  } else if (mouthOpen > 0.12) {
    rect(14, 19, 4, 2, accent)
  } else if (pose === 'roast-laugh') {
    rect(13, 18, 6, 2, color.paper)
    rect(13, 19, 6, 1, outline)
  } else {
    rect(14, 19, 4, 1, outline)
  }

  // Clothed Torso (outlined + 3-tone cel shaded + collar/emblem)
  rect(8, 22, 16, 13, outline)
  rect(9, 23, 14, 11, primary)
  rect(9, 23, 4, 10, primaryLight)
  rect(19, 23, 4, 11, primaryDark)
  // Collar / scarf / tie detail
  rect(14, 23, 4, 3, color.paper)
  rect(15, 24, 2, 7, accent)
  // Belt
  rect(9, 32, 14, 2, secondary)
  rect(15, 32, 2, 2, color.marquee)

  // Arms by pose
  if (pose === 'shocked-rage') {
    rect(4, 14, 4, 10, outline)
    rect(5, 15, 2, 8, primary)
    rect(24, 14, 4, 10, outline)
    rect(25, 15, 2, 8, primary)
  } else if (pose === 'facepalm-done') {
    rect(6, 16, 6, 4, outline)
    rect(7, 17, 4, 2, headFill)
    rect(24, 23, 4, 10, outline)
    rect(25, 24, 2, 8, primary)
  } else {
    const armShift = mouthOpen > 0.2 ? -1 : 0
    rect(4, 23 + armShift, 4, 10, outline)
    rect(5, 24 + armShift, 2, 6, primary)
    rect(5, 30 + armShift, 2, 2, headFill)
    rect(24, 23 - armShift, 4, 10, outline)
    rect(25, 24 - armShift, 2, 6, primary)
    rect(25, 30 - armShift, 2, 2, headFill)
  }

  // Legs + shoes (or floating ghost tail)
  if (config.archetype === 'ghost') {
    rect(9, 35, 14, 5, outline)
    rect(10, 35, 3, 4, headFill)
    rect(15, 35, 3, 3, headFill)
    rect(19, 35, 3, 4, headFill)
  } else {
    rect(10, 35, 5, 8, outline)
    rect(11, 35, 3, 6, secondary)
    rect(9, 41, 6, 3, outline)
    rect(10, 42, 4, 1, accent)

    rect(17, 35, 5, 8, outline)
    rect(18, 35, 3, 6, secondary)
    rect(17, 41, 6, 3, outline)
    rect(18, 42, 4, 1, accent)
  }

  // Distinct pixel prop in right hand
  drawPixelProp(rect, config.prop, accent, outline)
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
    canvas.width = GRID_W * PIXEL_SCALE
    canvas.height = GRID_H * PIXEL_SCALE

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
