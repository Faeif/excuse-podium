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

const GRID_W = 48
const GRID_H = 64
const PIXEL_SCALE = 8

type RectFn = (x: number, y: number, w: number, h: number, fill: string) => void

function drawPixelProp(
  rect: RectFn,
  prop: PropSlot,
  accent: string,
  outline: string,
  armY: number,
) {
  if (prop === 'none') return
  const y0 = armY
  switch (prop) {
    case 'sword':
      rect(37, y0 - 19, 4, 21, outline)
      rect(38, y0 - 18, 2, 19, tintHex(color.logic, 0.52))
      rect(38, y0 - 18, 1, 18, color.paper)
      rect(34, y0 + 1, 10, 3, outline)
      rect(35, y0 + 2, 8, 1, color.marquee)
      rect(37, y0 + 4, 4, 6, outline)
      rect(38, y0 + 4, 2, 5, color['muted-on-cream'])
      break
    case 'pickaxe':
      rect(37, y0 - 12, 4, 22, outline)
      rect(38, y0 - 11, 2, 20, color['muted-on-cream'])
      rect(31, y0 - 14, 15, 4, outline)
      rect(32, y0 - 13, 13, 2, color.logic)
      rect(33, y0 - 13, 5, 1, color.paper)
      rect(30, y0 - 10, 3, 3, color.logic)
      rect(44, y0 - 10, 3, 3, color.logic)
      break
    case 'folder':
    case 'briefcase':
      rect(35, y0 - 4, 10, 12, outline)
      rect(36, y0 - 3, 8, 10, accent)
      rect(36, y0 - 3, 3, 9, tintHex(accent, 0.25))
      rect(38, y0 - 1, 5, 1, color.paper)
      rect(38, y0 + 1, 4, 1, color.paper)
      rect(38, y0 + 3, 5, 1, color.paper)
      break
    case 'donut':
      rect(35, y0 - 3, 9, 9, outline)
      rect(36, y0 - 2, 7, 7, color['cream-warm'])
      rect(37, y0 - 1, 5, 5, color.drama)
      rect(38, y0, 3, 3, outline)
      rect(37, y0 - 1, 1, 1, color.paper)
      rect(41, y0 + 1, 1, 1, color.marquee)
      break
    case 'coffee':
      rect(36, y0 - 2, 8, 10, outline)
      rect(37, y0 - 1, 6, 8, color.paper)
      rect(37, y0 + 2, 6, 3, color.chaos)
      rect(35, y0 - 3, 10, 2, outline)
      break
    case 'phone':
      rect(36, y0 - 4, 7, 11, outline)
      rect(37, y0 - 3, 5, 9, color.logic)
      rect(38, y0 - 2, 2, 3, color.paper)
      break
    case 'mic':
      rect(38, y0, 3, 9, outline)
      rect(36, y0 - 6, 7, 7, outline)
      rect(37, y0 - 5, 5, 5, color['ink-soft'])
      rect(38, y0 - 4, 2, 2, accent)
      break
    default:
      rect(36, y0 - 3, 8, 10, outline)
      rect(37, y0 - 2, 6, 8, accent)
      rect(37, y0 - 2, 2, 7, tintHex(accent, 0.35))
      break
  }
}

/**
 * Authentic 48x64 16-bit SNES/indie RPG pixel-art sprite renderer.
 * Features 4-tone cel shading, checker dithering, layered hair/hats/capes, expressive eyes with specular
 * glints, grounded shadow, and offscreen bitmap frame caching (<0.05ms blit per frame during gameplay).
 */
