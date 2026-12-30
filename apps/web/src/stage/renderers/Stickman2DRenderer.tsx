import type {
  ActorVisual,
  CastPose,
  PropSlot,
  StickmanAccessory,
  StickmanEyeStyle,
  StickmanHair,
  StickmanOutfit,
} from '@ep/contracts'
import { color } from '@ep/tokens'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { computeMouthOpenness } from '../CastRig.tsx'
import { subscribeStageFrame } from '../stageClock.ts'
import { alphaHex, shadeHex, tintHex } from './colorMath.ts'
import { lerp, type Vec2 } from './ik2d.ts'

type StickmanConfig = Extract<ActorVisual, { kind: 'stickman-2d' }>

interface Stickman2DRendererProps {
  config: StickmanConfig
  castName: string
  pose: CastPose
  isSpeaking: boolean
  getVoiceRmsLevel?: (() => number) | undefined
  className?: string
}

/** Smooth organic curved cartoon limb (quadratic bezier) — avoids robotic square-bracket elbows. */
function drawCurvedLimb(
  ctx: CanvasRenderingContext2D,
  from: Vec2,
  ctrl: Vec2,
  to: Vec2,
  width: number,
  jitter = 0,
) {
  ctx.save()
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.quadraticCurveTo(ctrl.x + jitter, ctrl.y - jitter, to.x, to.y)
  ctx.stroke()
  ctx.restore()
}

