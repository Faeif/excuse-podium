import type { RoomSnapshot, TurnResponse } from '@ep/contracts'

export interface RoundAward {
  kind: 'troublemaker' | 'sniper' | 'daredevil'
  playerName: string
  word?: string
}

/** Only things that happened this round; an award nobody earned is left out. */
export function roundAwards(
  { players, sabotageCards }: Pick<RoomSnapshot, 'players' | 'sabotageCards'>,
  turnResultsBySeat: Readonly<Record<number, TurnResponse>>,
): RoundAward[] {
  const nameOf = (id: string) => players.find((player) => player.id === id)?.displayName
  const turns = Object.values(turnResultsBySeat)

  const trap = sabotageCards.find(
    ({ kind, word, targetSeat }) =>
      kind === 'banned' && turnResultsBySeat[targetSeat]?.hitBannedWords.includes(word),
  )
  const snipe = turns
    .flatMap((turn) => turn.snipedHits)
    .toSorted((a, b) => b.bonusPoints - a.bonusPoints)[0]
  const dare = turns
    .filter((turn) => (turn.challengeBonus ?? 0) > 0)
    .toSorted((a, b) => b.aiScore - a.aiScore)[0]

  const earned: { kind: RoundAward['kind']; playerName?: string; word?: string }[] = []
  if (trap) {
    const playerName = nameOf(trap.thrownByPlayerId)
    earned.push({ kind: 'troublemaker', playerName, word: trap.word })
  }
  if (snipe) {
    earned.push({ kind: 'sniper', playerName: nameOf(snipe.thrownByPlayerId), word: snipe.word })
  }
  if (dare) {
    const speaker = players.find(({ seat }) => seat === dare.seat)
    earned.push({ kind: 'daredevil', playerName: speaker?.displayName })
  }
  return earned.filter((award): award is RoundAward => award.playerName !== undefined)
}
