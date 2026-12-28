import { type StagedMove, Staging } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { MOVE_SET_IDS, moveFrom, moveOf, stepsOf } from './moveSets.ts'
import { framesIn, keysAlong, moveAt, putKey, retime, standingAt, thinOut } from './moves.ts'

const key = (at: number, x: number, more = {}) => ({ at, x, y: 0, size: 100, tilt: 0, ...more })
const walk: StagedMove = { who: 'mom', keys: [key(0, -100), key(0.5, 0), key(1, 100)] }

describe('a move along its keys', () => {
  test('every key is hit exactly, and before and after them nothing moves', () => {
    expect([0, 0.5, 1].map((at) => moveAt(walk, at).x)).toEqual([-100, 0, 100])
    const late = { ...walk, keys: walk.keys.slice(1, 2) }
    expect([0, 1].map((at) => moveAt(late, at).x)).toEqual([0, 0])
  })

  test('it only ever goes towards the next key, and rests where two keys are the same', () => {
    const rest = { ...walk, keys: [key(0, 0), key(0.3, 80), key(0.6, 80), key(1, -20)] }
    const path = Array.from({ length: 101 }, (_, i) => moveAt(rest, i / 100).x)
    expect(Math.max(...path)).toBeLessThanOrEqual(80.001)
    expect(path.slice(31, 60).every((x) => Math.abs(x - 80) < 0.001)).toBe(true)
  })

  test('jerky moves hold each key until the next', () => {
    expect(moveAt({ ...walk, jerky: true }, 0.49).x).toBe(-100)
    expect(moveAt({ ...walk, jerky: true }, 0.5).x).toBe(0)
  })

  test('a face stays until a later key changes it', () => {
    const angry = { ...walk, keys: [key(0, 0), key(0.4, 0, { pose: 'shocked-rage' }), key(1, 0)] }
    expect(moveAt(angry as StagedMove, 0.2).pose).toBeUndefined()
    expect(moveAt(angry as StagedMove, 0.9).pose).toBe('shocked-rage')
  })
})

describe('writing keys', () => {
  test('one frame holds one key, and there is an end to how many fit', () => {
    const frames = framesIn(3000)
    const at = { x: 5, y: 0, size: 100, tilt: 0 }
    expect(putKey(walk, 0.503, at, frames).keys.map(({ x }) => x)).toEqual([-100, 5, 100])
    expect(putKey(walk, 0.25, at, frames).keys).toHaveLength(4)
    const full = { ...walk, keys: Array.from({ length: 24 }, (_, i) => key(i / 36, i)) }
    expect(putKey(full, 1, at, 36)).toBe(full)
  })

  test('a dragged path keeps its corners and loses the rest', () => {
    const samples = Array.from({ length: 200 }, (_, i) => ({
      at: i / 199,
      x: i < 100 ? i : 199 - i,
      y: 0,
    }))
    const kept = thinOut(samples)
    expect(kept.length).toBeLessThanOrEqual(5)
    expect(Math.max(...kept.map(({ x }) => x))).toBe(99)
    const scribble = samples.map((sample, i) => ({ ...sample, y: (i % 7) * 10 }))
    expect(thinOut(scribble)).toHaveLength(24)
  })

  test('a key moves in time and takes the place of the one it lands on', () => {
    expect(retime(walk, 18, 9, 36).keys.map(({ at, x }) => [at, x])).toEqual([
      [0, -100],
      [0.25, 0],
      [1, 100],
    ])
    expect(retime(walk, 18, 36, 36).keys.map(({ x }) => x)).toEqual([-100, 0])
    expect(retime(walk, 5, 9, 36)).toBe(walk)
  })

  test('a kept move is the same for somebody who stands elsewhere, at another size', () => {
    const [mom, cat] = [
      { x: -20, y: 0, size: 80, tilt: 0 },
      { x: 40, y: 0, size: 120, tilt: 0 },
    ]
    const made: StagedMove = {
      who: 'mom',
      keys: [key(0, -20, { size: 80 }), key(1, 10, { size: 160, pose: 'shocked-rage' })],
    }
    const steps = stepsOf(made, mom)
    expect(moveOf({ steps, jerky: false }, { who: 'mom', stands: mom, frames: 36 })).toEqual(made)
    const { keys } = moveOf({ steps, jerky: true }, { who: 'cat', stands: cat, frames: 36 })
    expect(keys.map(({ x, size }) => [x, size])).toEqual([
      [40, 120],
      [70, 240],
    ])
  })

  test('whatever is dragged or chosen ready-made can be kept in a story', () => {
    const far = Array.from({ length: 50 }, (_, i) => ({ at: i / 49, x: i * 9.123, y: -i * 7 }))
    const keys = keysAlong(far, { x: 0, y: 0, size: 100, tilt: 0 })
    expect(Staging.safeParse({ moves: [{ who: 'mom', keys }] }).success).toBe(true)
    const stands = standingAt('mom', [{ id: 'mom' }, { id: 'cat' }], 'cat')
    expect(stands).toEqual({ x: -26, y: 0, size: 86, tilt: 0 })
    for (const id of MOVE_SET_IDS) {
      const moves = [moveFrom(id, { who: 'mom', stands, frames: 36 })]
      expect(Staging.safeParse({ moves }).success, id).toBe(true)
    }
  })
})
