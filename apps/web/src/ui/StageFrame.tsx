import { type ReactNode, useContext } from 'react'
import { AppShell, InsideAppShell } from './AppShell.tsx'

export interface StageFrameProps {
  children: ReactNode
  fullBleed?: boolean
  /** For pages with a lot to show side by side. */
  wide?: boolean
  hideNav?: boolean
}

export function StageFrame({
  children,
  fullBleed = false,
  wide = false,
  hideNav = false,
}: StageFrameProps) {
  const inShell = useContext(InsideAppShell)
  const width = wide ? 'max-w-[100rem]' : 'max-w-6xl'
  const main = (
    <main
      className={
        fullBleed
          ? 'flex flex-1 flex-col'
          : `mx-auto w-full ${width} flex-1 px-4 pt-6 pb-28 sm:px-6 md:pb-10`
      }
    >
      {children}
    </main>
  )
  if (inShell) return main
  if (hideNav) return <div className="flex min-h-dvh w-full flex-col bg-ink text-cream">{main}</div>
  return <AppShell>{main}</AppShell>
}
