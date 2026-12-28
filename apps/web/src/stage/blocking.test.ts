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

  test('in a group the speaker steps forward from their own side and nobody changes sides', () => {
    const [first, second] = [byId(['a', 'b', 'c'], 'a'), byId(['a', 'b', 'c'], 'b')]
    expect(second.b).toMatchObject({ front: true, scale: 1 })
    expect(Math.abs(second.b?.x ?? 99)).toBeLessThan(Math.abs(first.b?.x ?? 0))
    for (const id of ['a', 'b'])
      expect(Math.sign(first[id]?.x ?? 0)).toBe(Math.sign(second[id]?.x ?? 0))
  })

  test('whoever the story put somewhere speaks from there, and the rest make room', () => {
    const spots = { boss: 'back', mom: 'left' } as const
    const marks = blockScene(['son', 'boss', 'mom'], 'boss', spots)
    const [son, boss, mom] = marks
    expect(boss).toMatchObject({ row: 'back', front: true })
    expect(mom?.x).toBeLessThan(0)
    expect(son?.x).toBeGreaterThan(0)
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
