import { CAST_POSES } from '@ep/contracts'
import { expect, test } from 'vitest'
import { listCatalogSummaries } from '../../../../packages/scenarios/src/catalog.ts'
import { catalogRoomEpisode } from '../../../../packages/scenarios/src/catalogRoom.ts'
import { loadScenarios } from '../../../../packages/scenarios/src/index.ts'
import { castPortrait } from '../features/episodes/EpisodeCast.tsx'
import { resolveCastRigAsset } from './CastRig.tsx'

test('every character of every story has a picture on the big screen, in every expression', () => {
  const missing = listCatalogSummaries().flatMap(({ id }) =>
    (catalogRoomEpisode(id, 'th')?.episode.cast ?? []).flatMap((member) =>
      CAST_POSES.filter((pose) => !resolveCastRigAsset(id, member.id, pose, member.asset)).map(
        (pose) => `${id} ${member.asset} ${pose}`,
      ),
    ),
  )
  expect(missing).toEqual([])
})

test('every official party stage cast has portraits on both detail cards and the stage rig', () => {
  const missing = loadScenarios().stages.flatMap(({ spec }) =>
    spec.cast.flatMap((member) => {
      const issues: string[] = []
      if (!castPortrait(member.asset, 512)) issues.push(`${spec.id} portrait ${member.asset}`)
      for (const pose of CAST_POSES) {
        if (!resolveCastRigAsset(spec.id, member.id, pose, member.asset)) {
          issues.push(`${spec.id} rig ${member.asset} ${pose}`)
        }
      }
      return issues
    }),
  )
  expect(missing).toEqual([])
})
