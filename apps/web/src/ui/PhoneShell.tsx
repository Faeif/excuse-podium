import type { ReactNode } from 'react'

export interface PhoneShellProps {
  /** On a small screen something else already fills most of the height. */
  isBelowStage?: boolean
  backgroundUrl?: string | null
  topBanner?: ReactNode
  children: ReactNode
}

/**
 * Full-bleed edge-to-edge mobile shell matching Purist Node-P8do1ls (zero cramped boxes).
 * Uses `min-h-dvh` so mobile Safari / LINE browser chrome never hides bottom controls.
 */
export function PhoneShell({
  backgroundUrl = null,
  topBanner = null,
  isBelowStage = false,
  children,
}: PhoneShellProps) {
  return (
    <div
      className={`relative flex w-full flex-col overflow-x-hidden bg-ink text-cream ${isBelowStage ? 'lg:min-h-dvh' : 'min-h-dvh'}`}
    >
      {backgroundUrl && (
        <img
          src={backgroundUrl}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/60 via-transparent to-ink/95" />

      {topBanner && <div className="relative z-20 px-4 pt-3">{topBanner}</div>}

      <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-between p-4">
        {children}
      </div>
    </div>
  )
}
