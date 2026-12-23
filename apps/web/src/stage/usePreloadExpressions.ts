import { CAST_POSES } from '@ep/contracts'
import { useEffect } from 'react'
import { preload } from 'react-dom'
import type { StageView } from '../content.ts'
import { resolveCastRigAsset } from './CastRig.tsx'

/** A reaction that is still downloading lands after the punchline, so fetch them before the show. */
export function usePreloadExpressions(spec: StageView['spec'] | undefined): void {
  useEffect(() => {
    for (const { id, asset } of spec?.cast ?? []) {
      for (const pose of CAST_POSES) {
        const art = resolveCastRigAsset(spec?.id, id, pose, asset, 'scene')
        if (art)
          preload(art.src, {
            as: 'image',
            imageSrcSet: art.srcSet,
            imageSizes: '100vw',
            fetchPriority: 'low',
          })
      }
    }
  }, [spec])
}
