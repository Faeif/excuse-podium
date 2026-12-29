import { lazy, Suspense } from 'react'
import type { ThreeStageCanvasProps } from './ThreeStageCanvas.tsx'

// Strictly lazy-loaded so Three.js NEVER enters the main homepage bundle.
const ThreeStageCanvas = lazy(() => import('./ThreeStageCanvas.tsx'))

export function LazyThreeStage(props: ThreeStageCanvasProps) {
  return (
    <Suspense
      fallback={
        <div
          aria-hidden="true"
          className={`size-full bg-gradient-to-b from-ink-soft to-ink ${props.className ?? ''}`}
        />
      }
    >
      <ThreeStageCanvas {...props} />
    </Suspense>
  )
}
