import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { play } from '../../sfx/sfx.ts'

interface StartersProps {
  /** The one that stands in the field now. */
  current: string
  disabled: boolean
  onPick: (words: string) => void
}

/** Ways to begin for whoever cannot think of a word. The rest of the sentence is up to them. */
export function Starters({ current, disabled, onPick }: StartersProps) {
  const { t } = useTranslation('solo')
  const [isOpen, setOpen] = useState(false)
  const ways = Object.entries(t('starters.ways', { returnObjects: true }))
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={t('starters.heading')}
        aria-expanded={isOpen}
        onClick={() => {
          play('tap')
          setOpen(!isOpen)
        }}
        className="absolute inset-y-0 right-1 my-auto grid size-11 cursor-pointer place-items-center rounded-pill text-lead transition-colors hover:bg-marquee/40 focus-visible:outline-3 focus-visible:outline-ink aria-expanded:bg-marquee"
      >
        <span aria-hidden="true">💡</span>
      </button>
      {isOpen && (
        <fieldset className="absolute bottom-full left-0 z-30 mb-2 flex w-[min(40rem,calc(100dvw-3rem))] flex-wrap gap-2 rounded-card border-3 border-ink bg-cream p-3 shadow-stage">
          <legend className="sr-only">{t('starters.heading')}</legend>
          {ways.map(([way, { name, begin }]) => {
            const at = begin.indexOf(current)
            return (
              <button
                key={way}
                type="button"
                aria-pressed={at >= 0}
                onClick={() => {
                  play('tap')
                  onPick(begin[(at + 1) % begin.length] ?? '')
                }}
                className="min-h-11 cursor-pointer rounded-pill border-2 border-ink bg-cream px-4 font-display text-label font-bold text-ink hover:bg-cream-warm focus-visible:outline-3 focus-visible:outline-ink aria-pressed:bg-marquee"
              >
                {name}
              </button>
            )
          })}
        </fieldset>
      )}
    </>
  )
}
