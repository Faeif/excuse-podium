import type { ActorVisual, CastPose } from '@ep/contracts'
import { color } from '@ep/tokens'
import { alphaHex, shadeHex, tintHex } from './colorMath.ts'
import { renderPixelFrame } from './Pixel2DRenderer.tsx'
import { renderStickmanFrame } from './Stickman2DRenderer.tsx'

const MAX_CACHE_ENTRIES = 64
const cache = new Map<string, string>()
const pendingQueue: Array<() => void> = []
let pumpScheduled = false

let sharedCanvas: HTMLCanvasElement | null = null

function getSharedCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  if (!sharedCanvas) sharedCanvas = document.createElement('canvas')
  sharedCanvas.width = width
  sharedCanvas.height = height
  return sharedCanvas
}

function scheduleIdlePump() {
  if (pumpScheduled) return
  pumpScheduled = true
  const runNext = () => {
    pumpScheduled = false
    const job = pendingQueue.shift()
    if (job) job()
    if (pendingQueue.length > 0) scheduleIdlePump()
  }
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(runNext, { timeout: 120 })
  } else {
    setTimeout(runNext, 16)
  }
}

/**
 * Draws a crisp isometric 3D-shaded stylized Blocky R6 portrait onto 2D canvas (0 WebGL contexts!).
 * Used for Explore posters, StoryDetail covers, CastCard thumbnails, and Also-listening avatars.
 */
