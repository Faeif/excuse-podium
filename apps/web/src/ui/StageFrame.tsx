import { type ReactNode, useEffect, useState } from 'react'
import { Stage } from '../stage/Stage.tsx'

export const HOST_BREAKPOINT_PX = 1024

function readIsDesktop(): boolean {
  if (typeof window === 'undefined') return false
  return window.innerWidth >= HOST_BREAKPOINT_PX
}

function useIsDesktopStage(): boolean {
  const [desktop, setDesktop] = useState(readIsDesktop)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(`(min-width: ${HOST_BREAKPOINT_PX}px)`)
    const update = () => setDesktop(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return desktop
}

export interface StageFrameProps {
  children: ReactNode
  className?: string
}

/** Uses the fixed 1440x900 scaled stage on host/projector screens and a fluid frame on smaller devices. */
export function StageFrame({ children, className = '' }: StageFrameProps) {
  const desktop = useIsDesktopStage()
  if (desktop) {
    return (
      <Stage>
        <div className={['relative h-full w-full bg-ink text-cream', className].join(' ')}>
          {children}
        </div>
      </Stage>
    )
  }

  return (
    <div
      className={['relative min-h-[100dvh] w-full overflow-x-hidden bg-ink text-cream', className]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  )
}
