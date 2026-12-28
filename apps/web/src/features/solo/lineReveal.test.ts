import { describe, expect, test } from 'vitest'
import { letterTimes, restTime, splitLetters } from './lineReveal.ts'

describe('how a line comes up', () => {
  test('keeps Thai vowels and tone marks with their letter', () => {
    expect(splitLetters('ที่นี่')).toEqual(['ที่', 'นี่'])
  })

  test('takes a breath after the dots, not between them', () => {
    const [, second, third, after] = letterTimes('ก...ข', 'normal').slice(1) as number[]
    const [first] = letterTimes('ก...ข', 'normal').slice(1) as number[]
    expect((second as number) - (first as number)).toBeLessThan(50)
    expect((after as number) - (third as number)).toBeGreaterThan(300)
  })

  test('is quicker when asked, and all there at once on instant', () => {
    const last = (speed: 'slow' | 'normal' | 'fast' | 'instant') =>
      letterTimes('แม่ถามว่าใครกินเค้ก', speed).at(-1) as number
    expect(last('slow')).toBeGreaterThan(last('normal'))
    expect(last('normal')).toBeGreaterThan(last('fast'))
    expect(last('instant')).toBe(0)
  })

  test('leaves longer lines up for longer', () => {
    expect(restTime('หือ')).toBe(1000)
    expect(restTime('ก'.repeat(100))).toBe(2800)
  })
})
