import { describe, expect, test } from 'vitest'
import { stageSpecs } from '../content.ts'
import { blockScene } from './blocking.ts'
import { resolveStageBackground } from './ShowtimeStage.tsx'

const byId = (ids: string[], speaker: string | null) =>
  Object.fromEntries(blockScene(ids, speaker).map((mark) => [mark.id, mark]))

describe('blocking a scene', () => {
  test('a lone character stands in the centre at full size', () => {
    expect(byId(['a'], 'a').a).toMatchObject({ x: 0, scale: 1, front: true })
  })

  test('two characters face each other and the speaker comes forward', () => {
    const { a, b } = byId(['a', 'b'], 'b')
    expect(a?.x).toBeLessThan(0)
    expect(b?.x).toBeGreaterThan(0)
    expect(b?.front).toBe(true)
    expect(a?.scale).toBeLessThan(b?.scale ?? 0)
  })

  test('in a group the speaker takes the centre and the rest stand behind', () => {
    const { a, b, c } = byId(['a', 'b', 'c'], 'b')
    expect(b).toMatchObject({ x: 0, front: true })
    expect([a?.front, c?.front]).toEqual([false, false])
    expect(Math.sign(a?.x ?? 0)).toBe(-Math.sign(c?.x ?? 0))
  })

  test('nobody in the largest cast hides behind another', () => {
    const places = blockScene(['a', 'b', 'c', 'd', 'e', 'f'], 'a').map(({ x }) => x)
    expect(new Set(places).size).toBe(6)
  })

  test('when nobody is speaking no one is pushed into the background', () => {
    expect(blockScene(['a', 'b'], null).every((mark) => mark.front)).toBe(true)
  })
})

test('every stage shows its own scenery behind the verdict', () => {
  for (const spec of stageSpecs) expect(resolveStageBackground(spec.id)).toBeTruthy()
})
