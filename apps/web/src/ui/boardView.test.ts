import { expect, test } from 'vitest'
import { firstLook, fitAll, LARGEST, reveal, SMALLEST, zoomAt } from './boardView.ts'

const screen = { width: 800, height: 400 }
const onBoard = (view: { x: number; scale: number }, x: number) => (x - view.x) / view.scale

test('zooming keeps the spot under the pointer where it is', () => {
  const view = { x: 30, y: -50, scale: 0.8 }
  const next = zoomAt(view, 1.5, { x: 200, y: 100 })
  expect(next.scale).toBeCloseTo(1.2)
  expect(onBoard(next, 200)).toBeCloseTo(onBoard(view, 200))
})

test('zooming stops at both ends without drifting away', () => {
  const near = { x: 10, y: 10, scale: LARGEST }
  expect(zoomAt(near, 2, { x: 300, y: 90 })).toEqual(near)
  expect(zoomAt({ ...near, scale: SMALLEST }, 0.5, { x: 300, y: 90 }).scale).toBe(SMALLEST)
})

test('fitting shows a large board whole and leaves a small one at its size', () => {
  const large = fitAll({ width: 4000, height: 400 }, screen)
  expect(large.x).toBeGreaterThan(0)
  expect(large.x + 4000 * large.scale).toBeLessThan(screen.width)
  expect(fitAll({ width: 200, height: 100 }, screen)).toEqual({ scale: 1, x: 300, y: 150 })
})

test('a card outside comes into sight, one that is seen stays put', () => {
  const view = { x: 0, y: 0, scale: 1 }
  expect(reveal(view, { x: 100, y: 100, width: 100, height: 100 }, screen)).toEqual(view)
  expect(reveal(view, { x: 900, y: 100, width: 100, height: 100 }, screen).x).toBe(-224)
  expect(reveal(view, { x: -50, y: 100, width: 100, height: 100 }, screen).x).toBe(74)
})

test('a board too large to read whole opens at its start instead', () => {
  const view = firstLook({ width: 4000, height: 400 }, screen)
  expect([view.scale > 0.6, view.x > 0, view.x < 50]).toEqual([true, true, true])
  expect(firstLook({ width: 400, height: 200 }, screen).scale).toBe(1)
})
