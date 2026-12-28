import type { FormEventHandler, ReactNode } from 'react'

export interface SpeechComposerProps {
  /** Optional header strip above the input (e.g. bonus / banned word chips). */
  hints?: ReactNode
  /** Main input control (text field + optional starter helper). */
  input: ReactNode
  /** Action buttons paired beside the input (e.g. mic + submit). */
  actions: ReactNode
  /** Optional validation or microphone status message. */
  error?: ReactNode
  onSubmit: FormEventHandler<HTMLFormElement>
  className?: string
}

/**
 * Reusable Excuse Podium comic broadcast bar for voice and text replies.
 * Pairs a warm comic console surface and halftone backing with a crisp paper input well.
 */
export function SpeechComposer({
  hints,
  input,
  actions,
  error,
  onSubmit,
  className = '',
}: SpeechComposerProps) {
  return (
    <form
      onSubmit={onSubmit}
      className={`relative flex w-full flex-col gap-1 overflow-visible rounded-card border-2 border-ink bg-cream-warm px-2 py-1 text-ink shadow-stage sm:gap-1.5 sm:border-3 sm:px-3 sm:py-1.5 ${className}`}
    >
      <span
        aria-hidden="true"
        className="bg-halftone pointer-events-none absolute inset-0 overflow-hidden rounded-card opacity-5"
      />
      {hints && <div className="relative flex flex-wrap items-center gap-x-3 gap-y-1">{hints}</div>}
      <div className="relative flex items-end gap-1.5 sm:gap-2">
        <div className="relative min-w-0 flex-1">{input}</div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">{actions}</div>
      </div>
      {error && (
        <p role="alert" className="relative font-body text-small font-bold text-onair">
          {error}
        </p>
      )}
    </form>
  )
}

export interface WordChipItem {
  word: string
  state?: 'idle' | 'matched' | 'used'
}

export interface WordChipGroupProps {
  label: string
  tone: 'saved' | 'onair'
  items: readonly WordChipItem[]
  className?: string
}

const GROUP_STYLE = {
  saved: {
    label: 'bg-saved text-ink',
    idle: 'border-ink/25 bg-paper text-ink',
    matched: 'border-ink bg-saved text-ink shadow-note',
    used: 'border-ink/15 bg-cream text-muted-on-cream line-through',
  },
  onair: {
    label: 'bg-onair text-cream',
    idle: 'border-onair/40 bg-paper text-onair',
    matched: 'border-ink bg-onair text-cream shadow-note',
    used: 'border-ink/15 bg-cream text-muted-on-cream line-through',
  },
} as const

/**
 * Wrapped comic keyword badge strip (bonus / banned words).
 * Wraps cleanly without horizontal scroll containers that spawn OS scrollbars on tall glyphs.
 */
export function WordChipGroup({ label, tone, items, className = '' }: WordChipGroupProps) {
  if (items.length === 0) return null
  const styles = GROUP_STYLE[tone]
  return (
    <div className={`flex flex-wrap items-center gap-0.5 text-micro sm:gap-1 ${className}`}>
      <span
        className={`inline-flex shrink-0 -skew-x-6 items-center rounded-sm border border-ink px-1.5 py-0 font-display text-micro leading-tight font-black sm:border-2 sm:px-2 sm:py-0.5 sm:leading-none ${styles.label}`}
      >
        <span className="skew-x-6">{label}</span>
      </span>
      {items.map(({ word, state = 'idle' }) => (
        <span
          key={word}
          className={`inline-flex items-center rounded-pill border px-1.5 py-0 font-body text-micro leading-tight font-bold transition-colors duration-fast sm:border-2 sm:px-2 sm:py-0.5 ${styles[state]}`}
        >
          {word}
        </span>
      ))}
    </div>
  )
}
