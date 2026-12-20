import { viewport } from '@ep/tokens'
import { type ReactNode, useEffect, useState } from 'react'

const fit = () => Math.min(window.innerWidth / viewport.width, window.innerHeight / viewport.height)

function useFitScale() {
  const [scale, setScale] = useState(fit)
  useEffect(() => {
    const onResize = () => setScale(fit())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return scale
}

/** Fixed-size design viewport, scaled to fit the window with transform only. */
export function Stage({ children }: { children: ReactNode }) {
  const scale = useFitScale()
  return (
    <div className="grid h-full place-items-center overflow-hidden">
      <div
        className="relative shrink-0 overflow-hidden"
        style={{ width: viewport.width, height: viewport.height, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  )
}
