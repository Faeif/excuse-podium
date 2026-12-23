import { CAST_POSES } from '@ep/contracts'
import { useEffect } from 'react'
import { preload } from 'react-dom'
import { stages } from '../content.ts'
import { resolveCastRigAsset } from './CastRig.tsx'

/** A reaction that is still downloading lands after the punchline, so fetch them before the show. */
export function usePreloadExpressions(stageId: string | undefined): void {
  useEffect(() => {
    const cast = stages.find(({ spec }) => spec.id === stageId)?.spec.cast ?? []
    for (const { id } of cast) {
      for (const pose of CAST_POSES) {
        const art = resolveCastRigAsset(stageId, id, pose, undefined, 'scene')
        if (art)
          preload(art.src, {
            as: 'image',
            imageSrcSet: art.srcSet,
            imageSizes: '100vw',
            fetchPriority: 'low',
          })
      }
    }
  }, [stageId])
}
