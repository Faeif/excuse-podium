export interface Vec2 {
  x: number
  y: number
}

/**
 * Pure analytical 2-bone inverse kinematics solver (law of cosines).
 * Returns the intermediate joint position (elbow or knee) given root, target, bone lengths, and bend direction.
 */
export function solveIK2(
  root: Vec2,
  target: Vec2,
  upperLen: number,
  lowerLen: number,
  bend: 1 | -1 = 1,
): Vec2 {
  const dx = target.x - root.x
  const dy = target.y - root.y
  const rawDist = Math.hypot(dx, dy)
  const minDist = Math.max(0.001, Math.abs(upperLen - lowerLen) + 0.001)
  const maxDist = Math.max(minDist, upperLen + lowerLen - 0.001)
  const dist = Math.max(minDist, Math.min(maxDist, rawDist))
  const baseAngle = Math.atan2(dy, dx)
  const cosAngle = (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist)
  const clampedCos = Math.max(-1, Math.min(1, cosAngle))
  const elbowAngle = baseAngle + bend * Math.acos(clampedCos)
  return {
    x: root.x + Math.cos(elbowAngle) * upperLen,
    y: root.y + Math.sin(elbowAngle) * upperLen,
  }
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

/** Draws a smooth rounded limb segment (optional sketch jitter for comic/chalk styles). */
export function drawLimb(
  ctx: CanvasRenderingContext2D,
  a: Vec2,
  b: Vec2,
  width: number,
  sketchJitter = 0,
): void {
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  if (sketchJitter > 0) {
    const mx = (a.x + b.x) / 2 + sketchJitter
    const my = (a.y + b.y) / 2 - sketchJitter * 0.6
    ctx.quadraticCurveTo(mx, my, b.x, b.y)
  } else {
    ctx.lineTo(b.x, b.y)
  }
  ctx.stroke()
}
