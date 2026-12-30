import { lazy, Suspense } from 'react'
import type { Model3DRendererProps } from './Model3DRenderer.tsx'

const Model3DRenderer = lazy(() =>
  import('./Model3DRenderer.tsx').then((m) => ({ default: m.Model3DRenderer })),
)

export function LazyModel3D(props: Model3DRendererProps) {
  return (
    <Suspense fallback={<div aria-hidden="true" className="size-full animate-pulse bg-cream/5" />}>
      <Model3DRenderer {...props} />
    </Suspense>
  )
}
