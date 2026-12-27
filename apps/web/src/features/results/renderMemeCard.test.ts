import { describe, expect, test } from 'vitest'
import { wrapPosterLines } from './renderMemeCard.ts'

const monoCtx = {
  measureText: (text: string) => ({ width: text.length * 10 }) as TextMetrics,
}

describe('wrapPosterLines', () => {
  test('wraps English sentences cleanly at word boundaries', () => {
    const lines = wrapPosterLines(monoCtx, 'The dog ate my homework before class started', 180, 3)
    expect(lines).toEqual(['The dog ate my', 'homework before', 'class started'])
  })

  test('wraps continuous Thai strings without dropping text and adds ellipsis when exceeding maxLines', () => {
    const lines = wrapPosterLines(
      monoCtx,
      'เมื่อเช้าฝนตกหนักมากจนรถติดอยู่หน้าตึกคณะเป็นชั่วโมงเลยครับอาจารย์',
      150,
      2,
    )
    expect(lines).toHaveLength(2)
    expect(lines[1]?.endsWith('…')).toBe(true)
  })
})
