import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { restTime } from './lineReveal.ts'

const SHORTEST_CARD_MS = 1800

/** A few words on an empty screen, such as "three hours later". A tap goes on at once. */
export function StageCard({ text, onDone }: { text: string; onDone: () => void }) {
  const { t } = useTranslation('solo')
  const button = useRef<HTMLButtonElement>(null)
  // The button it stands in for had the focus, and a key should still go on.
  useEffect(() => button.current?.focus(), [])
  useEffect(() => {
    const timer = setTimeout(onDone, Math.max(SHORTEST_CARD_MS, restTime(text)))
    return () => clearTimeout(timer)
  }, [text, onDone])
  return (
    <button
      ref={button}
      type="button"
      aria-label={`${text} · ${t('next')}`}
      onClick={onDone}
      className="absolute inset-0 z-30 flex cursor-pointer items-center justify-center bg-ink p-8"
    >
      <span className="max-w-4xl animate-arrive text-balance text-center font-display text-display font-black text-cream italic">
        {keepThaiWords(text)}
      </span>
    </button>
  )
}
