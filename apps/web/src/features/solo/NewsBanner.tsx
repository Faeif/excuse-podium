import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Face } from './phone/PhoneApps.tsx'
import type { News } from './useBets.ts'

const SHOWN_MS = 7000

/** Drops in from the top like on a real phone, and goes away by itself. */
export function NewsBanner({
  latest,
  onOpen,
  onGone,
}: {
  latest: News['latest']
  onOpen: () => void
  onGone: () => void
}) {
  const { t } = useTranslation('solo')
  useEffect(() => {
    if (!latest) return
    const timer = setTimeout(onGone, SHOWN_MS)
    return () => clearTimeout(timer)
  }, [latest, onGone])
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center px-3">
      <AnimatePresence>
        {latest && (
          <motion.button
            type="button"
            data-news
            onClick={onOpen}
            initial={{ y: -90, opacity: 0 }}
            animate={{ y: 0, x: [0, -5, 5, -4, 4, 0], opacity: 1 }}
            exit={{ y: -90, opacity: 0 }}
            transition={{
              y: { type: 'spring', stiffness: 340, damping: 22 },
              x: { delay: 0.3, duration: 0.4 },
            }}
            className="pointer-events-auto flex w-full max-w-md cursor-pointer items-center gap-3 rounded-card border border-cream/20 bg-ink-soft/95 p-2.5 text-left text-cream shadow-float focus-visible:outline-3 focus-visible:outline-cream"
          >
            <Face name={latest.name} portrait={latest.portrait} size="size-10" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-caption font-bold text-cream-dim">
                {t('phone.group')} · {latest.name}
              </span>
              <span className="block truncate text-body">{keepThaiWords(latest.text)}</span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
