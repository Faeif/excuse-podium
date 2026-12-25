import type { SoloBeat } from '@ep/contracts'
import { expect, test } from 'vitest'
import { heardFrom } from './heardFrom.ts'

const people = (...ids: string[]) => ({
  cast: ids.map((id) => ({ id, name: id, portrait: 'character.monk' })),
})
const line = (who: string) => ({ who, say: 'x', place: { backdrop: '' } }) as unknown as SoloBeat

test('two people are heard from the side each stands on', () => {
  const [left, right] = ['a', 'b'].map((who) => heardFrom(people('a', 'b'), line(who)).pan)

  expect(left).toBeLessThan(0)
  expect(right).toBe(-(left ?? 0))
})

test('in a larger cast whoever speaks steps to the middle and is heard there', () => {
  for (const who of ['a', 'b', 'c'])
    expect(heardFrom(people('a', 'b', 'c'), line(who)).pan).toBeCloseTo(0)
})

test('the storyteller is heard from the middle', () => {
  expect(heardFrom(people('a', 'b'), line('narrator')).pan).toBe(0)
})
