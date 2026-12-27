export type WordCueCardTone = 'saved' | 'onair'

export interface WordCueCardProps {
  tone: WordCueCardTone
  header: string
  content: string
  /** Lights up the full card surface when a must-say word is matched or banned word is hit. */
  triggered?: boolean
  /** Shows a checkmark icon in the header bar when triggered. */
  showCheckmark?: boolean
  className?: string
}

const FRAME_CLASS: Record<WordCueCardTone, { idle: string; active: string; header: string }> = {
  saved: {
    idle: 'border-saved bg-ink text-cream',
    active: 'border-ink bg-saved text-ink shadow-offset-marquee',
    header: 'bg-saved text-ink',
  },
  onair: {
    idle: 'border-onair bg-ink text-cream',
    active: 'border-ink bg-onair text-cream shadow-offset-onair',
    header: 'bg-onair text-cream',
  },
}

/** Mini playing-card cue box for Must-Say and Banned sabotage words during recording. */
export function WordCueCard({
  tone,
  header,
  content,
  triggered = false,
  showCheckmark = false,
  className = '',
}: WordCueCardProps) {
  const styles = FRAME_CLASS[tone]
  return (
    <div
      className={`flex flex-col overflow-hidden rounded-card border-3 transition-colors duration-fast ${
        triggered ? styles.active : styles.idle
      } ${className}`}
    >
      <div
        className={`flex items-center justify-between gap-1 px-3 py-1.5 font-display text-caption font-black ${styles.header}`}
      >
        <span>{header}</span>
        {triggered && showCheckmark && (
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m5 12 5 5L20 7" />
          </svg>
        )}
      </div>
      <div className="flex flex-1 items-center justify-center px-3 py-2.5 text-center">
        <p className="break-words font-display text-lead leading-snug font-black">{content}</p>
      </div>
    </div>
  )
}
