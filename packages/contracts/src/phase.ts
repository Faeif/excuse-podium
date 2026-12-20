import { z } from 'zod'

export const ROOM_PHASES = [
  'LOBBY',
  'EYECATCH',
  'SABOTAGE',
  'PREP',
  'TWIST',
  'CHALLENGE',
  'SHOWTIME',
  'RUNOFF',
  'RESULTS',
  'CLOSED',
] as const

export const RoomPhase = z.enum(ROOM_PHASES)
export type RoomPhase = z.infer<typeof RoomPhase>

export const ROOM_MODES = ['party', 'solo', 'online'] as const
export const RoomMode = z.enum(ROOM_MODES)
export type RoomMode = z.infer<typeof RoomMode>

export const ALLOWED_PHASE_TRANSITIONS: Record<RoomPhase, readonly RoomPhase[]> = {
  LOBBY: ['EYECATCH', 'CLOSED'],
  EYECATCH: ['SABOTAGE', 'PREP', 'CLOSED'],
  SABOTAGE: ['PREP', 'CLOSED'],
  PREP: ['TWIST', 'CHALLENGE', 'SHOWTIME', 'CLOSED'],
  TWIST: ['CHALLENGE', 'SHOWTIME', 'CLOSED'],
  CHALLENGE: ['SHOWTIME', 'CLOSED'],
  SHOWTIME: ['SHOWTIME', 'RUNOFF', 'RESULTS', 'CLOSED'],
  RUNOFF: ['RESULTS', 'CLOSED'],
  RESULTS: ['LOBBY', 'CLOSED'],
  CLOSED: [],
}

export function canTransitionPhase(from: RoomPhase, to: RoomPhase): boolean {
  return ALLOWED_PHASE_TRANSITIONS[from].includes(to)
}
