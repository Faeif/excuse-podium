export type ScoreReceiptTone = 'neutral' | 'saved' | 'onair' | 'marquee'

export interface ScoreReceiptItem {
  id: string
  label: string
  value: string
  tone?: ScoreReceiptTone
}

export interface ScoreReceiptProps {
  items: readonly ScoreReceiptItem[]
  className?: string
}

const TONE_CLASS: Record<ScoreReceiptTone, string> = {
  neutral: 'border-ink/25 bg-ink/10 text-ink',
  saved: 'border-ink bg-saved text-ink',
  onair: 'border-ink bg-onair text-cream',
  marquee: 'border-ink bg-marquee text-ink',
}

/**
 * Compact additive score receipt strip so players can immediately see how
 * every judge score, rule bonus, and penalty adds up to their total.
 */
export function ScoreReceipt({ items, className = '' }: ScoreReceiptProps) {
  if (items.length === 0) return null
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {items.map((item) => (
        <span
          key={item.id}
          className={`inline-flex items-center gap-1 rounded-pill border-2 px-2.5 py-0.5 font-display text-caption font-black tabular-nums ${
            TONE_CLASS[item.tone ?? 'neutral']
          }`}
        >
          <span>{item.label}</span>
          <span>{item.value}</span>
        </span>
      ))}
    </div>
  )
}
