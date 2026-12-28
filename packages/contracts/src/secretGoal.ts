import type { Player } from './player.ts'
import { compareScores, type RoomSnapshot } from './room.ts'

const SPEAKER_GOALS = ['beat', 'crown', 'sink', 'close'] as const
/** In a 1v1 duel, asking a player to crown their opponent or sink them is broken/redundant. */
const DUO_SPEAKER_GOALS = ['beat', 'close'] as const
/** Somebody who does not speak has nobody to outscore. */
const WATCHER_GOALS = ['crown', 'sink', 'close'] as const
/** Points between first and second (on the 0-100 scale) that still feel like a photo finish. */
export const CLOSE_FINISH_POINTS = 8

export type SecretGoal =
  { kind: 'close' } | { kind: Exclude<(typeof SPEAKER_GOALS)[number], 'close'>; target: Player }

type GoalRoom = Pick<RoomSnapshot, 'code' | 'situationId' | 'twistId' | 'players' | 'scores'>

function hashOf(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  // Without this last mix, texts that differ only at the end land close together.
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b)
  return (hash ^ (hash >>> 13)) >>> 0
}

/**
 * Everybody's goal follows from the room itself, so nothing has to be stored or sent. Whoever has the
 * highest hash is the target, which stays the same when other people come and go.
 */
export function secretGoalOf(room: GoalRoom, playerId: string): SecretGoal | null {
  const me = room.players.find(({ id }) => id === playerId)
  const speakers = room.players.filter(({ role }) => role === 'defendant')
  if (!me || me.role === 'host' || speakers.length < 2) return null
  const seed = [room.code, room.situationId, room.twistId, playerId].join(':')
  const kinds =
    me.role === 'defendant'
      ? speakers.length === 2
        ? DUO_SPEAKER_GOALS
        : SPEAKER_GOALS
      : WATCHER_GOALS
  const kind = kinds[hashOf(seed) % kinds.length] ?? 'close'
  if (kind === 'close') return { kind }
  const [target] = speakers
    .filter(({ id }) => id !== playerId)
    .sort((a, b) => hashOf(`${seed}:${b.id}`) - hashOf(`${seed}:${a.id}`))
  return target ? { kind, target } : null
}

export function isGoalMet({ scores }: GoalRoom, playerId: string, goal: SecretGoal): boolean {
  const ranked = [...scores].sort(compareScores)
  const [first, second] = ranked
  if (!first || !second) return false
  if (goal.kind === 'close') return first.totalScore - second.totalScore <= CLOSE_FINISH_POINTS
  const scoreOf = (id: string) => ranked.find((entry) => entry.playerId === id)
  const theirs = scoreOf(goal.target.id)
  if (!theirs) return false
  if (goal.kind === 'crown') return compareScores(theirs, first) === 0
  if (goal.kind === 'sink') return compareScores(theirs, ranked.at(-1)) === 0
  return compareScores(scoreOf(playerId), theirs) < 0
}
