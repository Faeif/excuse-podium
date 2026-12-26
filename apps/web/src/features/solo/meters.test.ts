import { METER_LOOKS } from '@ep/contracts'
import { expect, test } from 'vitest'
import { justReached, LOOKS, standingOf } from './meters.ts'

test('a meter says how far it is from its flag', () => {
  expect(standingOf({ value: 45, goal: 80 })).toEqual({ key: 'left', left: 35 })
  expect(standingOf({ value: 10, goal: 80 })).toEqual({ key: 'low', left: 70 })
  expect(standingOf({ value: 80, goal: 80 })).toEqual({ key: 'reached', left: 0 })
})

test('the flag is celebrated once, by the answer that got there', () => {
  const meter = { label: 'ใจแม่', goal: 80 }
  expect(justReached({ ...meter, value: 85, change: 10 })).toBe(true)
  expect(justReached({ ...meter, value: 95, change: 10 })).toBe(false)
  expect(justReached({ ...meter, value: 70, change: 10 })).toBe(false)
})

test('every picture is a different one', () => {
  expect(new Set(METER_LOOKS.map((look) => LOOKS[look])).size).toBe(METER_LOOKS.length)
})
