import type { Player, RoomSnapshot } from '@ep/contracts'

export type SpeakingOrder = { current: Player; upcoming: Player[] }

/** Null when everyone records together or nobody is on stage. */
export function speakingOrder(
  snapshot: Pick<RoomSnapshot, 'rules' | 'players' | 'activeDefendantSeat'>,
): SpeakingOrder | null {
  const { activeDefendantSeat: active, players, rules } = snapshot
  if (rules.turnOrder !== 'oneByOne' || active === null) return null
  const speakers = players
    .filter((player) => player.role === 'defendant')
    .sort((a, b) => a.seat - b.seat)
  const current = speakers.find((player) => player.seat === active)
  if (!current) return null
  return { current, upcoming: speakers.filter((p) => p.connected && p.seat > active) }
}
