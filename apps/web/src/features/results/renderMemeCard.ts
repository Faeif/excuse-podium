import type { TurnStamp } from '@ep/contracts'
import { color, font } from '@ep/tokens'

export interface MemeCardPayload {
  eyebrow: string
  roomLabel: string
  stageTitle: string
  endingLabel: string
  stamp?: TurnStamp
  championName: string
  championTitle: string
  avatarUrl?: string
  quote?: string
  judgeRoastLabel?: string
  judgeRoast?: string
  scoreLabel: string
  score: number
  awards: readonly string[]
}

const WIDTH = 1080
const HEIGHT = 1920

function stampColor(stamp?: TurnStamp): string {
  if (stamp === 'saved') return color.saved
  if (stamp === 'cap') return color.onair
  return color.chaos
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

/** Wraps both space-delimited English and unbroken Thai text cleanly to fit `maxWidth`. */
export function wrapPosterLines(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (!clean) return []
  const lines: string[] = []
  let current = ''
  for (const ch of Array.from(clean)) {
    const next = current + ch
    if (ctx.measureText(next).width > maxWidth && current.length > 0) {
      const breakAt = current.lastIndexOf(' ')
      if (breakAt > Math.floor(current.length * 0.45)) {
        lines.push(current.slice(0, breakAt).trim())
        current = `${current.slice(breakAt + 1)}${ch}`.trimStart()
      } else {
        lines.push(current)
        current = ch.trimStart()
      }
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1] ?? ''
        lines[maxLines - 1] = `${last.slice(0, Math.max(0, last.length - 1))}…`
        return lines
      }
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines.slice(0, maxLines)
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

export async function renderMemeCardBlob(payload: MemeCardPayload): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Poster backdrop
  ctx.fillStyle = color.marquee
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  // Subtle stage sunburst rays
  ctx.save()
  ctx.translate(WIDTH / 2, 760)
  ctx.fillStyle = color.spot
  for (let i = 0; i < 12; i++) {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    const a1 = (i * Math.PI) / 6
    const a2 = a1 + Math.PI / 14
    ctx.arc(0, 0, 1400, a1, a2)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // Outer comic frame
  ctx.lineWidth = 14
  ctx.strokeStyle = color.ink
  drawRoundedRect(ctx, 36, 36, WIDTH - 72, HEIGHT - 72, 44)
  ctx.stroke()

  // Header bar
  ctx.fillStyle = color.ink
  ctx.font = `900 32px ${font.display}`
  ctx.textBaseline = 'top'
  ctx.fillText(payload.eyebrow, 84, 92)

  // Room badge pill
  ctx.font = `800 30px ${font.display}`
  const roomW = ctx.measureText(payload.roomLabel).width + 52
  drawRoundedRect(ctx, WIDTH - 84 - roomW, 82, roomW, 56, 28)
  ctx.fillStyle = color.ink
  ctx.fill()
  ctx.fillStyle = color.cream
  ctx.fillText(payload.roomLabel, WIDTH - 84 - roomW + 26, 94)

  // Stage title
  ctx.fillStyle = color.ink
  ctx.font = `800 44px ${font.display}`
  for (const [idx, line] of wrapPosterLines(ctx, payload.stageTitle, WIDTH - 168, 2).entries()) {
    ctx.fillText(line, 84, 160 + idx * 54)
  }

  // Verdict stamp banner
  ctx.save()
  ctx.translate(WIDTH / 2, 340)
  ctx.rotate(-0.04)
  ctx.font = `900 56px ${font.display}`
  const stampW = Math.min(WIDTH - 180, ctx.measureText(payload.endingLabel).width + 96)
  drawRoundedRect(ctx, -stampW / 2 + 10, -48 + 10, stampW, 102, 24)
  ctx.fillStyle = color.ink
  ctx.fill()
  drawRoundedRect(ctx, -stampW / 2, -48, stampW, 102, 24)
  ctx.fillStyle = stampColor(payload.stamp)
  ctx.fill()
  ctx.lineWidth = 8
  ctx.strokeStyle = color.ink
  ctx.stroke()
  ctx.fillStyle = color.paper
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(payload.endingLabel, 0, 4)
  ctx.restore()

  // Champion avatar
  const avatarImg = payload.avatarUrl ? await loadImage(payload.avatarUrl) : null
  let cursorY = 440
  if (avatarImg) {
    const maxH = 420
    const ratio = Math.min(maxH / avatarImg.height, 440 / avatarImg.width)
    const drawW = avatarImg.width * ratio
    const drawH = avatarImg.height * ratio
    ctx.drawImage(avatarImg, (WIDTH - drawW) / 2, cursorY, drawW, drawH)
    cursorY += drawH + 24
  } else {
    cursorY += 80
  }

  // Champion name plate
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.font = `900 84px ${font.display}`
  const nameLines = wrapPosterLines(ctx, payload.championName, WIDTH - 180, 2)
  for (const line of nameLines) {
    ctx.fillStyle = color.ink
    ctx.fillText(line, WIDTH / 2, cursorY)
    cursorY += 94
  }

  ctx.font = `800 36px ${font.display}`
  ctx.fillStyle = color['ink-soft']
  ctx.fillText(payload.championTitle, WIDTH / 2, cursorY + 4)
  cursorY += 72

  // Defendant excuse bubble
  if (payload.quote) {
    ctx.font = `700 40px ${font.body}`
    const qLines = wrapPosterLines(ctx, `“${payload.quote}”`, WIDTH - 240, 3)
    const boxH = qLines.length * 54 + 64
    drawRoundedRect(ctx, 84 + 10, cursorY + 10, WIDTH - 168, boxH, 28)
    ctx.fillStyle = color.ink
    ctx.fill()
    drawRoundedRect(ctx, 84, cursorY, WIDTH - 168, boxH, 28)
    ctx.fillStyle = color.paper
    ctx.fill()
    ctx.lineWidth = 8
    ctx.strokeStyle = color.ink
    ctx.stroke()
    ctx.fillStyle = color.ink
    ctx.textAlign = 'center'
    for (const [idx, line] of qLines.entries()) {
      ctx.fillText(line, WIDTH / 2, cursorY + 32 + idx * 54)
    }
    cursorY += boxH + 30
  }

  // Sharpest judge roast box
  if (payload.judgeRoast) {
    ctx.font = `700 34px ${font.body}`
    const rLines = wrapPosterLines(ctx, payload.judgeRoast, WIDTH - 260, 2)
    const boxH = rLines.length * 46 + 96
    drawRoundedRect(ctx, 84, cursorY, WIDTH - 168, boxH, 24)
    ctx.fillStyle = color.ink
    ctx.fill()
    drawRoundedRect(ctx, 102, cursorY + 22, 10, boxH - 44, 5)
    ctx.fillStyle = color.marquee
    ctx.fill()
    ctx.fillStyle = color.marquee
    ctx.textAlign = 'left'
    ctx.font = `800 26px ${font.display}`
    ctx.fillText(payload.judgeRoastLabel ?? '', 132, cursorY + 24)
    ctx.fillStyle = color.cream
    ctx.font = `700 34px ${font.body}`
    for (const [idx, line] of rLines.entries()) {
      ctx.fillText(line, 132, cursorY + 62 + idx * 46)
    }
    cursorY += boxH + 28
  }

  // Footer score card
  const footerY = Math.max(cursorY + 12, HEIGHT - 280)
  drawRoundedRect(ctx, 84, footerY, WIDTH - 168, 176, 28)
  ctx.fillStyle = color.ink
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.fillStyle = color.marquee
  ctx.font = `800 30px ${font.display}`
  ctx.fillText(payload.scoreLabel, 124, footerY + 26)
  ctx.fillStyle = color.cream
  ctx.font = `900 80px ${font.display}`
  const scoreStr = String(Math.round(payload.score))
  ctx.fillText(scoreStr, 124, footerY + 66)
  const scoreW = ctx.measureText(scoreStr).width
  ctx.fillStyle = color['cream-dim']
  ctx.font = `700 34px ${font.display}`
  ctx.fillText('/ 100', 136 + scoreW, footerY + 104)

  if (payload.awards.length > 0) {
    ctx.textAlign = 'right'
    ctx.font = `700 28px ${font.body}`
    ctx.fillStyle = color.cream
    for (const [idx, award] of payload.awards.slice(0, 3).entries()) {
      ctx.fillText(award, WIDTH - 124, footerY + 28 + idx * 44)
    }
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png')
  })
}
