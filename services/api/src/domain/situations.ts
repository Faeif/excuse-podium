import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { type RoomSnapshot, Slug, StageSpec } from '@ep/contracts'

/** A player-made episode has one situation; the worker looks it up under the same id. */
const CREATED_SITUATION_ID = 's1'

const cache = new Map<string, readonly string[]>()

export function loadSituationIds(stageId: string): readonly string[] {
  const cached = cache.get(stageId)
  if (cached) return cached
  if (!Slug.safeParse(stageId).success) return []
  const path = fileURLToPath(
    new URL(`../../../../packages/scenarios/stages/${stageId}/stage.json`, import.meta.url),
  )
  if (!existsSync(path)) return []
  const { situations } = StageSpec.parse(JSON.parse(readFileSync(path, 'utf8')))
  cache.set(stageId, situations)
  return situations
}

export function roomSituationIds(
  room: Pick<RoomSnapshot, 'stageId' | 'customEpisode'>,
): readonly string[] {
  return room.customEpisode ? [CREATED_SITUATION_ID] : loadSituationIds(room.stageId)
}

/** Walks a per-room shuffle, so nothing repeats until every id has been played. */
export function nextWithoutRepeat(
  ids: readonly string[],
  roomCode: string,
  current: string | undefined,
): string | undefined {
  const rank = (id: string) => createHash('sha256').update(`${roomCode}:${id}`).digest('hex')
  const order = [...ids].sort((a, b) => rank(a).localeCompare(rank(b)))
  return order[(order.indexOf(current ?? '') + 1) % order.length]
}
