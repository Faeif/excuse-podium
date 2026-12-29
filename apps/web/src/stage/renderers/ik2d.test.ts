import { describe, expect, it } from 'vitest'
import { solveIK2 } from './ik2d.ts'

describe('2-bone analytical IK solver (Stickman2DRenderer)', () => {
  it('places the elbow at exact upperLen from root and lowerLen from reachable target', () => {
    const root = { x: 0, y: 0 }
    const target = { x: 60, y: 0 }
    const upper = 50
    const lower = 50
    const elbow = solveIK2(root, target, upper, lower, 1)
    expect(Math.hypot(elbow.x - root.x, elbow.y - root.y)).toBeCloseTo(upper, 3)
    expect(Math.hypot(target.x - elbow.x, target.y - elbow.y)).toBeCloseTo(lower, 3)
    expect(elbow.y).toBeGreaterThan(0)
  })

  it('clamps gracefully when target is beyond reach without returning NaN', () => {
    const elbow = solveIK2({ x: 10, y: 20 }, { x: 500, y: 20 }, 40, 40, -1)
    expect(Number.isFinite(elbow.x)).toBe(true)
    expect(Number.isFinite(elbow.y)).toBe(true)
    expect(Math.hypot(elbow.x - 10, elbow.y - 20)).toBeCloseTo(40, 2)
  })
})
