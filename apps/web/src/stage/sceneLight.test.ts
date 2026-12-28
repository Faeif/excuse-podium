import { expect, test } from 'vitest'
import { cellAt, lightOn } from './sceneLight.ts'

test('a thing in bright white light keeps its colours', () => {
  expect(lightOn([255, 255, 255])).toBe('#ffffff')
})

test('a thing in a blue night turns darker and bluer, but never black', () => {
  const [red = 0, green = 0, blue = 0] =
    lightOn([20, 30, 80])
      .match(/[0-9a-f]{2}/g)
      ?.map((pair) => Number.parseInt(pair, 16)) ?? []
  expect(blue).toBeGreaterThan(green)
  expect(green).toBeGreaterThan(red)
  expect(blue).toBeLessThan(255)
  expect(red).toBeGreaterThan(50)
})

test('light is read from around the middle of the thing, and stays inside the picture', () => {
  expect(cellAt(0, 0, 10)).toBe(0)
  expect(cellAt(100, 100, 3)).toBe(95)
  expect(cellAt(50, 100, 100)).toBe(4 * 12 + 6)
})
