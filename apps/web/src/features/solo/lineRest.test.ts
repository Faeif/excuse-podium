import type { SoloBeat } from '@ep/contracts'
import { expect, test } from 'vitest'
import { overlapOf, restAfterVoice } from './lineRest.ts'

const line = (say: string, more: Partial<SoloBeat> = {}): SoloBeat => ({
  who: 'mae',
  say,
  place: { name: 'kitchen', backdrop: 'backdrop.dorm-kitchen' },
  ...more,
})
const other = line('ไม่รู้', { who: 'cat' })

test('people answer a question faster than they go on themselves', () => {
  expect(restAfterVoice(line('ใครกิน?'), other)).toBeLessThan(
    restAfterVoice(line('ใครกิน?'), line('ตอบมา')),
  )
})

test('a trailing thought and a joke get their moment', () => {
  const usual = restAfterVoice(line('เค้กหาย'), other)
  expect(restAfterVoice(line('เค้กมัน...'), other)).toBeGreaterThan(usual)
  expect(restAfterVoice(line('เค้กหาย'), line('...แมวเปิดตู้เย็น'))).toBeGreaterThan(usual)
})

test('what the creator chose wins, and a cut-off line is talked over', () => {
  expect(restAfterVoice(line('เค้ก...', { stage: { voice: { gap: 'quick' } } }), other)).toBe(100)
  expect(overlapOf(line('ก็แมวมัน—'))).toBeGreaterThan(0)
  expect(overlapOf(line('ก็แมว', { stage: { voice: { gap: 'none' } } }))).toBeGreaterThan(0)
  expect(overlapOf(line('ก็แมว'))).toBe(0)
})
