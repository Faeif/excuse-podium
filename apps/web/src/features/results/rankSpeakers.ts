import type { Player, RoomSnapshot, ScoreEntry } from '@ep/contracts'

export interface RankedSpeaker {
  player: Player
  score: ScoreEntry | undefined
}

export function rankSpeakers({ players, scores }: RoomSnapshot): RankedSpeaker[] {
  return players
    .filter(({ role }) => role === 'defendant' || role === 'bot')
    .map((player) => ({ player, score: scores.find(({ playerId }) => playerId === player.id) }))
    .sort(
      (a, b) =>
        (b.score?.totalScore ?? 0) - (a.score?.totalScore ?? 0) ||
        (b.score?.aiScore ?? 0) - (a.score?.aiScore ?? 0) ||
        a.player.seat - b.player.seat,
    )
}
