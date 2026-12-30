/**
 * Single Shared Stage Frame Clock + EWMA Adaptive Frame-Budget Governor (Staff-SWE Game Loop).
 *
 * Instead of spawning N independent requestAnimationFrame loops (one per actor + 3D + effects),
 * every animated stage renderer subscribes here:
 *   - 1 shared rAF loop drives all renderers in lockstep
 *   - 1 global visibilitychange listener pauses everything when the tab is hidden
 *   - EWMA frame-time governor automatically scales quality tiers (high -> medium -> battery)
 *     if total JS render work exceeds 12ms for sustained frames (protecting older phones & heavy UGC maps).
 */

export type QualityTier = 'high' | 'medium' | 'battery'
export type FrameCallback = (now: number, dtMs: number, tier: QualityTier) => void

interface Subscriber {
  cb: FrameCallback
  targetFps: number
  lastRun: number
}

const subscribers = new Set<Subscriber>()
let rafId = 0
let lastTick = 0
let ewmaWorkMs = 2
let slowStreak = 0
let fastStreak = 0
let currentTier: QualityTier = 'high'
let listeningVisibility = false

function tierFpsCap(tier: QualityTier): number {
  if (tier === 'high') return 60
  if (tier === 'medium') return 30
  return 15
}

function tick(now: number) {
  if (subscribers.size === 0) {
    rafId = 0
    return
  }
  rafId = requestAnimationFrame(tick)
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    lastTick = now
    return
  }
  const dtMs = lastTick > 0 ? Math.min(100, now - lastTick) : 16.6
  lastTick = now

  const workStart = performance.now()
  const cap = tierFpsCap(currentTier)
  for (const sub of subscribers) {
    const fps = Math.min(sub.targetFps, cap)
    const interval = fps >= 60 ? 0 : 1000 / fps
    if (interval > 0 && now - sub.lastRun < interval - 1.5) continue
    sub.lastRun = now
    try {
      sub.cb(now, dtMs, currentTier)
    } catch {
      // Never let one failing renderer crash sibling actors on stage.
    }
  }
  const workMs = performance.now() - workStart
  ewmaWorkMs = ewmaWorkMs * 0.88 + workMs * 0.12

  if (ewmaWorkMs > 12) {
    slowStreak += 1
    fastStreak = 0
    if (slowStreak >= 18) {
      slowStreak = 0
      if (currentTier === 'high') currentTier = 'medium'
      else if (currentTier === 'medium') currentTier = 'battery'
    }
  } else if (ewmaWorkMs < 5) {
    fastStreak += 1
    slowStreak = 0
    if (fastStreak >= 90) {
      fastStreak = 0
      if (currentTier === 'battery') currentTier = 'medium'
      else if (currentTier === 'medium') currentTier = 'high'
    }
  }
}

function onVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    lastTick = performance.now()
  }
}

export function subscribeStageFrame(
  cb: FrameCallback,
  options: { targetFps?: number } = {},
): () => void {
  const sub: Subscriber = {
    cb,
    targetFps: options.targetFps ?? 60,
    lastRun: 0,
  }
  subscribers.add(sub)
  if (!listeningVisibility && typeof document !== 'undefined') {
    listeningVisibility = true
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
  if (!rafId && typeof requestAnimationFrame !== 'undefined') {
    lastTick = performance.now()
    rafId = requestAnimationFrame(tick)
  }
  return () => {
    subscribers.delete(sub)
    if (subscribers.size === 0 && rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }
}

export function getStageQualityTier(): QualityTier {
  return currentTier
}