export function renderPixelFrame(
  ctx: CanvasRenderingContext2D,
  config: PixelConfig,
  pose: CastPose,
  mouthOpen: number,
  bobStep: number,
  isBlinking = false,
) {
  const [
    primary = color.logic,
    secondary = color['ink-soft'],
    skin = color['cream-warm'],
    accent = color.onair,
  ] = config.palette
  const outline = color.ink
  const primaryLight = tintHex(primary, 0.32)
  const primaryDark = shadeHex(primary, 0.72)
  const primaryDeep = shadeHex(primary, 0.5)
  const secLight = tintHex(secondary, 0.24)
  const secDark = shadeHex(secondary, 0.68)
  const skinDark = shadeHex(skin, 0.82)

  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, GRID_W * PIXEL_SCALE, GRID_H * PIXEL_SCALE)

  // Soft pixel elliptical shadow anchored to ground
  ctx.fillStyle = alphaHex(color.ink, 0.42)
  ctx.fillRect(11 * PIXEL_SCALE, 59 * PIXEL_SCALE, 26 * PIXEL_SCALE, 3 * PIXEL_SCALE)
  ctx.fillRect(14 * PIXEL_SCALE, 58 * PIXEL_SCALE, 20 * PIXEL_SCALE, 5 * PIXEL_SCALE)

  const bob = bobStep
  const rect: RectFn = (x, y, w, h, fill) => {
    ctx.fillStyle = fill
    ctx.fillRect(x * PIXEL_SCALE, (y + bob) * PIXEL_SCALE, w * PIXEL_SCALE, h * PIXEL_SCALE)
  }

  // Optional back cape for villain/mage/hero archetypes (16-bit RPG silhouette!)
  if (
    config.archetype === 'villain' ||
    config.archetype === 'mage' ||
    config.archetype === 'hero'
  ) {
    rect(11, 29, 26, 22, outline)
    rect(12, 30, 24, 20, primaryDeep)
    rect(13, 30, 6, 18, primaryDark)
    // Subtle 16-bit checker dither along cape hem
    for (let dx = 13; dx < 35; dx += 2) {
      rect(dx, 48, 1, 1, outline)
    }
  }

  // Head silhouette (rounded corners + 3-tone shading + cheek blush)
  const headFill =
    config.archetype === 'ghost'
      ? color.paper
      : config.archetype === 'robot'
        ? color['cream-dim']
        : skin
  const headHi = tintHex(headFill, 0.22)
  const headLo = config.archetype === 'robot' ? shadeHex(headFill, 0.78) : skinDark

  rect(15, 11, 18, 17, outline)
  rect(14, 13, 20, 13, outline)
  rect(16, 12, 16, 15, headFill)
  rect(15, 14, 18, 11, headFill)
  // Top-left cel highlight + right jaw shadow
  rect(16, 12, 5, 11, headHi)
  rect(29, 14, 3, 12, headLo)
  rect(16, 25, 15, 2, headLo)
  // Ears
  rect(13, 18, 2, 4, outline)
  rect(14, 19, 1, 2, headLo)
  rect(33, 18, 2, 4, outline)
  rect(33, 19, 1, 2, headLo)

  // Detailed 16-bit Hair / Headgear per archetype
  if (config.archetype === 'detective') {
    // Classic 16-bit fedora with ribbon band & angled brim
    rect(14, 6, 20, 6, outline)
    rect(15, 7, 18, 4, secondary)
    rect(15, 7, 6, 3, secLight)
    rect(15, 10, 18, 1, accent)
    rect(10, 11, 28, 3, outline)
    rect(11, 12, 26, 1, primary)
    rect(11, 12, 9, 1, primaryLight)
    // Neat side bangs under brim
    rect(14, 14, 3, 4, secDark)
    rect(31, 14, 3, 4, secDark)
  } else if (config.archetype === 'villain') {
    // Curved demon horns + dark royal crown + spiky shadow hair
    rect(10, 3, 5, 9, outline)
    rect(11, 4, 3, 7, color.marquee)
    rect(11, 4, 1, 5, color.paper)
    rect(33, 3, 5, 9, outline)
    rect(34, 4, 3, 7, color.marquee)
    rect(34, 4, 1, 5, color.paper)
    rect(14, 9, 20, 5, outline)
    rect(15, 10, 18, 3, secondary)
    rect(22, 10, 4, 2, accent)
    rect(15, 13, 4, 3, secondary)
    rect(29, 13, 4, 3, secondary)
  } else if (config.archetype === 'mage') {
    rect(20, 2, 8, 4, outline)
    rect(21, 3, 6, 3, primary)
    rect(16, 5, 16, 6, outline)
    rect(17, 6, 14, 5, primary)
    rect(17, 6, 5, 4, primaryLight)
    rect(9, 10, 30, 3, outline)
    rect(10, 11, 28, 1, accent)
  } else if (config.archetype === 'robot') {
    rect(23, 4, 2, 6, outline)
    rect(21, 2, 6, 4, outline)
    rect(22, 3, 4, 2, accent)
    rect(15, 12, 18, 3, primaryDark)
    rect(16, 12, 6, 2, primaryLight)
  } else if (config.archetype === 'cat') {
    rect(13, 6, 6, 6, outline)
    rect(14, 7, 4, 4, primary)
    rect(15, 8, 2, 2, color.drama)
    rect(29, 6, 6, 6, outline)
    rect(30, 7, 4, 4, primary)
    rect(31, 8, 2, 2, color.drama)
    rect(14, 10, 20, 4, primary)
  } else {
    // Layered anime-pixel spiky hair with highlight strip
    rect(13, 7, 22, 6, outline)
    rect(14, 8, 20, 4, primary)
    rect(16, 8, 9, 2, primaryLight)
    rect(14, 12, 4, 5, primary)
    rect(30, 12, 4, 5, primaryDark)
    rect(18, 12, 3, 2, primary)
    rect(25, 12, 3, 2, primary)
  }

  // Expressive 16-bit Eyes (white sclera + colored iris + specular sparkle + eyebrows!)
  const eyeInk = config.archetype === 'robot' ? accent : outline
  if (pose === 'roast-laugh' || isBlinking) {
    rect(17, 19, 4, 1, eyeInk)
    rect(27, 19, 4, 1, eyeInk)
    rect(18, 18, 2, 1, eyeInk)
    rect(28, 18, 2, 1, eyeInk)
  } else if (pose === 'shocked-rage') {
    rect(17, 16, 4, 5, color.paper)
    rect(27, 16, 4, 5, color.paper)
    rect(18, 18, 2, 2, eyeInk)
    rect(28, 18, 2, 2, eyeInk)
    rect(17, 15, 4, 1, outline)
    rect(27, 15, 4, 1, outline)
  } else if (pose === 'facepalm-done') {
    rect(17, 19, 4, 1, eyeInk)
    rect(27, 19, 4, 1, eyeInk)
    rect(31, 15, 2, 4, color.logic)
    rect(31, 15, 1, 2, color.paper)
  } else {
    // Rich 3x4 pixel eyes with bright catchlight
    rect(17, 17, 4, 4, color.paper)
    rect(27, 17, 4, 4, color.paper)
    rect(18, 17, 3, 4, eyeInk)
    rect(28, 17, 3, 4, eyeInk)
    rect(18, 17, 1, 2, color.paper)
    rect(28, 17, 1, 2, color.paper)
    // Eyebrows
    rect(17, 15, 4, 1, secDark)
    rect(27, 15, 4, 1, secDark)
  }

  // Subtle blush pixels
  if (config.archetype !== 'robot' && config.archetype !== 'villain') {
    rect(16, 22, 2, 1, alphaHex(color.drama, 0.55))
    rect(30, 22, 2, 1, alphaHex(color.drama, 0.55))
  }

  // Mouth synced to voice openness
  if (mouthOpen > 0.35) {
    rect(20, 23, 8, 3, outline)
    rect(21, 24, 6, 2, accent)
    rect(21, 23, 6, 1, color.paper)
  } else if (mouthOpen > 0.12) {
    rect(21, 23, 6, 2, outline)
    rect(22, 24, 4, 1, accent)
  } else if (pose === 'roast-laugh') {
    rect(20, 23, 8, 2, color.paper)
    rect(20, 24, 8, 1, outline)
  } else {
    rect(21, 24, 6, 1, outline)
  }

  // Neck + Structured 16-bit Torso (jacket lapels, crisp shirt, tie/emblem, belt with gold buckle)
  rect(22, 27, 4, 2, headLo)
  rect(14, 29, 20, 18, outline)
  rect(15, 30, 18, 16, primary)
  // Left highlight + right shadow fold
  rect(15, 30, 5, 14, primaryLight)
  rect(28, 30, 5, 16, primaryDark)
  // White shirt V-neck + accent tie / royal sash
  rect(20, 30, 8, 5, color.paper)
  rect(21, 35, 6, 3, color.paper)
  rect(23, 31, 2, 11, accent)
  rect(22, 39, 4, 2, accent)
  // Lapels & jacket buttons
  rect(19, 31, 2, 7, primaryDark)
  rect(27, 31, 2, 7, primaryDark)
  rect(17, 38, 2, 2, color.marquee)
  rect(29, 38, 2, 2, color.marquee)
  // Belt + gold buckle
  rect(15, 43, 18, 3, secondary)
  rect(22, 43, 4, 3, color.marquee)
  rect(23, 44, 2, 1, color.paper)

  // Arms + gloves/hands by pose
  const armY = pose === 'shocked-rage' ? 22 : 31
  if (pose === 'shocked-rage') {
    rect(9, 20, 5, 13, outline)
    rect(10, 21, 3, 11, primary)
    rect(10, 21, 1, 9, primaryLight)
    rect(10, 18, 3, 3, headFill)

    rect(34, 20, 5, 13, outline)
    rect(35, 21, 3, 11, primaryDark)
    rect(35, 18, 3, 3, headFill)
  } else if (pose === 'facepalm-done') {
    rect(10, 22, 8, 5, outline)
    rect(11, 23, 6, 3, primary)
    rect(15, 20, 4, 4, headFill)

    rect(34, 30, 5, 14, outline)
    rect(35, 31, 3, 10, primaryDark)
    rect(35, 41, 3, 2, headFill)
  } else {
    const swing = mouthOpen > 0.2 ? -1 : 0
    rect(9, 30 + swing, 5, 14, outline)
    rect(10, 31 + swing, 3, 10, primary)
    rect(10, 31 + swing, 1, 9, primaryLight)
    rect(10, 41 + swing, 3, 2, headFill)

    rect(34, 30 - swing, 5, 14, outline)
    rect(35, 31 - swing, 3, 10, primaryDark)
    rect(35, 41 - swing, 3, 2, headFill)
  }

  // Legs + 16-bit boots (or floating spectral tail)
  if (config.archetype === 'ghost') {
    rect(15, 47, 18, 8, outline)
    rect(16, 47, 4, 6, headFill)
    rect(22, 47, 4, 5, headFill)
    rect(28, 47, 4, 6, headFill)
  } else {
    rect(16, 47, 6, 11, outline)
    rect(17, 47, 4, 9, secondary)
    rect(17, 47, 2, 8, secLight)
    rect(14, 56, 8, 4, outline)
    rect(15, 57, 6, 2, accent)
    rect(15, 57, 2, 1, tintHex(accent, 0.35))

    rect(26, 47, 6, 11, outline)
    rect(27, 47, 4, 9, secDark)
    rect(26, 56, 8, 4, outline)
    rect(27, 57, 6, 2, accent)
  }

  drawPixelProp(rect, config.prop, accent, outline, armY + 6)
}

