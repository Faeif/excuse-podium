import type { ActorVisual, CastPose, PropSlot, StickmanAccessory } from '@ep/contracts'
import { color } from '@ep/tokens'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { computeMouthOpenness } from '../CastRig.tsx'
import { drawLimb, lerp, solveIK2, type Vec2 } from './ik2d.ts'

type StickmanConfig = Extract<ActorVisual, { kind: 'stickman-2d' }>

interface Stickman2DRendererProps {
  config: StickmanConfig
  castName: string
  pose: CastPose
  isSpeaking: boolean
  getVoiceRmsLevel?: (() => number) | undefined
  className?: string
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  acc: StickmanAccessory,
  head: Vec2,
  r: number,
  accent: string,
  ink: string,
) {
  if (acc === 'none') return
  ctx.save()
  ctx.strokeStyle = ink
  ctx.fillStyle = accent
  ctx.lineWidth = 3
  switch (acc) {
    case 'crown':
      ctx.beginPath()
      ctx.moveTo(head.x - r * 0.7, head.y - r * 0.85)
      ctx.lineTo(head.x - r * 0.5, head.y - r * 1.55)
      ctx.lineTo(head.x, head.y - r * 1.1)
      ctx.lineTo(head.x + r * 0.5, head.y - r * 1.55)
      ctx.lineTo(head.x + r * 0.7, head.y - r * 0.85)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    case 'glasses':
      ctx.strokeRect(head.x - r * 0.62, head.y - r * 0.2, r * 0.5, r * 0.34)
      ctx.strokeRect(head.x + r * 0.12, head.y - r * 0.2, r * 0.5, r * 0.34)
      ctx.beginPath()
      ctx.moveTo(head.x - r * 0.12, head.y - r * 0.03)
      ctx.lineTo(head.x + r * 0.12, head.y - r * 0.03)
      ctx.stroke()
      break
    case 'cap':
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 0.2, r * 1.05, Math.PI, 0)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(head.x - r * 0.9, head.y - r * 0.2)
      ctx.lineTo(head.x + r * 1.5, head.y - r * 0.2)
      ctx.stroke()
      break
    case 'horns':
      for (const side of [-1, 1] as const) {
        ctx.beginPath()
        ctx.moveTo(head.x + side * r * 0.5, head.y - r * 0.8)
        ctx.quadraticCurveTo(
          head.x + side * r * 1.2,
          head.y - r * 1.2,
          head.x + side * r * 0.9,
          head.y - r * 1.7,
        )
        ctx.lineTo(head.x + side * r * 0.25, head.y - r * 0.95)
        ctx.fill()
        ctx.stroke()
      }
      break
    case 'halo':
      ctx.strokeStyle = accent
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.ellipse(head.x, head.y - r * 1.35, r * 0.75, r * 0.22, 0, 0, Math.PI * 2)
      ctx.stroke()
      break
    case 'headset':
      ctx.beginPath()
      ctx.arc(head.x, head.y, r * 1.15, Math.PI * 1.05, -0.05)
      ctx.stroke()
      ctx.fillRect(head.x - r * 1.25, head.y - r * 0.25, r * 0.25, r * 0.55)
      ctx.fillRect(head.x + r, head.y - r * 0.25, r * 0.25, r * 0.55)
      break
    case 'tie':
      ctx.beginPath()
      ctx.moveTo(head.x, head.y + r * 1.1)
      ctx.lineTo(head.x - 8, head.y + r * 2.1)
      ctx.lineTo(head.x, head.y + r * 2.45)
      ctx.lineTo(head.x + 8, head.y + r * 2.1)
      ctx.closePath()
      ctx.fill()
      break
    case 'scarf':
      ctx.fillRect(head.x - r * 0.7, head.y + r * 0.95, r * 1.4, 12)
      ctx.beginPath()
      ctx.moveTo(head.x + r * 0.3, head.y + r * 1.15)
      ctx.lineTo(head.x + r * 1.3, head.y + r * 1.7)
      ctx.lineTo(head.x + r * 0.9, head.y + r * 1.95)
      ctx.closePath()
      ctx.fill()
      break
  }
  ctx.restore()
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: PropSlot,
  hand: Vec2,
  accent: string,
  ink: string,
) {
  if (prop === 'none') return
  ctx.save()
  ctx.translate(hand.x, hand.y)
  ctx.strokeStyle = ink
  ctx.fillStyle = accent
  ctx.lineWidth = 3
  switch (prop) {
    case 'mic':
      ctx.beginPath()
      ctx.moveTo(0, 12)
      ctx.lineTo(0, -14)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, -20, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      break
    case 'sword':
      ctx.beginPath()
      ctx.moveTo(0, 8)
      ctx.lineTo(24, -46)
      ctx.lineWidth = 5
      ctx.strokeStyle = accent
      ctx.stroke()
      ctx.lineWidth = 3
      ctx.strokeStyle = ink
      ctx.beginPath()
      ctx.moveTo(-8, -4)
      ctx.lineTo(10, 4)
      ctx.stroke()
      break
    case 'gavel':
      ctx.beginPath()
      ctx.moveTo(0, 10)
      ctx.lineTo(0, -24)
      ctx.stroke()
      ctx.fillRect(-14, -34, 28, 12)
      ctx.strokeRect(-14, -34, 28, 12)
      break
    case 'flashlight':
      ctx.fillRect(-6, -12, 22, 10)
      ctx.strokeRect(-6, -12, 22, 10)
      ctx.fillStyle = color.spot
      ctx.beginPath()
      ctx.moveTo(16, -12)
      ctx.lineTo(54, -28)
      ctx.lineTo(54, 14)
      ctx.lineTo(16, -2)
      ctx.closePath()
      ctx.fill()
      break
    case 'folder':
    case 'sign':
      ctx.fillRect(-14, -22, 28, 22)
      ctx.strokeRect(-14, -22, 28, 22)
      break
    case 'phone':
      ctx.fillStyle = color.ink
      ctx.fillRect(-8, -18, 16, 26)
      ctx.strokeRect(-8, -18, 16, 26)
      break
    case 'coffee':
      ctx.fillRect(-8, -14, 16, 18)
      ctx.strokeRect(-8, -14, 16, 18)
      break
    default:
      ctx.beginPath()
      ctx.arc(0, -10, 7, 0, Math.PI * 2)
      ctx.fill()
      break
  }
  ctx.restore()
}

