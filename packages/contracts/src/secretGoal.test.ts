import { expect, test } from 'vitest'
import type { Player } from './player.ts'
import type { ScoreEntry } from './room.ts'
import { isGoalMet, secretGoalOf } from './secretGoal.ts'

const person = (id: string, seat: number, role: Player['role'] = 'defendant'): Player => ({
  id,
  seat,
  role,
  displayName: id,
  connected: true,
})
const score = (playerId: string, totalScore: number) => ({ playerId, totalScore }) as ScoreEntry
const players = [
  person('host', 0, 'host'),
  person('a', 1),
  person('b', 2),
  person('c', 3),
  person('w', 4, 'jury'),
]
const room = { code: 'ABCD', situationId: 's1', twistId: 't1', players, scores: [] }

test('everybody but the host has a goal, never about themselves', () => {
  expect(secretGoalOf(room, 'host')).toBeNull()
  for (const { id } of players.slice(1)) {
    const goal = secretGoalOf(room, id)
    expect(goal).not.toBeNull()
    if (goal && goal.kind !== 'close') expect(goal.target.id).not.toBe(id)
  }
})

test('one speaker alone gets no goal', () => {
  expect(secretGoalOf({ ...room, players: players.slice(0, 2) }, 'a')).toBeNull()
})

test('a goal survives somebody else coming or going', () => {
  for (let round = 0; round < 40; round++) {
    const before = secretGoalOf({ ...room, situationId: `s${round}` }, 'a')
    const others = [...players, person('late', 5, 'jury')]
    expect(secretGoalOf({ ...room, situationId: `s${round}`, players: others }, 'a')).toEqual(
      before,
    )
  }
})

test('rounds bring different goals, and only speakers are told to outscore somebody', () => {
  const kinds = (id: string) =>
    new Set(
      Array.from(
        { length: 80 },
        (_, i) => secretGoalOf({ ...room, situationId: `s${i}` }, id)?.kind,
      ),
    )
  expect(kinds('a')).toEqual(new Set(['beat', 'crown', 'sink', 'close']))
  expect(kinds('w')).toEqual(new Set(['crown', 'sink', 'close']))
})

test('goals are judged by the final scores', () => {
  const [, a, b, c] = players as [Player, Player, Player, Player]
  const done = { ...room, scores: [score('a', 500), score('b', 900), score('c', 300)] }
  expect(isGoalMet(done, 'a', { kind: 'crown', target: b })).toBe(true)
  expect(isGoalMet(done, 'a', { kind: 'crown', target: c })).toBe(false)
  expect(isGoalMet(done, 'b', { kind: 'sink', target: c })).toBe(true)
  expect(isGoalMet(done, 'c', { kind: 'beat', target: a })).toBe(false)
  expect(isGoalMet(done, 'b', { kind: 'beat', target: a })).toBe(true)
  expect(isGoalMet(done, 'a', { kind: 'close' })).toBe(false)
  expect(isGoalMet({ ...room, scores: [score('a', 500)] }, 'a', { kind: 'close' })).toBe(false)
})
