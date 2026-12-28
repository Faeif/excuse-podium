import type { SoloTurnResponse } from '@ep/contracts'
import { expect, test } from 'vitest'
import { linesSoFar, metSoFar, onStage } from './useSoloGame.ts'

const platform = { name: 'Platform', backdrop: 'backdrop.misty-pier' }
const train = { name: 'Train', backdrop: 'backdrop.night-train' }
const turn = {
  cast: ['conductor', 'friend', 'ghost'].map((id) => ({ id, name: id, portrait: 'avatar.f1' })),
  beats: [
    { say: 'Night.', place: train },
    { who: 'conductor', say: 'Tickets.', place: train },
    { who: 'friend', say: 'Asleep.', place: train },
    { say: 'Fog.', place: platform },
    { say: 'He steps out.', place: platform, stage: { moves: [{ who: 'conductor', keys: [] }] } },
    { who: 'ghost', say: 'You came.', place: platform },
  ],
} as unknown as SoloTurnResponse
const namesOn = (lines: ReturnType<typeof linesSoFar>) => onStage(lines).map(({ id }) => id)
const at = (beat: number) => namesOn(linesSoFar(turn, beat, []))

test('people are on stage from their entrance until the place changes', () => {
  expect([0, 1, 2, 3, 4, 5].map(at)).toEqual([
    [],
    ['conductor'],
    ['conductor', 'friend'],
    [],
    ['conductor'],
    ['conductor', 'ghost'],
  ])
})

test('an answer does not send anybody away', () => {
  const before = linesSoFar(turn, 2, [])
  const reply = { ...turn, beats: [{ who: 'you', say: 'Me?', place: train }] } as SoloTurnResponse
  expect(namesOn(linesSoFar(reply, 0, before))).toEqual(['conductor', 'friend'])
})

test('nobody can be texted before they have been met', () => {
  const game = { status: 'playing', turn, past: [], sending: 'no', newEnding: false } as const
  expect([...metSoFar({ ...game, beat: 4, past: [], met: ['friend'] })]).toEqual([
    'friend',
    'conductor',
  ])
})
