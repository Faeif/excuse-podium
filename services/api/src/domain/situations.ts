import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { episodeSituations, type RoomSnapshot, Slug, StageContent, StageSpec } from '@ep/contracts'

const cache = new Map<string, readonly string[]>()
const twistCache = new Map<string, readonly string[]>()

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

export function loadStageTwistIds(stageId: string): readonly string[] {
  const cached = twistCache.get(stageId)
  if (cached) return cached
  if (!Slug.safeParse(stageId).success) return []
  const path = fileURLToPath(
    new URL(`../../../../packages/scenarios/stages/${stageId}/th.json`, import.meta.url),
  )
  if (!existsSync(path)) return []
  const { twists } = StageContent.parse(JSON.parse(readFileSync(path, 'utf8')))
  const ids = twists?.map((twist) => twist.id) ?? []
  twistCache.set(stageId, ids)
  return ids
}

export function roomSituationIds(
  room: Pick<RoomSnapshot, 'stageId' | 'customEpisode'>,
): readonly string[] {
  if (!room.customEpisode) return loadSituationIds(room.stageId)
  return episodeSituations(room.customEpisode).map((_, index) => `s${index + 1}`)
}

/** Prefers stage-specific evidence twists so medieval/dorm scenes never pull anachronistic deck twists. */
export function roomTwistIds(
  room: Pick<RoomSnapshot, 'stageId' | 'customEpisode'>,
  fallbackTwistIds: readonly string[],
): readonly string[] {
  if (!room.customEpisode) {
    const stageTwists = loadStageTwistIds(room.stageId)
    if (stageTwists.length > 0) return stageTwists
  }
  return fallbackTwistIds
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
