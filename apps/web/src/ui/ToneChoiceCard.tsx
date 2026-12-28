import type { ReactNode } from 'react'

export type ToneChoiceAccent = 'marquee' | 'saved' | 'onair' | 'logic' | 'chaos' | 'drama' | 'ink'

export interface ToneChoiceCardProps {
  /** Short 1-character or numeric keycap index displayed at top-left (e.g. `1`, `2`, `3`). */
  indexLabel?: string | number
  /** Short pill label describing the tone/style of this choice (e.g. "กวน", "กล้า"). */
  badge?: string
  /** Semantic color accent token matching `@ep/tokens`. */
  accent?: ToneChoiceAccent
  /** Main choice text shown inside the card. */
  children: ReactNode
  /** Optional compact corner slot (e.g. meter icons affected by this choice). */
  footer?: ReactNode
  /** Visually marks the card as locked (requires discovering evidence first). */
  locked?: boolean
  /** Highlights this card as the chosen option while waiting for response. */
  selected?: boolean
  /** Subtle shiver motion on hover for risky choices. */
  shiverOnHover?: boolean
  disabled?: boolean
  onClick: () => void
  className?: string
}

const ACCENT_STYLE: Record<
  ToneChoiceAccent,
  {
    spine: string
    pill: string
    shadow: string
  }
> = {
  marquee: {
    spine: 'bg-marquee',
    pill: 'bg-marquee text-ink',
    shadow: 'shadow-offset-marquee',
  },
  saved: {
    spine: 'bg-saved',
    pill: 'bg-saved text-ink',
    shadow: 'shadow-offset-saved',
  },
  onair: {
    spine: 'bg-onair',
    pill: 'bg-onair text-cream',
    shadow: 'shadow-offset-onair',
  },
  logic: {
    spine: 'bg-logic',
    pill: 'bg-logic text-cream',
    shadow: 'shadow-offset-logic',
  },
  chaos: {
    spine: 'bg-chaos',
    pill: 'bg-chaos text-ink',
    shadow: 'shadow-offset-chaos',
  },
  drama: {
    spine: 'bg-drama',
    pill: 'bg-drama text-ink',
    shadow: 'shadow-offset-drama',
  },
  ink: {
    spine: 'bg-ink-soft',
    pill: 'bg-ink text-cream',
    shadow: 'shadow-stage',
  },
}

/**
 * Reusable Excuse Podium comic playing-card choice button.
 * Matches the game's bold ink-outlined cream cards with a color-coded left spine,
 * compact keycap + tone pill header, halftone corner texture, and snappy offset press shadow.
 */
export function ToneChoiceCard({
  indexLabel,
  badge,
  accent = 'marquee',
  children,
  footer,
  locked = false,
  selected = false,
  shiverOnHover = false,
  disabled = false,
  onClick,
  className = '',
}: ToneChoiceCardProps) {
  const styles = ACCENT_STYLE[accent]

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`group relative flex size-full min-h-10 cursor-pointer flex-row items-center justify-between gap-2 overflow-hidden rounded-card border-2 py-1 pr-2 pl-3 text-left transition-[translate,scale,box-shadow,background-color,border-color] duration-fast ease-pop focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-marquee active:translate-x-press active:translate-y-press active:shadow-none disabled:pointer-events-none motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transition-none sm:min-h-11 sm:border-3 md:flex-col md:items-stretch md:gap-1.5 md:py-2 md:pr-3 md:pl-4 ${
        locked
          ? 'border-dashed border-cream/40 bg-ink-soft/90 text-cream-dim shadow-note hover:border-marquee hover:text-cream'
          : selected
            ? 'scale-103 border-ink bg-marquee text-ink shadow-offset-onair motion-safe:animate-glow'
            : `border-ink bg-cream text-ink ${styles.shadow} hover:-translate-y-1 hover:bg-paper disabled:opacity-50`
      } ${shiverOnHover && !locked ? 'motion-safe:hover:animate-shiver' : ''} ${className}`}
    >
      {/* Solid color-coded comic spine along the left edge */}
      {!locked && (
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 w-2 border-r-2 border-ink ${styles.spine}`}
        />
      )}

      {/* Subtle comic halftone dot texture */}
      {!locked && (
        <span
          aria-hidden="true"
          className="bg-halftone pointer-events-none absolute inset-0 opacity-5"
        />
      )}

      {/* Compact comic header: keycap index + tone pill + optional meter chip (inline on phone to preserve 0px viewport overflow) */}
      {!locked && (indexLabel !== undefined || badge || footer) && (
        <span className="relative flex shrink-0 items-center justify-between gap-1.5 md:w-full md:gap-2">
          <span className="flex items-center gap-1.5">
            {indexLabel !== undefined && (
              <span
                aria-hidden="true"
                className="grid size-5 shrink-0 -skew-x-6 place-items-center rounded-sm border-2 border-ink bg-ink font-display text-micro leading-none font-black text-marquee transition-transform duration-fast group-hover:scale-110"
              >
                <span className="skew-x-6">{indexLabel}</span>
              </span>
            )}
            {badge && (
              <span
                className={`hidden items-center rounded-pill border-2 border-ink px-2 py-0.5 font-display text-micro leading-none font-black md:inline-flex ${styles.pill}`}
              >
                {badge}
              </span>
            )}
          </span>
          {footer && <span className="hidden shrink-0 items-center gap-1 md:flex">{footer}</span>}
        </span>
      )}

      {/* Full-width high-contrast choice text */}
      <span
        className={`relative min-w-0 flex-1 font-body text-small leading-snug font-bold sm:text-label md:flex-none ${
          locked ? 'text-cream-dim' : 'text-ink'
        }`}
      >
        {children}
      </span>

      {/* Compact mobile-only trailing meter/badge slot so single-row cards keep full information */}
      {!locked && footer && (
        <span className="relative flex shrink-0 items-center gap-1 md:hidden">{footer}</span>
      )}
    </button>
  )
}
