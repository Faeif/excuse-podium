import { readFileSync } from 'node:fs'
import { type Player, RoomSnapshot } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { rotateSpeakers } from './speakers.ts'

const fixture = RoomSnapshot.parse(
  JSON.parse(
    readFileSync(
      new URL('../../../../packages/contracts/fixtures/room-snapshot.valid.json', import.meta.url),
      'utf8',
    ),
  ),
)

const host: Player = { id: 'host', seat: 0, role: 'host', displayName: 'Host', connected: true }
const guest = (n: number, overrides: Partial<Player> = {}): Player => ({
  id: `p${n}`,
  seat: n,
  role: n <= 3 ? 'defendant' : 'jury',
  displayName: `P${n}`,
  connected: true,
  wantsStage: true,
  ...overrides,
})
const rotate = (players: Player[]) =>
  rotateSpeakers({ ...fixture, players, rules: { ...fixture.rules, defendantsPerRound: 3 } })
const onStage = (players: Player[]) =>
  players.filter((p) => p.role === 'defendant').map((p) => p.id)

describe('speaker rotation', () => {
  test('nine players all speak within three rounds and never share a seat', () => {
    const first = [host, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => guest(n))]
    const second = rotate(first)
    const third = rotate(second)

    expect(onStage(second)).toEqual(['p4', 'p5', 'p6'])
    expect(onStage(third)).toEqual(['p7', 'p8', 'p9'])
    expect(onStage(rotate(third))).toEqual(['p1', 'p2', 'p3'])
    for (const round of [second, third]) {
      expect(new Set(round.map((p) => p.seat)).size).toBe(10)
      expect(round.filter((p) => p.role === 'defendant').every((p) => p.seat <= 3)).toBe(true)
    }
  })

  test('with four players a different one sits out each round', () => {
    let players = [1, 2, 3, 4].map((n) => guest(n))
    const satOut = [1, 2, 3, 4].map(() => {
      const resting = players.find((p) => p.role === 'jury')?.id
      players = rotate(players)
      return resting
    })
    expect(new Set(satOut).size).toBe(4)
  })

  test('people who chose the audience or left are never put on stage', () => {
    const players = [
      guest(1),
      guest(2),
      guest(3),
      guest(4, { wantsStage: false }),
      guest(5, { connected: false }),
    ]
    expect(rotate(players)).toEqual(players)
  })

  test('an open or abandoned seat is filled before anyone has to step down', () => {
    expect(onStage(rotate([guest(1), guest(2), guest(4)]))).toEqual(['p1', 'p2', 'p4'])
    const abandoned = [guest(1), guest(2, { connected: false }), guest(3), guest(4)]
    expect(onStage(rotate(abandoned))).toEqual(['p1', 'p3', 'p4'])
  })
})
