import { describe, expect, test } from 'vitest'
import { partsOf } from './parts.ts'

const item = (id: string, after?: string, number = 2) => ({
  id,
  titleTh: `ไทย ${id}`,
  titleEn: id,
  ...(after && { part: { number, after, titleTh: `ไทย ${after}`, titleEn: after } }),
})
const items = [
  item('three', 'two', 3),
  item('alone'),
  item('two', 'one'),
  item('one'),
  item('b', 'stage'),
]
const ids = (id: string) => partsOf(items, id).map((part) => `${part.number} ${part.id}`)

describe('the parts of a story', () => {
  test('are the same from wherever one looks', () => {
    for (const id of ['one', 'two', 'three']) expect(ids(id)).toEqual(['1 one', '2 two', '3 three'])
  })
  test('may begin with a main stage, which the catalogue does not have', () => {
    expect(ids('b')).toEqual(['1 stage', '2 b'])
    expect(ids('stage')).toEqual(['1 stage', '2 b'])
  })
  test('a story of its own has none', () => {
    expect(ids('alone')).toEqual([])
  })
})