export function renderStickmanFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickmanConfig,
  pose: CastPose,
  mouthOpen: number,
  timeSec: number,
) {
  ctx.clearRect(0, 0, width, height)
  const cx = width * 0.5
  const baseY = height * 0.92
  const scale = Math.min(width, height) / 360
  const breath = Math.sin(timeSec * 2.6) * 3 * scale
  const talkBounce = mouthOpen * 8 * scale
  const hip: Vec2 = { x: cx, y: baseY - 115 * scale - talkBounce * 0.4 }
  const shoulder: Vec2 = { x: cx, y: hip.y - 82 * scale + breath }
  const headR = 32 * scale
  const head: Vec2 = { x: shoulder.x, y: shoulder.y - headR - 10 * scale }

  const ink = config.style === 'neon' ? config.accent : config.ink
  ctx.save()
  ctx.strokeStyle = ink
  if (config.style === 'neon') {
    ctx.shadowColor = config.accent
    ctx.shadowBlur = 12
  }
  const jitter = config.style === 'sketch' ? Math.sin(timeSec * 14) * 1.5 : 0
  const lw = config.lineWidth * scale

  // Legs with 2-bone IK
  const leftFoot: Vec2 = { x: cx - 34 * scale, y: baseY }
  const rightFoot: Vec2 = { x: cx + 34 * scale, y: baseY }
  const lKnee = solveIK2(hip, leftFoot, 62 * scale, 62 * scale, -1)
  const rKnee = solveIK2(hip, rightFoot, 62 * scale, 62 * scale, 1)
  drawLimb(ctx, hip, lKnee, lw, jitter)
  drawLimb(ctx, lKnee, leftFoot, lw, jitter)
  drawLimb(ctx, hip, rKnee, lw, jitter)
  drawLimb(ctx, rKnee, rightFoot, lw, jitter)

  // Torso
  drawLimb(ctx, hip, shoulder, lw * 1.1, jitter)

  // Arms driven by pose + voice energy
  const wave = Math.sin(timeSec * 8) * (8 + mouthOpen * 16) * scale
  let lHand: Vec2 = { x: shoulder.x - 56 * scale, y: shoulder.y + 52 * scale - wave * 0.5 }
  let rHand: Vec2 = { x: shoulder.x + 58 * scale, y: shoulder.y + 44 * scale + wave * 0.5 }
  if (pose === 'shocked-rage') {
    lHand = { x: shoulder.x - 74 * scale, y: shoulder.y - 44 * scale + wave }
    rHand = { x: shoulder.x + 74 * scale, y: shoulder.y - 48 * scale - wave }
  } else if (pose === 'roast-laugh') {
    lHand = { x: shoulder.x - 42 * scale, y: hip.y - 4 * scale }
    rHand = { x: shoulder.x + 72 * scale, y: shoulder.y - 10 * scale + wave }
  } else if (pose === 'facepalm-done') {
    lHand = { x: head.x - 8 * scale, y: head.y + 2 * scale }
    rHand = { x: shoulder.x + 48 * scale, y: shoulder.y + 60 * scale }
  }
  const lElbow = solveIK2(shoulder, lHand, 48 * scale, 48 * scale, 1)
  const rElbow = solveIK2(shoulder, rHand, 48 * scale, 48 * scale, -1)
  drawLimb(ctx, shoulder, lElbow, lw * 0.9, jitter)
  drawLimb(ctx, lElbow, lHand, lw * 0.9, jitter)
  drawLimb(ctx, shoulder, rElbow, lw * 0.9, jitter)
  drawLimb(ctx, rElbow, rHand, lw * 0.9, jitter)

  // Head
  ctx.fillStyle = config.style === 'neon' ? color.ink : color.paper
  ctx.lineWidth = lw
  ctx.beginPath()
  if (config.headShape === 'square') {
    ctx.roundRect(head.x - headR, head.y - headR, headR * 2, headR * 2, 10 * scale)
  } else if (config.headShape === 'oval') {
    ctx.ellipse(head.x, head.y, headR * 0.88, headR * 1.12, 0, 0, Math.PI * 2)
  } else {
    ctx.arc(head.x, head.y, headR * (config.headShape === 'anime-chibi' ? 1.15 : 1), 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.stroke()

  // Eyes & eyebrows per pose
  ctx.fillStyle = ink
  const eyeY = head.y - 5 * scale
  const eyeDx = 11 * scale
  if (pose === 'shocked-rage') {
    for (const dir of [-1, 1] as const) {
      ctx.beginPath()
      ctx.arc(head.x + dir * eyeDx, eyeY, 5 * scale, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(head.x + dir * (eyeDx + 8 * scale), eyeY - 12 * scale)
      ctx.lineTo(head.x + dir * (eyeDx - 4 * scale), eyeY - 6 * scale)
      ctx.stroke()
    }
  } else if (pose === 'roast-laugh') {
    for (const dir of [-1, 1] as const) {
      ctx.beginPath()
      ctx.arc(head.x + dir * eyeDx, eyeY + 2 * scale, 6 * scale, Math.PI, 0)
      ctx.stroke()
    }
  } else {
    for (const dir of [-1, 1] as const) {
      ctx.beginPath()
      ctx.arc(head.x + dir * eyeDx, eyeY, 3.6 * scale, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Real-time RMS mouth
  const mouthY = head.y + 12 * scale
  const mOpen = lerp(2 * scale, 13 * scale, mouthOpen)
  ctx.fillStyle = config.accent
  ctx.beginPath()
  if (mouthOpen > 0.12) {
    ctx.ellipse(head.x, mouthY, 10 * scale, mOpen, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  } else {
    ctx.moveTo(head.x - 9 * scale, mouthY)
    ctx.quadraticCurveTo(
      head.x,
      mouthY + (pose === 'roast-laugh' ? 7 : pose === 'shocked-rage' ? -5 : 2) * scale,
      head.x + 9 * scale,
      mouthY,
    )
    ctx.stroke()
  }

  drawAccessory(ctx, config.accessory, head, headR, config.accent, ink)
  drawProp(ctx, config.prop, rHand, config.accent, ink)
  ctx.restore()
}

export function Stickman2DRenderer({
  config,
  castName,
  pose,
  isSpeaking,
  getVoiceRmsLevel,
  className = '',
}: Stickman2DRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = useReducedMotion()
  const rmsRef = useRef(getVoiceRmsLevel)
  rmsRef.current = getVoiceRmsLevel

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const width = 360
    const height = 420
    canvas.width = width
    canvas.height = height

    if (reducedMotion) {
      renderStickmanFrame(ctx, width, height, config, pose, isSpeaking ? 0.5 : 0, 0)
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
      const openness = isSpeaking ? Math.max(0.18, computeMouthOpenness(level)) : 0
      renderStickmanFrame(ctx, width, height, config, pose, openness, (now - start) / 1000)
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
      className={`h-full w-full object-contain ${className}`}
    />
  )
}
