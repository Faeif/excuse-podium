import type { ReactNode } from 'react'

export interface ChoiceDockProps {
  ariaLabel: string
  /** Floating header ribbon rendered above the choices without a heavy outer box. */
  header?: ReactNode
  /** Optional inline metadata slot (e.g. witnesses / deals) paired cleanly beside the header. */
  meta?: ReactNode
  children: ReactNode
  className?: string
}

/**
 * Open, borderless stage dock for narrative choices and voice input.
 * Keeps the character unobstructed while framing choices in Excuse Podium's comic game-show style.
 */
export function ChoiceDock({ ariaLabel, header, meta, children, className = '' }: ChoiceDockProps) {
  return (
    <section
      aria-label={ariaLabel}
      className={`relative z-20 flex w-full max-w-5xl flex-col gap-1 px-1 sm:gap-2 ${className}`}
    >
      {(header || meta) && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 sm:gap-x-2.5 sm:gap-y-1">
          {header}
          {meta}
        </div>
      )}
      {children}
    </section>
  )
}

export interface PromptRibbonProps {
  children: ReactNode
  /** Optional right-hand status or action slot (e.g. sway gauge or map button). */
  trailing?: ReactNode
  className?: string
}

/**
 * Skewed comic marquee prompt ribbon that anchors a player decision on stage
 * without wrapping the choice deck in an extra dark box.
 */
export function PromptRibbon({ children, trailing, className = '' }: PromptRibbonProps) {
  return (
    <div className={`flex flex-wrap items-center gap-1 sm:gap-2 ${className}`}>
      <div className="inline-flex max-w-full -skew-x-6 items-center rounded-sm border-2 border-ink bg-marquee px-2 py-0.5 text-ink shadow-offset-onair sm:border-3 sm:px-3.5 sm:py-1">
        <p className="skew-x-6 font-display text-small leading-tight font-extrabold sm:text-label">
          {children}
        </p>
      </div>
      {trailing && (
        <div className="flex shrink-0 items-center gap-1.5 rounded-pill border-2 border-ink bg-ink px-2 py-0 text-cream shadow-note sm:gap-2 sm:px-3 sm:py-1">
          {trailing}
        </div>
      )}
    </div>
  )
}
