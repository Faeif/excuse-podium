import { describe, expect, test } from 'vitest'
import { partsOf, unquote } from './spokenLine.ts'

describe('what is said and what is done', () => {
  test('keeps both, in the order they come', () => {
    expect(partsOf('(กระซิบ) มานี่ (หันหลัง) เร็ว')).toEqual([
      { kind: 'done', text: 'กระซิบ', at: 0 },
      { kind: 'said', text: ' มานี่ ', at: 8 },
      { kind: 'done', text: 'หันหลัง', at: 15 },
      { kind: 'said', text: ' เร็ว', at: 24 },
    ])
    expect(partsOf('*sighs*').map(({ kind }) => kind)).toEqual(['done'])
  })

  test('takes quoted words out of narration', () => {
    expect(unquote('Yoko cuts in. "It is dumb and it works." A loud slurp.', 'Yoko')).toBe(
      '(Yoko cuts in.) It is dumb and it works. (A loud slurp.)',
    )
  })

  test('leaves a line alone in which somebody quotes another', () => {
    expect(unquote('You said "I was asleep" twice.', 'Yoko')).toBeNull()
    expect(unquote('"Come here right now."', 'Yoko')).toBeNull()
  })
})