function renderBlockyPortrait(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  config: Extract<ActorVisual, { kind: 'blocky-3d' }>,
) {
  ctx.clearRect(0, 0, w, h)
  const cx = w * 0.5
  const s = Math.min(w, h) / 360
  const ink = color.ink

  // Ground shadow
  ctx.fillStyle = alphaHex(color.ink, 0.38)
  ctx.beginPath()
  ctx.ellipse(cx, h * 0.91, 66 * s, 14 * s, 0, 0, Math.PI * 2)
  ctx.fill()

  const drawBox = (x: number, y: number, bw: number, bh: number, fill: string, depth = 14) => {
    const d = depth * s
    const dx = d * 0.65
    const dy = -d * 0.45
    // Right extruded 3D side face (darker)
    ctx.fillStyle = shadeHex(fill, 0.72)
    ctx.beginPath()
    ctx.moveTo(x + bw, y)
    ctx.lineTo(x + bw + dx, y + dy)
    ctx.lineTo(x + bw + dx, y + bh + dy)
    ctx.lineTo(x + bw, y + bh)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = ink
    ctx.lineWidth = 3.5 * s
    ctx.lineJoin = 'round'
    ctx.stroke()

    // Top extruded 3D face (lighter)
    ctx.fillStyle = tintHex(fill, 0.25)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + dx, y + dy)
    ctx.lineTo(x + bw + dx, y + dy)
    ctx.lineTo(x + bw, y)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // Front lit face
    ctx.fillStyle = fill
    ctx.fillRect(x, y, bw, bh)
    ctx.strokeRect(x, y, bw, bh)
  }

  // Legs
  drawBox(cx - 42 * s, h * 0.67, 36 * s, 72 * s, config.colors.legs, 14)
  drawBox(cx + 4 * s, h * 0.67, 36 * s, 72 * s, config.colors.legs, 14)

  // Arms
  drawBox(cx - 76 * s, h * 0.42, 30 * s, 76 * s, config.colors.arms, 12)
  drawBox(cx + 46 * s, h * 0.42, 30 * s, 76 * s, config.colors.arms, 12)

  // Torso + stylized cyber/street collar & badge accent
  drawBox(cx - 44 * s, h * 0.41, 88 * s, 90 * s, config.colors.torso, 18)
  ctx.fillStyle = tintHex(config.colors.torso, 0.35)
  ctx.fillRect(cx - 38 * s, h * 0.43, 24 * s, 6 * s)
  ctx.fillStyle = color.marquee
  ctx.fillRect(cx + 12 * s, h * 0.46, 18 * s, 12 * s)
  ctx.strokeStyle = ink
  ctx.lineWidth = 2.5 * s
  ctx.strokeRect(cx + 12 * s, h * 0.46, 18 * s, 12 * s)
  // Belt
  ctx.fillStyle = color['ink-soft']
  ctx.fillRect(cx - 42 * s, h * 0.61, 84 * s, 10 * s)

  // Head cube
  const hx = cx - 36 * s
  const hy = h * 0.19
  const hs = 72 * s
  drawBox(hx, hy, hs, hs, config.colors.head, 18)

  // Expressive face details
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  ctx.lineCap = 'round'
  ctx.lineWidth = 4 * s
  if (config.face === 'visor') {
    ctx.fillStyle = color.ink
    ctx.fillRect(hx + 8 * s, hy + 20 * s, 56 * s, 18 * s)
    ctx.fillStyle = color.logic
    ctx.fillRect(hx + 12 * s, hy + 23 * s, 48 * s, 12 * s)
    ctx.fillStyle = color.paper
    ctx.fillRect(hx + 16 * s, hy + 26 * s, 16 * s, 4 * s)
  } else if (config.face === 'smug') {
    ctx.fillStyle = color.paper
    ctx.fillRect(hx + 14 * s, hy + 24 * s, 14 * s, 10 * s)
    ctx.fillRect(hx + 44 * s, hy + 24 * s, 14 * s, 10 * s)
    ctx.fillStyle = ink
    ctx.fillRect(hx + 21 * s, hy + 26 * s, 6 * s, 7 * s)
    ctx.fillRect(hx + 51 * s, hy + 26 * s, 6 * s, 7 * s)
    ctx.beginPath()
    ctx.moveTo(hx + 22 * s, hy + 52 * s)
    ctx.quadraticCurveTo(hx + 38 * s, hy + 60 * s, hx + 52 * s, hy + 48 * s)
    ctx.stroke()
  } else if (config.face !== 'blank') {
    ctx.beginPath()
    ctx.arc(hx + 22 * s, hy + 28 * s, 4.8 * s, 0, Math.PI * 2)
    ctx.arc(hx + 50 * s, hy + 28 * s, 4.8 * s, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(hx + 36 * s, hy + 44 * s, 13 * s, 0.2, Math.PI - 0.2)
    ctx.stroke()
  }

  // Distinct 3D Hats
  if (config.hat === 'helmet') {
    drawBox(hx - 6 * s, hy - 14 * s, hs + 12 * s, 26 * s, color.logic, 18)
  } else if (config.hat === 'cap') {
    drawBox(hx - 4 * s, hy - 12 * s, hs + 8 * s, 20 * s, color.onair, 18)
  } else if (config.hat === 'crown') {
    drawBox(hx + 8 * s, hy - 20 * s, hs - 16 * s, 20 * s, color.marquee, 14)
  } else if (config.hat === 'horns') {
    ctx.fillStyle = color.onair
    for (const ox of [10, 56]) {
      ctx.beginPath()
      ctx.moveTo(hx + ox * s, hy)
      ctx.lineTo(hx + (ox + 6) * s, hy - 26 * s)
      ctx.lineTo(hx + (ox + 14) * s, hy)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
  } else if (config.hat === 'headphones') {
    ctx.strokeStyle = color['ink-soft']
    ctx.lineWidth = 7 * s
    ctx.beginPath()
    ctx.arc(cx, hy + 16 * s, 44 * s, Math.PI, 0)
    ctx.stroke()
    drawBox(hx - 14 * s, hy + 14 * s, 12 * s, 26 * s, color.onair, 8)
    drawBox(hx + hs + 2 * s, hy + 14 * s, 12 * s, 26 * s, color.onair, 8)
  } else if (config.hat === 'tophat') {
    drawBox(hx + 8 * s, hy - 34 * s, hs - 16 * s, 32 * s, color['ink-soft'], 14)
  }
}

/** Stylized vector hologram portrait for custom-2d sandbox rigs on static cards/avatars. */
function renderCustomRigPortrait(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h)
  const cx = w * 0.5
  const cy = h * 0.52
  const r = Math.min(w, h) * 0.3
  const grad = ctx.createRadialGradient(cx, cy - r * 0.2, r * 0.15, cx, cy, r * 1.2)
  grad.addColorStop(0, color.logic)
  grad.addColorStop(0.65, alphaHex(color.drama, 0.75))
  grad.addColorStop(1, alphaHex(color.ink, 0))
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(cx, cy, r * 1.2, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = color.paper
  ctx.lineWidth = Math.max(3, w * 0.015)
  ctx.beginPath()
  ctx.arc(cx, cy - r * 0.28, r * 0.55, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy + r * 0.72, r * 0.78, Math.PI * 1.15, Math.PI * 1.85)
  ctx.stroke()
}

function drawVisualToCanvas(
  visual: Exclude<ActorVisual, { kind: 'portrait' }>,
  pose: CastPose,
  avatar: boolean,
): HTMLCanvasElement | null {
  const w = avatar ? 192 : visual.kind === 'pixel-2d' ? 384 : 320
  const h = avatar ? 192 : visual.kind === 'pixel-2d' ? 512 : 400
  const canvas = getSharedCanvas(w, h)
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return null

  if (visual.kind === 'stickman-2d') {
    if (avatar) {
      const full = getSharedCanvas(320, 400)
      const fctx = full?.getContext('2d')
      if (!full || !fctx) return null
      renderStickmanFrame(fctx, 320, 400, visual, pose, 0, 0)
      const crop = document.createElement('canvas')
      crop.width = 192
      crop.height = 192
      crop.getContext('2d')?.drawImage(full, 44, 24, 232, 232, 0, 0, 192, 192)
      return crop
    }
    renderStickmanFrame(ctx, w, h, visual, pose, 0, 0)
  } else if (visual.kind === 'pixel-2d') {
    if (avatar) {
      const full = getSharedCanvas(384, 512)
      const fctx = full?.getContext('2d')
      if (!full || !fctx) return null
      renderPixelFrame(fctx, visual, pose, 0, 0, false)
      const crop = document.createElement('canvas')
      crop.width = 192
      crop.height = 192
      const cctx = crop.getContext('2d')
      if (cctx) {
        cctx.imageSmoothingEnabled = false
        cctx.drawImage(full, 56, 24, 272, 272, 0, 0, 192, 192)
      }
      return crop
    }
    renderPixelFrame(ctx, visual, pose, 0, 0, false)
  } else if (visual.kind === 'blocky-3d') {
    if (avatar) {
      const full = getSharedCanvas(320, 400)
      const fctx = full?.getContext('2d')
      if (!full || !fctx) return null
      renderBlockyPortrait(fctx, 320, 400, visual)
      const crop = document.createElement('canvas')
      crop.width = 192
      crop.height = 192
      crop.getContext('2d')?.drawImage(full, 54, 26, 212, 212, 0, 0, 192, 192)
      return crop
    }
    renderBlockyPortrait(ctx, w, h, visual)
  } else if (visual.kind === 'custom-2d') {
    renderCustomRigPortrait(ctx, w, h)
  }
  return canvas
}

function cacheKeyOf(visual: ActorVisual, pose: CastPose, avatar: boolean) {
  return `${avatar ? 'av' : 'cv'}:${pose}:${JSON.stringify(visual)}`
}

/** Synchronous cache lookup (never encodes PNG on main thread during React render). */
export function peekActorSnapshotUrl(
  visual: ActorVisual,
  options: { pose?: CastPose; avatar?: boolean } = {},
): string | null {
  if (visual.kind === 'portrait') return null
  const key = cacheKeyOf(visual, options.pose ?? 'neutral', options.avatar ?? false)
  const hit = cache.get(key)
  if (!hit) return null
  cache.delete(key)
  cache.set(key, hit)
  return hit
}

/**
 * Staff-SWE Non-Blocking Snapshot Queue:
 * Staggers uncached cards 1-per-idle-slice and uses off-main-thread `canvas.toBlob()` + `URL.createObjectURL`
 * so /episodes & /stories/:id render with ZERO Long Tasks even on cold load!
 */
export function requestActorSnapshotUrl(
  visual: ActorVisual,
  options: { pose?: CastPose; avatar?: boolean } = {},
): Promise<string | null> {
  if (visual.kind === 'portrait') return Promise.resolve(null)
  const pose = options.pose ?? 'neutral'
  const avatar = options.avatar ?? false
  const key = cacheKeyOf(visual, pose, avatar)
  const hit = peekActorSnapshotUrl(visual, options)
  if (hit) return Promise.resolve(hit)

  return new Promise((resolve) => {
    pendingQueue.push(() => {
      const again = cache.get(key)
      if (again) {
        resolve(again)
        return
      }
      const rendered = drawVisualToCanvas(visual, pose, avatar)
      if (!rendered) {
        resolve(null)
        return
      }
      if (typeof rendered.toBlob === 'function' && typeof URL.createObjectURL === 'function') {
        rendered.toBlob(
          (blob) => {
            if (!blob) {
              resolve(null)
              return
            }
            const url = URL.createObjectURL(blob)
            saveCache(key, url)
            resolve(url)
          },
          'image/webp',
          0.9,
        )
      } else {
        const url = rendered.toDataURL('image/png')
        saveCache(key, url)
        resolve(url)
      }
    })
    scheduleIdlePump()
  })
}

/** Synchronous helper retained for unit tests or immediate non-list exports. */
export function getActorSnapshotUrl(
  visual: ActorVisual,
  options: { pose?: CastPose; avatar?: boolean } = {},
): string | null {
  if (visual.kind === 'portrait') return null
  const pose = options.pose ?? 'neutral'
  const avatar = options.avatar ?? false
  const key = cacheKeyOf(visual, pose, avatar)
  const hit = peekActorSnapshotUrl(visual, options)
  if (hit) return hit
  const rendered = drawVisualToCanvas(visual, pose, avatar)
  if (!rendered) return null
  const url = rendered.toDataURL('image/png')
  saveCache(key, url)
  return url
}

function saveCache(key: string, url: string) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) {
      const oldestUrl = cache.get(oldestKey)
      cache.delete(oldestKey)
      if (oldestUrl?.startsWith('blob:') && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(oldestUrl)
      }
    }
  }
  cache.set(key, url)
}
