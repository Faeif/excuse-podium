import type { Player, RoomSnapshot } from '@ep/contracts'

/**
 * Hand the stage to people still waiting for a turn. The player list doubles as the queue:
 * whoever steps down goes to the back, so everyone speaks before anyone waits twice.
 */
export function rotateSpeakers(snapshot: RoomSnapshot): Player[] {
  const { players, rules } = snapshot
  const waiting = players.filter((p) => p.role === 'jury' && p.connected && p.wantsStage)
  const speakers = players.filter((p) => p.role === 'defendant')
  const openSeats = Array.from({ length: rules.defendantsPerRound }, (_, i) => i + 1).filter(
    (seat) => !players.some((p) => p.seat === seat),
  )
  const leaving = [
    ...speakers.filter((p) => !p.connected),
    ...speakers.filter((p) => p.connected),
  ].slice(0, Math.max(0, waiting.length - openSeats.length))
  const freedSeats = [...openSeats, ...leaving.map((p) => p.seat)]

  const promoted = new Map(
    waiting.slice(0, freedSeats.length).map((player, i) => [player.id, freedSeats[i]]),
  )
  const juryChairs = waiting.slice(openSeats.length).map((p) => p.seat)
  const steppedDown = leaving.map((player, i) => ({
    ...player,
    role: 'jury' as const,
    seat: juryChairs[i] ?? player.seat,
  }))
  const staying = players
    .filter((p) => !leaving.includes(p))
    .map((player) => {
      const seat = promoted.get(player.id)
      return seat === undefined ? player : { ...player, role: 'defendant' as const, seat }
    })
  return [...staying, ...steppedDown]
}
