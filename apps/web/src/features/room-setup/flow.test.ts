import { expect, test } from 'vitest'
import { moveStep, toggleStep } from './flow.ts'

test('a step moves one place and stops at the edges', () => {
  expect(moveStep(['SABOTAGE', 'PREP', 'TWIST'], 'TWIST', -1)).toEqual([
    'SABOTAGE',
    'TWIST',
    'PREP',
  ])
  expect(moveStep(['SABOTAGE', 'PREP'], 'SABOTAGE', -1)).toEqual(['SABOTAGE', 'PREP'])
  expect(moveStep(['SABOTAGE', 'PREP'], 'PREP', 1)).toEqual(['SABOTAGE', 'PREP'])
})

test('a removed step comes back at the end, and the last step cannot be removed', () => {
  const without = toggleStep(['SABOTAGE', 'PREP'], 'SABOTAGE')
  expect(without).toEqual(['PREP'])
  expect(toggleStep(without, 'SABOTAGE')).toEqual(['PREP', 'SABOTAGE'])
  expect(toggleStep(['PREP'], 'PREP')).toEqual(['PREP'])
})
