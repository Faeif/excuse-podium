import type { OpenRoom, Player, RoomSnapshot } from '@ep/contracts'

export type DepartureReason = 'disconnect' | 'kicked' | 'left'

export const isGuest = ({ role }: Player) => role !== 'host'

export const peopleIn = ({ players }: RoomSnapshot) =>
  players.filter((player) => isGuest(player) && player.connected).length

/** In the lobby a chair somebody walked away from is free; mid-round their name is still needed. */
export function withFreedSeats(snapshot: RoomSnapshot): RoomSnapshot {
  if (snapshot.phase !== 'LOBBY') return snapshot
  const players = snapshot.players.filter((player) => !isGuest(player) || player.connected)
  return { ...snapshot, players }
}

export function withoutPlayer(
  snapshot: RoomSnapshot,
  playerId: string,
  reason: DepartureReason,
): RoomSnapshot {
  const gone = {
    ...snapshot,
    players: snapshot.players.map((player) =>
      player.id === playerId ? { ...player, connected: false } : player,
    ),
  }
  // Somebody whose connection dropped may still come back to the same chair.
  return reason === 'disconnect' ? gone : withFreedSeats(gone)
}

export const isFull = (snapshot: RoomSnapshot) =>
  snapshot.door !== undefined && peopleIn(snapshot) >= snapshot.door.maxPeople

/** What strangers may know about a room, or nothing when they cannot come in. */
export function openRoomOf(snapshot: RoomSnapshot): OpenRoom | null {
  const { code, door, stageId, locale, customEpisode, phase } = snapshot
  if (!door?.isListed || door.isLocked || phase === 'CLOSED' || isFull(snapshot)) return null
  return {
    code,
    stageId,
    locale,
    ...(customEpisode && { customEpisode }),
    isPlaying: phase !== 'LOBBY',
    people: peopleIn(snapshot),
    maxPeople: door.maxPeople,
  }
}

/** Rooms that can start soonest come first, so strangers meet instead of waiting apart. */
export function byReadiness(a: OpenRoom, b: OpenRoom): number {
  if (a.isPlaying !== b.isPlaying) return a.isPlaying ? 1 : -1
  return a.maxPeople - a.people - (b.maxPeople - b.people) || b.people - a.people
}
