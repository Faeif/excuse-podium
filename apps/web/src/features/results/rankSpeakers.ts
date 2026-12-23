import { compareScores, type Player, type RoomSnapshot, type ScoreEntry } from '@ep/contracts'

export interface RankedSpeaker {
  player: Player
  score: ScoreEntry | undefined
}

export function rankSpeakers({ players, scores }: RoomSnapshot): RankedSpeaker[] {
  return players
    .filter(({ role }) => role === 'defendant' || role === 'bot')
    .map((player) => ({ player, score: scores.find(({ playerId }) => playerId === player.id) }))
    .sort((a, b) => compareScores(a.score, b.score) || a.player.seat - b.player.seat)
}