/** Cute cartoon mitten hand with thumb bump wrapping naturally around held props. */
function drawCartoonHand(
  ctx: CanvasRenderingContext2D,
  hand: Vec2,
  scale: number,
  ink: string,
  dir: -1 | 1,
) {
  ctx.save()
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.ellipse(hand.x, hand.y, 7.5 * scale, 6.2 * scale, dir * 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(hand.x - dir * 5 * scale, hand.y - 4 * scale, 3.6 * scale, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function resolveOutfit(config: StickmanConfig): StickmanOutfit {
  if (config.outfit) return config.outfit
  if (config.accessory === 'tie') return 'suit-tie'
  if (config.accessory === 'scarf') return 'hoodie'
  if (config.accessory === 'cap') return 'streetwear'
  if (config.accessory === 'crown') return 'polo-belt'
  return 'hoodie'
}

/** Draws a crisp cel-shaded clothed torso with collars, pockets, folds, badges & belts (Refs 1–6). */
function drawClothedTorso(
  ctx: CanvasRenderingContext2D,
  outfit: StickmanOutfit,
  hip: Vec2,
  shoulder: Vec2,
  scale: number,
  lw: number,
  ink: string,
  primary: string,
  pants: string,
  accent: string,
) {
  if (outfit === 'none') {
    drawCurvedLimb(
      ctx,
      hip,
      { x: (hip.x + shoulder.x) * 0.5, y: (hip.y + shoulder.y) * 0.5 },
      shoulder,
      lw * 1.15,
    )
    return
  }

  const topY = shoulder.y - 2 * scale
  const botY = hip.y + 10 * scale
  const h = botY - topY
  const cx = (hip.x + shoulder.x) * 0.5
  const topW = (outfit === 'police' ? 30 : outfit === 'suit-tie' ? 32 : 27) * scale
  const botW =
    (outfit === 'police' ? 40 : outfit === 'vest-sarong' ? 30 : outfit === 'hoodie' ? 34 : 31) *
    scale

  ctx.save()
  ctx.lineWidth = lw
  ctx.strokeStyle = ink
  ctx.lineJoin = 'round'

  const traceTorso = () => {
    ctx.beginPath()
    if (outfit === 'police') {
      // Iconic plump donut-cop belly silhouette (Ref 2!)
      ctx.moveTo(cx - topW, topY + 6 * scale)
      ctx.quadraticCurveTo(cx - botW * 1.16, topY + h * 0.65, cx - botW * 0.72, botY)
      ctx.quadraticCurveTo(cx, botY + 12 * scale, cx + botW * 0.72, botY)
      ctx.quadraticCurveTo(cx + botW * 1.16, topY + h * 0.65, cx + topW, topY + 6 * scale)
      ctx.quadraticCurveTo(cx, topY - 4 * scale, cx - topW, topY + 6 * scale)
    } else if (outfit === 'vest-sarong') {
      ctx.roundRect(cx - botW, topY, botW * 2, h * 1.22, 13 * scale)
    } else {
      ctx.moveTo(cx - topW, topY + 4 * scale)
      ctx.quadraticCurveTo(cx - botW * 1.06, topY + h * 0.58, cx - botW, botY)
      ctx.quadraticCurveTo(cx, botY + 7 * scale, cx + botW, botY)
      ctx.quadraticCurveTo(cx + botW * 1.06, topY + h * 0.58, cx + topW, topY + 4 * scale)
      ctx.quadraticCurveTo(cx, topY - 4 * scale, cx - topW, topY + 4 * scale)
    }
    ctx.closePath()
  }

  // Short sleeves cap for t-shirt / polo / hoodie shoulders
  if (outfit === 'tshirt-shorts' || outfit === 'polo-belt' || outfit === 'hoodie') {
    ctx.fillStyle = primary
    for (const dir of [-1, 1] as const) {
      ctx.beginPath()
      ctx.ellipse(
        cx + dir * (topW + 6 * scale),
        topY + 16 * scale,
        13 * scale,
        9 * scale,
        dir * 0.55,
        0,
        Math.PI * 2,
      )
      ctx.fill()
      ctx.stroke()
    }
  }

  // Backpack sprayer tank peeking behind hoodie shoulders (Ref 1!)
  if (outfit === 'hoodie') {
    ctx.fillStyle = color['cream-dim']
    ctx.beginPath()
    ctx.roundRect(cx + topW * 0.55, topY - 8 * scale, 18 * scale, 48 * scale, 7 * scale)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = color['ink-soft']
    ctx.fillRect(cx + topW * 0.55, topY + 4 * scale, 18 * scale, 6 * scale)
    ctx.fillRect(cx + topW * 0.55, topY + 26 * scale, 18 * scale, 6 * scale)
  }

  traceTorso()
  ctx.fillStyle = outfit === 'lab-coat' ? color.paper : primary
  ctx.fill()

  ctx.save()
  traceTorso()
  ctx.clip()

  if (outfit === 'robber-stripes') {
    ctx.fillStyle = color.paper
    ctx.fillRect(cx - botW - 6, topY - 6, (botW + 6) * 2, h + 20)
    ctx.fillStyle = ink
    const stripeH = 11 * scale
    for (let y = topY + 4 * scale; y < botY + 14 * scale; y += stripeH * 2) {
      ctx.fillRect(cx - botW - 8, y, (botW + 8) * 2, stripeH)
    }
  } else if (outfit === 'vest-sarong') {
    ctx.fillStyle = primary
    ctx.fillRect(cx - botW - 6, topY, (botW + 6) * 2, h * 0.45)
    ctx.fillStyle = color.paper
    ctx.fillRect(cx - 7 * scale, topY, 14 * scale, h * 0.45)
    ctx.fillStyle = pants
    ctx.fillRect(cx - botW - 6, topY + h * 0.45, (botW + 6) * 2, h * 0.9)
    ctx.fillStyle = tintHex(pants, 0.28)
    for (let gx = -1; gx <= 1; gx++) {
      ctx.fillRect(cx + gx * 16 * scale - 3 * scale, topY + h * 0.45, 6 * scale, h * 0.9)
    }
    ctx.fillRect(cx - botW, topY + h * 0.68, botW * 2, 6 * scale)
    ctx.fillRect(cx - botW, topY + h * 0.94, botW * 2, 6 * scale)
  } else if (outfit === 'tshirt-shorts') {
    ctx.fillStyle = pants
    ctx.fillRect(cx - botW - 6, botY - h * 0.34, (botW + 6) * 2, h * 0.5)
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 0.55
    ctx.beginPath()
    ctx.moveTo(cx, botY - h * 0.34)
    ctx.lineTo(cx, botY + 10 * scale)
    ctx.stroke()
  }

  // Right-side 2-tone cel shadow + left specular rim
  ctx.fillStyle = alphaHex(color.ink, 0.17)
  ctx.fillRect(cx + botW * 0.34, topY - 8, botW, h * 1.45)
  ctx.fillStyle = alphaHex(color.paper, 0.2)
  ctx.fillRect(cx - botW * 0.84, topY + 8 * scale, 8 * scale, h * 0.72)

  // Detailed outfit trim
  if (outfit === 'hoodie') {
    // Hood collar + backpack straps + white drawstrings + kangaroo pocket
    ctx.strokeStyle = color['ink-soft']
    ctx.lineWidth = 6 * scale
    ctx.beginPath()
    ctx.moveTo(cx - 17 * scale, topY + 2 * scale)
    ctx.lineTo(cx - 21 * scale, topY + 34 * scale)
    ctx.moveTo(cx + 17 * scale, topY + 2 * scale)
    ctx.lineTo(cx + 21 * scale, topY + 34 * scale)
    ctx.stroke()
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 0.72
    ctx.beginPath()
    ctx.arc(cx, topY + 3 * scale, 16 * scale, 0.15, Math.PI - 0.15)
    ctx.stroke()
    ctx.strokeStyle = color.paper
    ctx.lineWidth = 3 * scale
    for (const dir of [-1, 1] as const) {
      ctx.beginPath()
      ctx.moveTo(cx + dir * 6 * scale, topY + 14 * scale)
      ctx.lineTo(cx + dir * 8 * scale, topY + 36 * scale)
      ctx.stroke()
    }
    ctx.fillStyle = shadeHex(primary, 0.84)
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 0.65
    ctx.beginPath()
    ctx.roundRect(cx - 19 * scale, botY - 25 * scale, 38 * scale, 18 * scale, 7 * scale)
    ctx.fill()
    ctx.stroke()
  } else if (outfit === 'police') {
    // Shirt collar flaps + dark tie + gold shield badge + utility belt with pouches (Ref 2!)
    ctx.fillStyle = shadeHex(primary, 0.78)
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 0.55
    ctx.beginPath()
    ctx.moveTo(cx - 15 * scale, topY + 2 * scale)
    ctx.lineTo(cx - 5 * scale, topY + 15 * scale)
    ctx.lineTo(cx, topY + 6 * scale)
    ctx.lineTo(cx + 5 * scale, topY + 15 * scale)
    ctx.lineTo(cx + 15 * scale, topY + 2 * scale)
    ctx.stroke()
    ctx.fillStyle = color['ink-soft']
    ctx.beginPath()
    ctx.moveTo(cx, topY + 8 * scale)
    ctx.lineTo(cx - 6 * scale, topY + 40 * scale)
    ctx.lineTo(cx, topY + 50 * scale)
    ctx.lineTo(cx + 6 * scale, topY + 40 * scale)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // Gold shield badge
    ctx.fillStyle = color.marquee
    ctx.beginPath()
    ctx.moveTo(cx + 16 * scale, topY + 18 * scale)
    ctx.lineTo(cx + 24 * scale, topY + 22 * scale)
    ctx.lineTo(cx + 22 * scale, topY + 32 * scale)
    ctx.lineTo(cx + 16 * scale, topY + 36 * scale)
    ctx.lineTo(cx + 10 * scale, topY + 32 * scale)
    ctx.lineTo(cx + 8 * scale, topY + 22 * scale)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // Utility belt + silver buckle + side pouches
    ctx.fillStyle = color.ink
    ctx.fillRect(cx - botW - 6, botY - 20 * scale, (botW + 6) * 2, 12 * scale)
    ctx.fillStyle = color.marquee
    ctx.fillRect(cx - 7 * scale, botY - 18 * scale, 14 * scale, 8 * scale)
    ctx.fillStyle = color['ink-soft']
    ctx.fillRect(cx - 26 * scale, botY - 22 * scale, 11 * scale, 15 * scale)
    ctx.fillRect(cx + 15 * scale, botY - 22 * scale, 11 * scale, 15 * scale)
  } else if (outfit === 'polo-belt') {
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 0.65
    ctx.beginPath()
    ctx.moveTo(cx - 12 * scale, topY + 2 * scale)
    ctx.lineTo(cx, topY + 20 * scale)
    ctx.lineTo(cx + 12 * scale, topY + 2 * scale)
    ctx.stroke()
    ctx.fillStyle = color.ink
    ctx.beginPath()
    ctx.arc(cx, topY + 24 * scale, 2.5 * scale, 0, Math.PI * 2)
    ctx.arc(cx, topY + 33 * scale, 2.5 * scale, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(cx - botW - 6, botY - 15 * scale, (botW + 6) * 2, 10 * scale)
    ctx.fillStyle = color.marquee
    ctx.fillRect(cx - 6 * scale, botY - 14 * scale, 12 * scale, 8 * scale)
  } else if (outfit === 'suit-tie' || outfit === 'lab-coat') {
    ctx.fillStyle = outfit === 'lab-coat' ? primary : color.paper
    ctx.beginPath()
    ctx.moveTo(cx - 14 * scale, topY)
    ctx.lineTo(cx, topY + 38 * scale)
    ctx.lineTo(cx + 14 * scale, topY)
    ctx.closePath()
    ctx.fill()
    if (outfit === 'suit-tie') {
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.moveTo(cx, topY + 6 * scale)
      ctx.lineTo(cx - 5.5 * scale, topY + 34 * scale)
      ctx.lineTo(cx, topY + 44 * scale)
      ctx.lineTo(cx + 5.5 * scale, topY + 34 * scale)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = color.paper
      ctx.fillRect(cx + 12 * scale, topY + 22 * scale, 10 * scale, 4 * scale)
    }
  } else if (outfit === 'streetwear') {
    ctx.fillStyle = accent
    ctx.fillRect(cx - botW, topY + h * 0.32, botW * 2, 14 * scale)
    ctx.fillStyle = color.paper
    ctx.fillRect(cx - 12 * scale, topY + h * 0.36, 24 * scale, 5 * scale)
  }
  ctx.restore()

  traceTorso()
  ctx.stroke()
  ctx.restore()
}

function drawHairLayer(
  ctx: CanvasRenderingContext2D,
  hair: StickmanHair,
  head: Vec2,
  r: number,
  lw: number,
  ink: string,
  accent: string,
) {
  if (hair === 'none') return
  ctx.save()
  ctx.strokeStyle = ink
  ctx.lineWidth = lw * 0.88
  ctx.lineJoin = 'round'

  switch (hair) {
    case 'beanie': {
      ctx.fillStyle = color['ink-soft']
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 0.28, r * 1.04, Math.PI * 1.02, -0.02)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = shadeHex(color['ink-soft'], 0.78)
      ctx.beginPath()
      ctx.roundRect(head.x - r * 1.08, head.y - r * 0.48, r * 2.16, r * 0.32, 8)
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'cop-cap': {
      ctx.fillStyle = color.logic
      ctx.beginPath()
      ctx.moveTo(head.x - r * 1.06, head.y - r * 0.46)
      ctx.lineTo(head.x - r * 1.24, head.y - r * 1.18)
      ctx.quadraticCurveTo(head.x, head.y - r * 1.54, head.x + r * 1.24, head.y - r * 1.18)
      ctx.lineTo(head.x + r * 1.06, head.y - r * 0.46)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color.ink
      ctx.beginPath()
      ctx.ellipse(head.x, head.y - r * 0.44, r * 1.22, r * 0.2, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color.marquee
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 0.96, r * 0.23, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'bandit-mask': {
      ctx.fillStyle = color.ink
      ctx.beginPath()
      ctx.moveTo(head.x + r * 0.95, head.y - r * 0.18)
      ctx.lineTo(head.x + r * 1.48, head.y - r * 0.36)
      ctx.lineTo(head.x + r * 1.34, head.y - r * 0.02)
      ctx.closePath()
      ctx.fill()
      ctx.beginPath()
      ctx.roundRect(head.x - r * 1.02, head.y - r * 0.44, r * 2.04, r * 0.52, r * 0.22)
      ctx.fill()
      ctx.fillStyle = color['ink-soft']
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 0.38, r * 1.03, Math.PI, 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'voxel-helmet': {
      const hW = r * 2.38
      ctx.fillStyle = color.logic
      ctx.beginPath()
      ctx.rect(head.x - hW * 0.5, head.y - r * 1.26, hW, r * 0.72)
      ctx.rect(head.x - hW * 0.5, head.y - r * 0.54, r * 0.46, r * 0.62)
      ctx.rect(head.x + hW * 0.5 - r * 0.46, head.y - r * 0.54, r * 0.46, r * 0.62)
      ctx.rect(head.x - r * 0.22, head.y - r * 0.54, r * 0.44, r * 0.42)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = tintHex(color.logic, 0.45)
      ctx.fillRect(head.x - hW * 0.42, head.y - r * 1.16, hW * 0.45, r * 0.22)
      break
    }
    case 'curly': {
      ctx.fillStyle = color['muted-on-cream']
      const puffs: [number, number, number][] = [
        [-0.82, -0.58, 0.44],
        [-0.34, -0.9, 0.48],
        [0.24, -0.94, 0.48],
        [0.78, -0.64, 0.44],
        [0.0, -0.68, 0.38],
      ]
      ctx.beginPath()
      for (const [px, py, pr] of puffs) {
        ctx.moveTo(head.x + px * r + pr * r, head.y + py * r)
        ctx.arc(head.x + px * r, head.y + py * r, pr * r, 0, Math.PI * 2)
      }
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'spiky': {
      ctx.fillStyle = color.ink
      ctx.beginPath()
      ctx.moveTo(head.x - r * 0.98, head.y - r * 0.3)
      ctx.lineTo(head.x - r * 0.72, head.y - r * 1.28)
      ctx.lineTo(head.x - r * 0.25, head.y - r * 0.85)
      ctx.lineTo(head.x + r * 0.05, head.y - r * 1.44)
      ctx.lineTo(head.x + r * 0.42, head.y - r * 0.85)
      ctx.lineTo(head.x + r * 0.88, head.y - r * 1.24)
      ctx.lineTo(head.x + r * 0.98, head.y - r * 0.28)
      ctx.quadraticCurveTo(head.x, head.y - r * 0.62, head.x - r * 0.98, head.y - r * 0.3)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'bob-flower': {
      ctx.fillStyle = color.ink
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 0.14, r * 1.15, Math.PI * 0.85, Math.PI * 2.15)
      ctx.quadraticCurveTo(head.x, head.y - r * 0.58, head.x - r * 0.98, head.y + r * 0.15)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      const fx = head.x + r * 0.62
      const fy = head.y - r * 0.72
      ctx.fillStyle = color.paper
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2
        ctx.beginPath()
        ctx.arc(fx + Math.cos(a) * r * 0.16, fy + Math.sin(a) * r * 0.16, r * 0.12, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = color.marquee
      ctx.beginPath()
      ctx.arc(fx, fy, r * 0.11, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'side-part': {
      ctx.fillStyle = color['muted-on-cream']
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 0.2, r * 1.05, Math.PI * 1.04, -0.04)
      ctx.quadraticCurveTo(
        head.x + r * 0.2,
        head.y - r * 0.65,
        head.x - r * 1.02,
        head.y - r * 0.22,
      )
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = accent
      ctx.lineWidth = 3.5
      ctx.beginPath()
      ctx.moveTo(head.x - r * 0.65, head.y - r * 0.62)
      ctx.lineTo(head.x + r * 0.45, head.y - r * 0.72)
      ctx.stroke()
      break
    }
    case 'ponytail': {
      ctx.fillStyle = color.ink
      ctx.beginPath()
      ctx.ellipse(head.x + r * 1.15, head.y - r * 0.3, r * 0.36, r * 0.68, 0.35, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 0.24, r * 1.03, Math.PI, 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    }
  }
  ctx.restore()
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  acc: StickmanAccessory,
  head: Vec2,
  r: number,
  accent: string,
  ink: string,
  lw: number,
) {
  if (acc === 'none') return
  ctx.save()
  ctx.strokeStyle = ink
  ctx.fillStyle = accent
  ctx.lineWidth = lw * 0.76
  ctx.lineJoin = 'round'
  switch (acc) {
    case 'crown':
      ctx.fillStyle = color.marquee
      ctx.beginPath()
      ctx.moveTo(head.x - r * 0.72, head.y - r * 0.85)
      ctx.lineTo(head.x - r * 0.56, head.y - r * 1.52)
      ctx.lineTo(head.x - r * 0.14, head.y - r * 1.12)
      ctx.lineTo(head.x, head.y - r * 1.62)
      ctx.lineTo(head.x + r * 0.14, head.y - r * 1.12)
      ctx.lineTo(head.x + r * 0.56, head.y - r * 1.52)
      ctx.lineTo(head.x + r * 0.72, head.y - r * 0.85)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 1.04, r * 0.12, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'glasses':
      ctx.fillStyle = alphaHex(color.paper, 0.32)
      for (const side of [-1, 1] as const) {
        const gx = head.x + side * r * 0.35
        ctx.beginPath()
        ctx.roundRect(gx - r * 0.28, head.y - r * 0.28, r * 0.56, r * 0.42, r * 0.15)
        ctx.fill()
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.moveTo(head.x - r * 0.07, head.y - r * 0.08)
      ctx.lineTo(head.x + r * 0.07, head.y - r * 0.08)
      ctx.stroke()
      break
    case 'cap':
      ctx.beginPath()
      ctx.arc(head.x, head.y - r * 0.28, r * 1.06, Math.PI, 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.roundRect(head.x - r * 0.9, head.y - r * 0.34, r * 2.35, r * 0.18, r * 0.09)
      ctx.fill()
      ctx.stroke()
      break
    case 'horns':
      for (const side of [-1, 1] as const) {
        ctx.beginPath()
        ctx.moveTo(head.x + side * r * 0.52, head.y - r * 0.82)
        ctx.quadraticCurveTo(
          head.x + side * r * 1.25,
          head.y - r * 1.22,
          head.x + side * r * 0.92,
          head.y - r * 1.72,
        )
        ctx.lineTo(head.x + side * r * 0.24, head.y - r * 0.96)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
      break
    case 'halo':
      ctx.strokeStyle = color.marquee
      ctx.lineWidth = lw * 1.05
      ctx.beginPath()
      ctx.ellipse(head.x, head.y - r * 1.38, r * 0.78, r * 0.2, 0, 0, Math.PI * 2)
      ctx.stroke()
      break
    case 'headset':
      ctx.beginPath()
      ctx.arc(head.x, head.y, r * 1.15, Math.PI * 1.05, -0.05)
      ctx.stroke()
      ctx.beginPath()
      ctx.roundRect(head.x - r * 1.28, head.y - r * 0.28, r * 0.28, r * 0.58, 6)
      ctx.roundRect(head.x + r, head.y - r * 0.28, r * 0.28, r * 0.58, 6)
      ctx.fill()
      ctx.stroke()
      break
    case 'scarf':
      ctx.beginPath()
      ctx.roundRect(head.x - r * 0.72, head.y + r * 0.92, r * 1.44, r * 0.34, 8)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(head.x + r * 0.3, head.y + r * 1.15)
      ctx.lineTo(head.x + r * 1.22, head.y + r * 1.72)
      ctx.lineTo(head.x + r * 0.85, head.y + r * 1.98)
      ctx.lineTo(head.x + r * 0.1, head.y + r * 1.25)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    case 'tie':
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
  scale: number,
  timeSec: number,
) {
  if (prop === 'none') return
  ctx.save()
  ctx.translate(hand.x, hand.y)
  ctx.strokeStyle = ink
  ctx.fillStyle = accent
  ctx.lineWidth = 3.2 * scale
  ctx.lineJoin = 'round'

  switch (prop) {
    case 'donut': {
      // Viral Ref 2: Bitten glazed pink donut with colorful sprinkles!
      ctx.fillStyle = color['cream-warm']
      ctx.beginPath()
      ctx.arc(0, 0, 18 * scale, 0.38, Math.PI * 1.85)
      ctx.quadraticCurveTo(6 * scale, -2 * scale, 16 * scale, 6 * scale)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color.drama
      ctx.beginPath()
      ctx.arc(0, 0, 14 * scale, 0.45, Math.PI * 1.8)
      ctx.fill()
      // Sprinkles
      const spr: [number, number, string][] = [
        [-8, -5, color.marquee],
        [-3, -10, color.paper],
        [5, -9, color.logic],
        [-9, 5, color.paper],
        [1, 9, color.marquee],
      ]
      for (const [sx, sy, sc] of spr) {
        ctx.fillStyle = sc
        ctx.fillRect(sx * scale, sy * scale, 4.5 * scale, 2.2 * scale)
      }
      ctx.fillStyle = color.ink
      ctx.beginPath()
      ctx.arc(0, 0, 5.2 * scale, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'watering-can': {
      ctx.fillStyle = color.logic
      ctx.beginPath()
      ctx.roundRect(-14 * scale, -10 * scale, 24 * scale, 20 * scale, 6 * scale)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(10 * scale, -2 * scale)
      ctx.lineTo(28 * scale, -11 * scale)
      ctx.lineTo(30 * scale, -4 * scale)
      ctx.lineTo(10 * scale, 5 * scale)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = tintHex(color.logic, 0.65)
      for (let i = 0; i < 4; i++) {
        const dropT = ((timeSec * 2.5 + i * 0.25) % 1) * 30 * scale
        ctx.beginPath()
        ctx.arc(30 * scale + i * 3 * scale, -4 * scale + dropT, 2.8 * scale, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'sprayer': {
      ctx.fillStyle = color['cream-dim']
      ctx.beginPath()
      ctx.roundRect(-6 * scale, -7 * scale, 32 * scale, 11 * scale, 3 * scale)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = alphaHex(color.paper, 0.5)
      ctx.beginPath()
      ctx.moveTo(26 * scale, -2 * scale)
      ctx.lineTo(64 * scale, -18 * scale)
      ctx.lineTo(64 * scale, 14 * scale)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'pickaxe': {
      ctx.fillStyle = color['muted-on-cream']
      ctx.fillRect(-3.5 * scale, -28 * scale, 7 * scale, 36 * scale)
      ctx.strokeRect(-3.5 * scale, -28 * scale, 7 * scale, 36 * scale)
      ctx.fillStyle = color.logic
      ctx.beginPath()
      ctx.moveTo(-24 * scale, -20 * scale)
      ctx.quadraticCurveTo(0, -38 * scale, 24 * scale, -20 * scale)
      ctx.lineTo(20 * scale, -14 * scale)
      ctx.quadraticCurveTo(0, -28 * scale, -20 * scale, -14 * scale)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = tintHex(color.logic, 0.55)
      ctx.fillRect(-10 * scale, -27 * scale, 20 * scale, 4 * scale)
      break
    }
    case 'briefcase': {
      ctx.fillStyle = color['muted-on-cream']
      ctx.beginPath()
      ctx.roundRect(-20 * scale, 0, 40 * scale, 26 * scale, 5 * scale)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color.marquee
      ctx.fillRect(-5 * scale, 10 * scale, 10 * scale, 6 * scale)
      break
    }
    case 'mic': {
      ctx.strokeStyle = ink
      ctx.beginPath()
      ctx.moveTo(0, 14 * scale)
      ctx.lineTo(0, -14 * scale)
      ctx.stroke()
      ctx.fillStyle = color['ink-soft']
      ctx.beginPath()
      ctx.arc(0, -22 * scale, 9.5 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = accent
      ctx.fillRect(-5 * scale, -24 * scale, 10 * scale, 3 * scale)
      break
    }
    case 'sword': {
      ctx.fillStyle = tintHex(color.logic, 0.55)
      ctx.beginPath()
      ctx.moveTo(0, -4 * scale)
      ctx.lineTo(28 * scale, -54 * scale)
      ctx.lineTo(33 * scale, -46 * scale)
      ctx.lineTo(7 * scale, 2 * scale)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color.marquee
      ctx.beginPath()
      ctx.roundRect(-9 * scale, -6 * scale, 20 * scale, 6 * scale, 3 * scale)
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'gavel': {
      ctx.fillStyle = color['muted-on-cream']
      ctx.fillRect(-3 * scale, -24 * scale, 6 * scale, 34 * scale)
      ctx.strokeRect(-3 * scale, -24 * scale, 6 * scale, 34 * scale)
      ctx.fillStyle = color.chaos
      ctx.beginPath()
      ctx.roundRect(-16 * scale, -36 * scale, 32 * scale, 14 * scale, 4 * scale)
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'flashlight': {
      ctx.fillStyle = color['ink-soft']
      ctx.beginPath()
      ctx.roundRect(-6 * scale, -12 * scale, 24 * scale, 12 * scale, 3 * scale)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color.spot
      ctx.beginPath()
      ctx.moveTo(18 * scale, -12 * scale)
      ctx.lineTo(64 * scale, -30 * scale)
      ctx.lineTo(64 * scale, 16 * scale)
      ctx.lineTo(18 * scale, 0)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'coffee': {
      ctx.fillStyle = color.paper
      ctx.beginPath()
      ctx.moveTo(-10 * scale, -14 * scale)
      ctx.lineTo(10 * scale, -14 * scale)
      ctx.lineTo(8 * scale, 9 * scale)
      ctx.lineTo(-8 * scale, 9 * scale)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color.chaos
      ctx.fillRect(-9 * scale, -6 * scale, 18 * scale, 7 * scale)
      ctx.fillStyle = color['ink-soft']
      ctx.fillRect(-12 * scale, -18 * scale, 24 * scale, 5 * scale)
      break
    }
    case 'phone': {
      ctx.fillStyle = color.ink
      ctx.beginPath()
      ctx.roundRect(-9 * scale, -20 * scale, 18 * scale, 28 * scale, 4 * scale)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = tintHex(color.logic, 0.35)
      ctx.fillRect(-6 * scale, -16 * scale, 12 * scale, 20 * scale)
      break
    }
    case 'folder':
    case 'sign': {
      ctx.fillStyle = color.marquee
      ctx.beginPath()
      ctx.roundRect(-16 * scale, -24 * scale, 32 * scale, 24 * scale, 3 * scale)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color.ink
      ctx.fillRect(-10 * scale, -16 * scale, 20 * scale, 3 * scale)
      ctx.fillRect(-10 * scale, -9 * scale, 14 * scale, 3 * scale)
      break
    }
    default: {
      ctx.beginPath()
      ctx.arc(0, -10 * scale, 8 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      break
    }
  }
  ctx.restore()
}

/** Tapered comic brush stroke (story-minute faces.js style): thick in the middle, tapered to both ends. */
function drawBrushArc(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  mx: number,
  my: number,
  bx: number,
  by: number,
  w: number,
) {
  const nx = -(by - ay)
  const ny = bx - ax
  const len = Math.hypot(nx, ny) || 1
  const ox = (nx / len) * w
  const oy = (ny / len) * w
  ctx.beginPath()
  ctx.moveTo(ax, ay)
  ctx.quadraticCurveTo(mx + ox, my + oy, bx, by)
  ctx.quadraticCurveTo(mx - ox * 0.32, my - oy * 0.32, ax, ay)
  ctx.fill()
}

/** Staggered organic 4-frame blink cadence with occasional double-blinks (adapted from story-minute faces.js). */
function organicBlinkLid(timeSec: number, seed: number): number {
  const cycleLen = 3.4 + (seed % 7) * 0.35
  const phase = (timeSec + (seed % 11) * 0.27) % cycleLen
  if (phase < 0.045) return 0.45
  if (phase < 0.115) return 0
  if (phase < 0.16) return 0.5
  // Occasional lively double-blink
  if (seed % 3 === 0) {
    if (phase > 0.28 && phase < 0.32) return 0.45
    if (phase >= 0.32 && phase < 0.38) return 0
    if (phase >= 0.38 && phase < 0.42) return 0.5
  }
  return 1
}

/** Glossy anime/cartoon sweatdrop with white specular highlight (story-minute EXTRAS.sweat). */
function drawGlossyDrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  ink: string,
  tilt = 0,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.beginPath()
  ctx.moveTo(0, -r * 1.55)
  ctx.bezierCurveTo(r * 0.32, -r * 0.72, r * 0.96, -r * 0.28, r * 0.92, r * 0.22)
  ctx.bezierCurveTo(r * 0.88, r * 0.96, -r * 0.88, r * 0.96, -r * 0.92, r * 0.22)
  ctx.bezierCurveTo(-r * 0.96, -r * 0.28, -r * 0.32, -r * 0.72, 0, -r * 1.55)
  ctx.fillStyle = tintHex(color.logic, 0.48)
  ctx.fill()
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1.4, r * 0.32)
  ctx.stroke()
  ctx.fillStyle = color.paper
  ctx.beginPath()
  ctx.ellipse(-r * 0.3, r * 0.2, r * 0.22, r * 0.34, -0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** Floating comic marks outside the head silhouette: anger vein, impact ticks, flying sweat (story-minute MARKS). */
function drawComicHeadMarks(
  ctx: CanvasRenderingContext2D,
  head: Vec2,
  headR: number,
  scale: number,
  ink: string,
  pose: CastPose,
  timeSec: number,
) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (pose === 'shocked-rage') {
    // Iconic pulsing red anger vein (upper-right)
    const pulse = 1 + Math.sin(timeSec * 18) * 0.08
    const ax = head.x + headR * 0.88
    const ay = head.y - headR * 0.78
    ctx.save()
    ctx.translate(ax, ay)
    ctx.rotate(-0.14)
    ctx.scale(pulse, pulse)
    for (const [w, stroke] of [
      [5.4 * scale, ink],
      [2.8 * scale, color.onair],
    ] as const) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = w
      for (const [sx, sy] of [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ] as const) {
        ctx.beginPath()
        ctx.moveTo(sx * 2.5 * scale, sy * 9 * scale)
        ctx.quadraticCurveTo(sx * 3.2 * scale, sy * 3.2 * scale, sx * 9 * scale, sy * 2.5 * scale)
        ctx.stroke()
      }
    }
    ctx.restore()

    // 3 radial impact shock ticks (upper-left)
    for (const [deg, len] of [
      [-148, 12],
      [-126, 16],
      [-104, 11],
    ] as const) {
      const rad = (deg * Math.PI) / 180
      const r0 = headR * 1.12
      const r1 = r0 + len * scale
      for (const [w, stroke] of [
        [5 * scale, ink],
        [2.6 * scale, color.onair],
      ] as const) {
        ctx.strokeStyle = stroke
        ctx.lineWidth = w
        ctx.beginPath()
        ctx.moveTo(head.x + Math.cos(rad) * r0, head.y + Math.sin(rad) * r0)
        ctx.lineTo(head.x + Math.cos(rad) * r1, head.y + Math.sin(rad) * r1)
        ctx.stroke()
      }
    }
  } else if (pose === 'facepalm-done') {
    const hop = (timeSec * 1.6) % 1
    drawGlossyDrop(
      ctx,
      head.x + headR * (0.98 + hop * 0.14),
      head.y - headR * (0.68 - hop * 0.16),
      5.2 * scale,
      ink,
      0.38,
    )
    drawGlossyDrop(
      ctx,
      head.x - headR * (0.94 + hop * 0.12),
      head.y - headR * (0.58 - hop * 0.12),
      4.4 * scale,
      ink,
      -0.42,
    )
  }
  ctx.restore()
}

function drawCartoonFace(
  ctx: CanvasRenderingContext2D,
  head: Vec2,
  headR: number,
  scale: number,
  lw: number,
  ink: string,
  pose: CastPose,
  eyeStyle: StickmanEyeStyle,
  hasBanditMask: boolean,
  mouthOpen: number,
  timeSec: number,
  seed: number,
) {
  const eyeY = head.y - 4 * scale
  const eyeDx = 15.5 * scale
  const lid = pose === 'neutral' && eyeStyle !== 'spiral-dizzy' ? organicBlinkLid(timeSec, seed) : 1
  const gazeX = Math.sin(timeSec * 0.85 + seed) * 2.8 * scale
  const gazeY = Math.cos(timeSec * 0.55 + seed) * 1.2 * scale

  ctx.save()
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Expressive skin flush / dread aura (story-minute EXTRAS.red / pale / blush)
  if (pose === 'shocked-rage') {
    const grad = ctx.createLinearGradient(head.x, head.y - headR, head.x, head.y + headR * 0.35)
    grad.addColorStop(0, alphaHex(color.onair, 0.44))
    grad.addColorStop(1, alphaHex(color.onair, 0))
    ctx.fillStyle = grad
    ctx.fillRect(head.x - headR, head.y - headR, headR * 2, headR * 1.5)
  } else if (pose === 'facepalm-done') {
    const grad = ctx.createLinearGradient(head.x, head.y - headR, head.x, head.y + headR * 0.15)
    grad.addColorStop(0, alphaHex(color.logic, 0.36))
    grad.addColorStop(1, alphaHex(color.logic, 0))
    ctx.fillStyle = grad
    ctx.fillRect(head.x - headR, head.y - headR, headR * 2, headR * 1.2)
    // Anime vertical dread forehead lines
    ctx.strokeStyle = alphaHex(color.ink, 0.38)
    ctx.lineWidth = 1.6 * scale
    for (const dx of [-20, -13, -6]) {
      ctx.beginPath()
      ctx.moveTo(head.x + dx * scale, head.y - headR * 0.72)
      ctx.lineTo(head.x + (dx + 1) * scale, head.y - headR * 0.36)
      ctx.stroke()
    }
    ctx.strokeStyle = ink
  } else if (pose === 'roast-laugh' || eyeStyle === 'anime-spark') {
    ctx.fillStyle = alphaHex(color.drama, 0.36)
    ctx.beginPath()
    ctx.ellipse(head.x - 24 * scale, head.y + 8 * scale, 9 * scale, 5 * scale, 0, 0, Math.PI * 2)
    ctx.ellipse(head.x + 24 * scale, head.y + 8 * scale, 9 * scale, 5 * scale, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // Tapered brush eyebrows (story-minute BROWS)
  const drawTaperedBrow = (
    bx: number,
    by: number,
    rot: number,
    bw = 9.5 * scale,
    browColor = hasBanditMask ? color.paper : ink,
  ) => {
    ctx.save()
    ctx.translate(bx, by)
    ctx.rotate(rot)
    ctx.fillStyle = browColor
    ctx.beginPath()
    ctx.moveTo(-bw, 1.5 * scale)
    ctx.quadraticCurveTo(0, -4.6 * scale, bw, 0.8 * scale)
    ctx.quadraticCurveTo(0, -0.4 * scale, -bw, 1.5 * scale)
    ctx.fill()
    ctx.restore()
  }

  if (eyeStyle === 'spiral-dizzy') {
    ctx.lineWidth = 2.6 * scale
    for (const dir of [-1, 1] as const) {
      const ex = head.x + dir * eyeDx
      ctx.fillStyle = color.paper
      ctx.beginPath()
      ctx.arc(ex, eyeY, 10.5 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      for (let a = 0; a < Math.PI * 4.5; a += 0.35) {
        const sr = (a / (Math.PI * 4.5)) * 8.2 * scale
        const px = ex + Math.cos(a + timeSec * 4 * dir) * sr
        const py = eyeY + Math.sin(a + timeSec * 4 * dir) * sr
        if (a === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
  } else if (pose === 'shocked-rage') {
    // Story-minute EYES.shock (concentric panic iris) + angry slanted brows
    for (const dir of [-1, 1] as const) {
      const ex = head.x + dir * eyeDx
      ctx.fillStyle = color.paper
      ctx.lineWidth = lw * 0.65
      ctx.beginPath()
      ctx.ellipse(ex, eyeY, 11.5 * scale, 12.2 * scale, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(ex + gazeX * 0.35, eyeY, 5.2 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = color.paper
      ctx.beginPath()
      ctx.arc(ex + gazeX * 0.35, eyeY, 3.1 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(ex + gazeX * 0.35, eyeY, 1.5 * scale, 0, Math.PI * 2)
      ctx.fill()
      drawTaperedBrow(ex, eyeY - 15 * scale, dir * -0.42, 10.5 * scale)
    }
  } else if (pose === 'roast-laugh') {
    // Story-minute EYES.laugh (happy curved arcs + crow's-feet ticks)
    ctx.lineWidth = lw * 0.72
    for (const dir of [-1, 1] as const) {
      const ex = head.x + dir * eyeDx
      ctx.beginPath()
      ctx.moveTo(ex - 10 * scale, eyeY + 2 * scale)
      ctx.quadraticCurveTo(
        ex - dir * 1.5 * scale,
        eyeY - 10 * scale,
        ex + 10 * scale,
        eyeY + 2 * scale,
      )
      ctx.stroke()
      // Outer crow's-feet laugh tick
      ctx.lineWidth = lw * 0.42
      ctx.beginPath()
      ctx.moveTo(ex + dir * 12 * scale, eyeY - 2 * scale)
      ctx.lineTo(ex + dir * 15.5 * scale, eyeY - 4 * scale)
      ctx.stroke()
      ctx.lineWidth = lw * 0.72
      drawTaperedBrow(ex, eyeY - 14 * scale, dir * 0.14)
    }
  } else if (pose === 'facepalm-done') {
    // Story-minute EYES.ring + worried brows
    for (const dir of [-1, 1] as const) {
      const ex = head.x + dir * eyeDx
      ctx.fillStyle = color.paper
      ctx.lineWidth = lw * 0.62
      ctx.beginPath()
      ctx.arc(ex, eyeY, 9.5 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(ex + gazeX * 0.5, eyeY + 1 * scale, 2.6 * scale, 0, Math.PI * 2)
      ctx.fill()
      drawTaperedBrow(ex, eyeY - 13 * scale, dir * 0.36)
    }
  } else if (lid < 0.1) {
    // Crisp closed blink bar (story-minute EYES.closed)
    ctx.lineWidth = lw * 0.68
    for (const dir of [-1, 1] as const) {
      const ex = head.x + dir * eyeDx
      ctx.beginPath()
      ctx.moveTo(ex - 9.5 * scale, eyeY + 1 * scale)
      ctx.lineTo(ex + 9.5 * scale, eyeY + 1 * scale)
      ctx.stroke()
      drawTaperedBrow(ex, eyeY - 12 * scale, dir * 0.08)
    }
  } else if (eyeStyle === 'heavy-lidded') {
    // Story-minute EYES.bold (iconic viral half-lidded resting stickman gaze!)
    for (const dir of [-1, 1] as const) {
      const ex = head.x + dir * eyeDx
      ctx.save()
      ctx.translate(ex, eyeY)
      ctx.scale(1, lid)
      // Upper heavy lid bar
      ctx.lineWidth = lw * 0.72
      ctx.beginPath()
      ctx.moveTo(-10 * scale, -1 * scale)
      ctx.lineTo(10 * scale, -1 * scale)
      ctx.stroke()
      // Solid lower pupil clipped cleanly below the lid
      ctx.beginPath()
      ctx.rect(-14 * scale, -1 * scale, 28 * scale, 18 * scale)
      ctx.clip()
      ctx.fillStyle = hasBanditMask ? color.paper : ink
      ctx.beginPath()
      ctx.ellipse(
        gazeX * 0.7,
        2.5 * scale + gazeY * 0.4,
        5.2 * scale,
        7.6 * scale,
        0.05,
        0,
        Math.PI * 2,
      )
      ctx.fill()
      ctx.fillStyle = color.paper
      ctx.beginPath()
      ctx.arc(gazeX * 0.7 - 1.5 * scale, 1.5 * scale, 1.4 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      drawTaperedBrow(ex, eyeY - 12 * scale, dir * -0.09)
    }
  } else if (eyeStyle === 'classic-dot') {
    ctx.fillStyle = hasBanditMask ? color.paper : ink
    for (const dir of [-1, 1] as const) {
      const ex = head.x + dir * eyeDx
      ctx.beginPath()
      ctx.ellipse(
        ex + gazeX * 0.5,
        eyeY + gazeY * 0.5,
        4.4 * scale,
        6.2 * scale * lid,
        0,
        0,
        Math.PI * 2,
      )
      ctx.fill()
      ctx.fillStyle = color.paper
      ctx.beginPath()
      ctx.arc(ex + gazeX * 0.5 - 1.3 * scale, eyeY - 1.6 * scale, 1.4 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = hasBanditMask ? color.paper : ink
      drawTaperedBrow(ex, eyeY - 13 * scale, dir * 0.08)
    }
  } else {
    // Crisp expressive cartoon eyes with half-lid top weight + specular highlight
    for (const dir of [-1, 1] as const) {
      const ex = head.x + dir * eyeDx
      ctx.save()
      ctx.translate(ex, eyeY)
      ctx.scale(1, lid)
      ctx.fillStyle = color.paper
      ctx.lineWidth = lw * 0.64
      ctx.beginPath()
      ctx.ellipse(0, 0, 9.2 * scale, 10.6 * scale, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(gazeX, 0.8 * scale + gazeY, 4.4 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = color.paper
      ctx.beginPath()
      ctx.arc(gazeX - 1.6 * scale, -1.6 * scale + gazeY, 1.8 * scale, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      drawTaperedBrow(ex, eyeY - 14.5 * scale, dir * 0.1)
    }
  }

  // Glossy sweatdrop on cheek during stress/facepalm
  if (pose === 'facepalm-done' || eyeStyle === 'spiral-dizzy') {
    const slide = ((timeSec * 0.8) % 1) * 5 * scale
    drawGlossyDrop(
      ctx,
      head.x + headR * 0.64,
      head.y - headR * 0.24 + slide,
      4.8 * scale,
      ink,
      -0.1,
    )
  }

  // Story-minute MOUTHS (expressive open mouth w/ tongue & teeth, gritted teeth grid, tapered brush smirk, wavy panic!)
  const mouthY = head.y + 18 * scale
  ctx.lineWidth = lw * 0.72
  ctx.strokeStyle = ink
  if (mouthOpen > 0.14) {
    const mH = lerp(6 * scale, 15.5 * scale, mouthOpen)
    const mW = lerp(12 * scale, 15.5 * scale, mouthOpen)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(head.x - mW, mouthY - mH * 0.35)
    ctx.quadraticCurveTo(head.x, mouthY - mH * 0.75, head.x + mW, mouthY - mH * 0.35)
    ctx.bezierCurveTo(
      head.x + mW * 1.15,
      mouthY + mH * 0.55,
      head.x + mW * 0.65,
      mouthY + mH,
      head.x,
      mouthY + mH,
    )
    ctx.bezierCurveTo(
      head.x - mW * 0.65,
      mouthY + mH,
      head.x - mW * 1.15,
      mouthY + mH * 0.55,
      head.x - mW,
      mouthY - mH * 0.35,
    )
    ctx.closePath()
    ctx.fillStyle = shadeHex(color.onair, 0.42)
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = color.drama
    ctx.beginPath()
    ctx.ellipse(head.x, mouthY + mH * 0.72, mW * 0.62, mH * 0.48, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color.paper
    ctx.fillRect(head.x - mW, mouthY - mH, mW * 2, mH * 0.52)
    ctx.restore()
    ctx.stroke()
    ctx.restore()
  } else if (pose === 'roast-laugh') {
    // Wide open comic laugh mouth with teeth & tongue (story-minute MOUTHS.laugh)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(head.x - 16 * scale, mouthY - 3 * scale)
    ctx.quadraticCurveTo(head.x, mouthY + 1 * scale, head.x + 16 * scale, mouthY - 3 * scale)
    ctx.bezierCurveTo(
      head.x + 14 * scale,
      mouthY + 10 * scale,
      head.x + 7 * scale,
      mouthY + 14 * scale,
      head.x,
      mouthY + 14 * scale,
    )
    ctx.bezierCurveTo(
      head.x - 7 * scale,
      mouthY + 14 * scale,
      head.x - 14 * scale,
      mouthY + 10 * scale,
      head.x - 16 * scale,
      mouthY - 3 * scale,
    )
    ctx.closePath()
    ctx.fillStyle = shadeHex(color.onair, 0.42)
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = color.drama
    ctx.beginPath()
    ctx.ellipse(head.x, mouthY + 11 * scale, 9 * scale, 5 * scale, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color.paper
    ctx.fillRect(head.x - 16 * scale, mouthY - 4 * scale, 32 * scale, 4.2 * scale)
    ctx.restore()
    ctx.stroke()
    ctx.restore()
  } else if (pose === 'shocked-rage') {
    // Story-minute MOUTHS.grid (iconic gritted panic/rage teeth box!)
    const gw = 15 * scale
    const gh = 6.2 * scale
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(head.x - gw, mouthY - gh, gw * 2, gh * 2, 4 * scale)
    ctx.fillStyle = color.paper
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.lineWidth = 1.6 * scale
    for (let i = 1; i < 6; i++) {
      const tx = head.x - gw + (2 * gw * i) / 6
      ctx.beginPath()
      ctx.moveTo(tx, mouthY - gh - 2)
      ctx.lineTo(tx, mouthY + gh + 2)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(head.x - gw, mouthY)
    ctx.lineTo(head.x + gw, mouthY)
    ctx.stroke()
    ctx.restore()
    ctx.lineWidth = lw * 0.65
    ctx.stroke()
    ctx.restore()
  } else if (pose === 'facepalm-done' || eyeStyle === 'spiral-dizzy') {
    // Story-minute MOUTHS.zigzag (nervous dread squiggle!)
    ctx.lineWidth = lw * 0.62
    ctx.beginPath()
    ctx.moveTo(head.x - 13 * scale, mouthY + 1 * scale)
    ctx.lineTo(head.x - 8 * scale, mouthY - 3 * scale)
    ctx.lineTo(head.x - 3 * scale, mouthY + 3 * scale)
    ctx.lineTo(head.x + 2 * scale, mouthY - 3 * scale)
    ctx.lineTo(head.x + 7 * scale, mouthY + 3 * scale)
    ctx.lineTo(head.x + 13 * scale, mouthY - 2 * scale)
    ctx.stroke()
  } else if (eyeStyle === 'heavy-lidded') {
    // Story-minute MOUTHS.smirkS (tapered comic brush smirk)
    ctx.fillStyle = ink
    drawBrushArc(
      ctx,
      head.x - 10 * scale,
      mouthY + 1 * scale,
      head.x + 1 * scale,
      mouthY + 5 * scale,
      head.x + 11 * scale,
      mouthY - 3.5 * scale,
      2.6 * scale,
    )
  } else {
    // Story-minute MOUTHS.smile (warm tapered brush smile)
    ctx.fillStyle = ink
    drawBrushArc(
      ctx,
      head.x - 11 * scale,
      mouthY - 1 * scale,
      head.x,
      mouthY + 8 * scale,
      head.x + 11 * scale,
      mouthY - 1.5 * scale,
      2.4 * scale,
    )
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
  const baseY = height * 0.91
  const scale = Math.min(width, height) / 380
  const breath = Math.sin(timeSec * 2.5) * 3 * scale
  const talkBounce = mouthOpen * 8 * scale
  const squashX = 1 - mouthOpen * 0.025
  const squashY = 1 + mouthOpen * 0.035

  const outfit = resolveOutfit(config)
  const outfitColor =
    config.outfitColor ??
    (outfit === 'police'
      ? color.logic
      : outfit === 'polo-belt'
        ? color.marquee
        : outfit === 'tshirt-shorts'
          ? color.logic
          : config.accent)
  const pantsColor = config.pantsColor ?? color['ink-soft']
  const hair: StickmanHair = config.hair ?? 'none'
  const eyeStyle: StickmanEyeStyle = config.eyeStyle ?? 'cartoon'
  const ink = config.style === 'neon' ? config.accent : config.ink
  const lw = Math.max(4, config.lineWidth) * scale
  const jitter = config.style === 'sketch' ? Math.sin(timeSec * 14) * 1.4 : 0

  // 1. Ground contact shadow
  ctx.save()
  ctx.fillStyle = alphaHex(color.ink, 0.34)
  ctx.beginPath()
  ctx.ellipse(cx, baseY + 5 * scale, 56 * scale, 13 * scale, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.translate(cx, baseY)
  ctx.scale(squashX, squashY)
  ctx.translate(-cx, -baseY)

  const hip: Vec2 = { x: cx, y: baseY - 102 * scale - talkBounce * 0.4 }
  const shoulder: Vec2 = { x: cx, y: hip.y - 84 * scale + breath }
  const headR = 47 * scale * (config.headShape === 'anime-chibi' ? 1.1 : 1)
  const headTilt =
    pose === 'roast-laugh'
      ? -0.06
      : pose === 'shocked-rage'
        ? Math.sin(timeSec * 24) * 0.04
        : Math.sin(timeSec * 1.4) * 0.028
  // Chunky viral stickman head rests snugly right on top of the collar!
  const head: Vec2 = { x: shoulder.x, y: shoulder.y - headR - 1 * scale }

  // NOTE: Never use ctx.shadowBlur inside rAF (software Gaussian blur stalls Chrome 15–30ms/frame).
  // Instead, neon style uses a clean double-stroke additive glow ring (~0.1ms).

  // 2. Smooth organic legs + cartoon shoes / red sneakers
  const leftFoot: Vec2 = { x: cx - 26 * scale, y: baseY }
  const rightFoot: Vec2 = { x: cx + 26 * scale, y: baseY }
  ctx.strokeStyle = ink
  drawCurvedLimb(
    ctx,
    { x: hip.x - 14 * scale, y: hip.y + 4 * scale },
    { x: hip.x - 24 * scale, y: (hip.y + baseY) * 0.5 },
    leftFoot,
    lw * 0.92,
    jitter,
  )
  drawCurvedLimb(
    ctx,
    { x: hip.x + 14 * scale, y: hip.y + 4 * scale },
    { x: hip.x + 24 * scale, y: (hip.y + baseY) * 0.5 },
    rightFoot,
    lw * 0.92,
    jitter,
  )

  const isSneakers = outfit === 'tshirt-shorts' || outfit === 'streetwear'
  for (const [foot, dir] of [
    [leftFoot, -1],
    [rightFoot, 1],
  ] as const) {
    ctx.fillStyle = isSneakers ? color.onair : ink
    ctx.strokeStyle = ink
    ctx.lineWidth = lw * 0.65
    ctx.beginPath()
    ctx.ellipse(
      foot.x + dir * 7 * scale,
      foot.y - 2 * scale,
      16 * scale,
      7.5 * scale,
      0,
      0,
      Math.PI * 2,
    )
    ctx.fill()
    ctx.stroke()
    if (isSneakers) {
      ctx.fillStyle = color.paper
      ctx.fillRect(foot.x + dir * 7 * scale - 11 * scale, foot.y + 1 * scale, 22 * scale, 3 * scale)
    }
  }

  // 3. Smooth curved cartoon arms (organic bezier!)
  const wave = Math.sin(timeSec * 7) * (6 + mouthOpen * 16) * scale
  const lShoulder: Vec2 = { x: shoulder.x - 24 * scale, y: shoulder.y + 14 * scale }
  const rShoulder: Vec2 = { x: shoulder.x + 24 * scale, y: shoulder.y + 14 * scale }

  let lHand: Vec2 = { x: shoulder.x - 50 * scale, y: hip.y - 8 * scale - wave * 0.4 }
  let lCtrl: Vec2 = { x: shoulder.x - 62 * scale, y: shoulder.y + 44 * scale }
  let rHand: Vec2 =
    config.prop !== 'none'
      ? { x: shoulder.x + 56 * scale, y: shoulder.y + 38 * scale + wave * 0.35 }
      : { x: shoulder.x + 52 * scale, y: hip.y - 10 * scale + wave * 0.4 }
  let rCtrl: Vec2 = { x: shoulder.x + 64 * scale, y: shoulder.y + 42 * scale }

  if (pose === 'shocked-rage') {
    lHand = { x: shoulder.x - 74 * scale, y: shoulder.y - 44 * scale + wave }
    lCtrl = { x: shoulder.x - 64 * scale, y: shoulder.y + 4 * scale }
    rHand = { x: shoulder.x + 74 * scale, y: shoulder.y - 46 * scale - wave }
    rCtrl = { x: shoulder.x + 64 * scale, y: shoulder.y + 4 * scale }
  } else if (pose === 'roast-laugh') {
    lHand = { x: shoulder.x - 36 * scale, y: hip.y - 4 * scale }
    lCtrl = { x: shoulder.x - 64 * scale, y: shoulder.y + 46 * scale }
    rHand = { x: shoulder.x + 82 * scale, y: shoulder.y + 4 * scale + wave * 0.6 }
    rCtrl = { x: shoulder.x + 54 * scale, y: shoulder.y + 22 * scale }
  } else if (pose === 'facepalm-done') {
    lHand = { x: head.x - 8 * scale, y: head.y + 2 * scale }
    lCtrl = { x: shoulder.x - 68 * scale, y: shoulder.y - 6 * scale }
    rHand = { x: shoulder.x + 48 * scale, y: hip.y - 4 * scale }
    rCtrl = { x: shoulder.x + 62 * scale, y: shoulder.y + 46 * scale }
  }

  if (pose !== 'facepalm-done') {
    ctx.strokeStyle = ink
    drawCurvedLimb(ctx, lShoulder, lCtrl, lHand, lw * 0.9, jitter)
    drawCartoonHand(ctx, lHand, scale, ink, -1)
  }

  // 4. Cel-shaded clothed torso
  drawClothedTorso(
    ctx,
    outfit,
    hip,
    shoulder,
    scale,
    lw,
    ink,
    outfitColor,
    pantsColor,
    config.accent,
  )

  // 5. Front arm + prop + cartoon mitten hand
  ctx.strokeStyle = ink
  drawCurvedLimb(ctx, rShoulder, rCtrl, rHand, lw * 0.9, jitter)
  drawProp(ctx, config.prop, rHand, config.accent, ink, scale, timeSec)
  drawCartoonHand(ctx, rHand, scale, ink, 1)

  // 6. Chunky viral head (story-minute directional thick-to-thin cel ink + lavender-slate shadow + floating comic marks!)
  const blinkSeed =
    (config.accent.charCodeAt(1) || 7) * 13 +
    (config.outfit?.charCodeAt(0) || 3) * 7 +
    (config.hair?.charCodeAt(0) || 5)
  ctx.save()
  ctx.translate(head.x, head.y)
  ctx.rotate(headTilt)
  ctx.translate(-head.x, -head.y)

  const traceHead = (ox = 0, oy = 0, rScale = 1) => {
    const r = headR * rScale
    const hx = head.x + ox
    const hy = head.y + oy
    ctx.beginPath()
    if (config.headShape === 'square') {
      ctx.roundRect(hx - r, hy - r, r * 2, r * 2, 16 * scale)
    } else if (config.headShape === 'oval') {
      ctx.ellipse(hx, hy, r * 0.92, r * 1.06, 0, 0, Math.PI * 2)
    } else {
      // Subtle organic lopsided stickman skull (story-minute HEAD_SHAPE feel)
      ctx.ellipse(hx, hy, r * 1.02, r * 0.97, -0.04, 0, Math.PI * 2)
    }
  }

  // Directional heavy ink silhouette offset away from top-left key light (story-minute INK_W effect!)
  if (config.style !== 'neon') {
    traceHead(2.6 * scale, 1.8 * scale, 1.045)
    ctx.fillStyle = ink
    ctx.fill()
  }

  traceHead()
  ctx.fillStyle = config.style === 'neon' ? color.ink : color.paper
  ctx.fill()

  if (config.style !== 'neon') {
    ctx.save()
    traceHead()
    ctx.clip()
    // Cool lavender-cream shadow crescent on the shadow side (story-minute HEAD_F style)
    ctx.fillStyle = alphaHex(color.logic, 0.14)
    ctx.beginPath()
    ctx.arc(head.x + headR * 0.28, head.y + headR * 0.16, headR * 1.04, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = alphaHex(color['cream-dim'], 0.35)
    ctx.beginPath()
    ctx.arc(head.x + headR * 0.22, head.y + headR * 0.12, headR * 1.0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color.paper
    ctx.beginPath()
    ctx.arc(head.x - headR * 0.16, head.y - headR * 0.14, headR * 0.95, 0, Math.PI * 2)
    ctx.fill()
    drawCartoonFace(
      ctx,
      head,
      headR,
      scale,
      lw,
      ink,
      pose,
      eyeStyle,
      hair === 'bandit-mask',
      mouthOpen,
      timeSec,
      blinkSeed,
    )
    ctx.restore()
  } else {
    drawCartoonFace(
      ctx,
      head,
      headR,
      scale,
      lw,
      ink,
      pose,
      eyeStyle,
      hair === 'bandit-mask',
      mouthOpen,
      timeSec,
      blinkSeed,
    )
  }

  traceHead()
  ctx.strokeStyle = ink
  ctx.lineWidth = lw * 0.84
  ctx.stroke()

  drawHairLayer(ctx, hair, head, headR, lw, ink, config.accent)
  drawAccessory(ctx, config.accessory, head, headR, config.accent, ink, lw)
  drawComicHeadMarks(ctx, head, headR, scale, ink, pose, timeSec)
  ctx.restore()

  if (pose === 'facepalm-done') {
    ctx.strokeStyle = ink
    drawCurvedLimb(ctx, lShoulder, lCtrl, lHand, lw * 0.9, jitter)
    drawCartoonHand(ctx, lHand, scale, ink, -1)
  }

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
  const liveRef = useRef({ config, pose, isSpeaking })
  liveRef.current = { config, pose, isSpeaking }

  // Allocate canvas buffer ONCE per mount; pose/speaking changes update smoothly via liveRef on the shared StageClock!
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const logicalW = 384
    const logicalH = 448
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1
    canvas.width = Math.round(logicalW * dpr)
    canvas.height = Math.round(logicalH * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const initial = liveRef.current
    renderStickmanFrame(
      ctx,
      logicalW,
      logicalH,
      initial.config,
      initial.pose,
      initial.isSpeaking ? 0.35 : 0,
      0,
    )
    if (reducedMotion) return

    let visible = true
    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            visible = entry?.isIntersecting ?? true
          })
        : null
    observer?.observe(canvas)

    const start = performance.now()
    let lastIdleDraw = 0
    const unsubscribe = subscribeStageFrame(
      (now) => {
        if (!visible) return
        const { config: curConfig, pose: curPose, isSpeaking: speaking } = liveRef.current
        // Full 60fps when speaking/reacting, calm 20fps breathing when idle (governed globally by StageClock EWMA).
        if (!speaking && now - lastIdleDraw < 48) return
        lastIdleDraw = now
        let level = 0
        if (speaking) {
          try {
            level = rmsRef.current?.() ?? 0.45
          } catch {
            level = 0.45
          }
        }
        const openness = speaking ? Math.max(0.18, computeMouthOpenness(level)) : 0
        renderStickmanFrame(
          ctx,
          logicalW,
          logicalH,
          curConfig,
          curPose,
          openness,
          (now - start) / 1000,
        )
      },
      { targetFps: 60 },
    )
    return () => {
      unsubscribe()
      observer?.disconnect()
    }
  }, [reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={castName}
      className={`h-full w-full object-contain ${className}`}
    />
  )
}
