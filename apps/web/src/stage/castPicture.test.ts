import { CAST_POSES } from '@ep/contracts'
import { expect, test } from 'vitest'
import { listCatalogSummaries } from '../../../../packages/scenarios/src/catalog.ts'
import { catalogRoomEpisode } from '../../../../packages/scenarios/src/catalogRoom.ts'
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