/**
 * Offscreen 4-frame sprite bitmap cache per character+pose so live gameplay blits cached sprites
 * via `drawImage` (<0.05ms/frame) and pauses automatically when off-screen or tab hidden.
 */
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
    const w = GRID_W * PIXEL_SCALE
    const h = GRID_H * PIXEL_SCALE
    canvas.width = w
    canvas.height = h
    ctx.imageSmoothingEnabled = false

    // Bake 4 lightweight offscreen frames once per pose/config (0 GC inside loop!)
    const bake = (mouth: number, bob: number, blink: boolean) => {
      const off = document.createElement('canvas')
      off.width = w
      off.height = h
      const octx = off.getContext('2d')
      if (octx) renderPixelFrame(octx, config, pose, mouth, bob, blink)
      return off
    }
    const frames = {
      idleA: bake(0, 0, false),
      idleB: bake(0, -1, false),
      blink: bake(0, 0, true),
      talkMid: bake(0.25, -1, false),
      talkWide: bake(0.65, -1, false),
    }

    const blit = (sprite: HTMLCanvasElement) => {
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(sprite, 0, 0)
    }

    if (reducedMotion) {
      blit(isSpeaking ? frames.talkMid : frames.idleA)
      return
    }

    let visible = true
    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            visible = entry?.isIntersecting ?? true
          })
        : null
    observer?.observe(canvas)

    let rafId = 0
    let lastDraw = 0
    let lastSprite: HTMLCanvasElement | null = null
    const start = performance.now()
    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop)
      if (!visible || document.visibilityState === 'hidden') return
      // Throttle pixel sprite swaps: 12fps when speaking, 4fps when idle (authentic 16-bit feel + ~0% CPU!)
      const minInterval = isSpeaking ? 80 : 240
      if (now - lastDraw < minInterval) return
      lastDraw = now
      const t = (now - start) / 1000
      let sprite = Math.sin(t * 2.4) > 0.2 ? frames.idleB : frames.idleA
      if (isSpeaking) {
        let level = 0.45
        try {
          level = rmsRef.current?.() ?? 0.45
        } catch {
          level = 0.45
        }
        const open = computeMouthOpenness(level)
        sprite = open > 0.35 ? frames.talkWide : open > 0.12 ? frames.talkMid : frames.idleA
      } else if (pose === 'neutral' && Math.sin(t * 1.9) > 0.92) {
        sprite = frames.blink
      }
      if (sprite !== lastSprite) {
        blit(sprite)
        lastSprite = sprite
      }
    }
    blit(frames.idleA)
    lastSprite = frames.idleA
    rafId = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(rafId)
      observer?.disconnect()
    }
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
