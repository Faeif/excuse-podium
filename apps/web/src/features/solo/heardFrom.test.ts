import type { SoloBeat } from '@ep/contracts'
import { expect, test } from 'vitest'
import { heardFrom } from './heardFrom.ts'

const people = (...ids: string[]) => ids.map((id) => ({ id }))
const line = (who: string) => ({ who, say: 'x', place: { backdrop: '' } }) as unknown as SoloBeat

test('two people are heard from the side each stands on', () => {
  const [left, right] = ['a', 'b'].map((who) => heardFrom(people('a', 'b'), line(who)).pan)

  expect(left).toBeLessThan(0)
  expect(right).toBe(-(left ?? 0))
})

test('a voice comes from where the story put its owner', () => {
  const far = [{ id: 'a', spot: 'far-right' as const }, { id: 'b' }]
  expect(heardFrom(far, line('a')).pan).toBeGreaterThan(heardFrom(people('b', 'a'), line('a')).pan)
})

test('the storyteller is heard from the middle', () => {
  expect(heardFrom(people('a', 'b'), line('narrator')).pan).toBe(0)
})
