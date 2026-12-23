import { describe, expect, it } from 'vitest'
import {
  computeJuryStandings,
  computeRunoffDecision,
  PredictRequest,
  ReactionRequest,
  VoteRequest,
} from './votes.ts'

describe('vote contracts', () => {
  it('validates predict, vote, and reaction payloads strictly', () => {
    expect(PredictRequest.parse({ targetSeat: 1 })).toEqual({ targetSeat: 1 })
    expect(PredictRequest.safeParse({ targetSeat: 0 }).success).toBe(false)
    expect(PredictRequest.safeParse({ targetSeat: 1, extra: true }).success).toBe(false)

    expect(VoteRequest.parse({ seat: 2, choice: 'cap' })).toEqual({ seat: 2, choice: 'cap' })
    expect(VoteRequest.safeParse({ seat: 2, choice: 'maybe' }).success).toBe(false)

    expect(ReactionRequest.parse({ stickerId: 'sticker.fire' })).toEqual({
      stickerId: 'sticker.fire',
      count: 1,
    })
    expect(ReactionRequest.safeParse({ stickerId: 'sticker.unknown', count: 1 }).success).toBe(
      false,
    )
    expect(ReactionRequest.safeParse({ stickerId: 'sticker.cross', count: 11 }).success).toBe(false)
  })

  it('triggers runoff only when the top two gap is strictly below threshold', () => {
    expect(
      computeRunoffDecision(
        [
          { seat: 1, score: 700 },
          { seat: 2, score: 671 },
          { seat: 3, score: 500 },
        ],
        30,
      ),
    ).toEqual({
      needsRunoff: true,
      gap: 29,
      threshold: 30,
      finalistSeats: [1, 2],
    })

    expect(
      computeRunoffDecision(
        [
          { seat: 1, score: 700 },
          { seat: 2, score: 670 },
        ],
        30,
      ),
    ).toEqual({
      needsRunoff: false,
      gap: 30,
      threshold: 30,
      finalistSeats: [1, 2],
    })

    // Also respects small thresholds (e.g. 3) dynamically
    expect(
      computeRunoffDecision(
        [
          { seat: 2, score: 10 },
          { seat: 1, score: 8 },
        ],
        3,
      ).needsRunoff,
    ).toBe(true)

    expect(computeRunoffDecision([{ seat: 1, score: 100 }], 30).needsRunoff).toBe(false)
  })

  it('ranks jurors by prediction bonus plus snipe bonus with competition ties', () => {
    const standings = computeJuryStandings({
      jurors: [
        { playerId: 'j1', displayName: 'ปาล์ม' },
        { playerId: 'j2', displayName: 'นัท' },
        { playerId: 'j3', displayName: 'กวาง' },
      ],
      predictions: { j1: 1, j2: 2, j3: 1 },
      winnerSeat: 1,
      snipesByPlayerId: {
        j2: [{ bonusPoints: 200 }, { bonusPoints: 200 }],
        j3: [{ bonusPoints: 200 }],
      },
      predictCorrectBonus: 300,
      juryTop: [],
    })

    expect(standings.map((s) => [s.playerId, s.totalBonus, s.rank])).toEqual([
      ['j3', 500, 1],
      ['j2', 400, 2],
      ['j1', 300, 3],
    ])
  })

  it('awards tied scoring jurors the configured rank bonus only after the result', () => {
    const input = {
      jurors: ['a', 'b', 'c', 'd', 'e'].map((playerId) => ({ playerId, displayName: playerId })),
      predictions: { a: 1, b: 1 },
      winnerSeat: 1,
      snipesByPlayerId: { c: [{ bonusPoints: 100 }], d: [{ bonusPoints: 50 }] },
      predictCorrectBonus: 300,
      juryTop: [30, 20, 10],
    }
    const standings = computeJuryStandings(input)
    expect(standings.map((row) => [row.rank, row.rankBonus, row.totalBonus])).toEqual([
      [1, 30, 330],
      [1, 30, 330],
      [3, 10, 110],
      [4, 0, 50],
      [5, 0, 0],
    ])
    expect(
      computeJuryStandings({ ...input, winnerSeat: null }).every((row) => row.rankBonus === 0),
    ).toBe(true)
    expect(
      computeJuryStandings({ ...input, predictions: {}, snipesByPlayerId: {} }).every(
        (row) => row.totalBonus === 0,
      ),
    ).toBe(true)
    expect(computeJuryStandings(input)).toEqual(standings)
  })
})
