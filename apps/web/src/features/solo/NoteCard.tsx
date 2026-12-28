import type { HeldItem } from '@ep/contracts'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { ThingPicture } from '../../stage/ThingPicture.tsx'
import { Button } from '../../ui/Button.tsx'

const LOOKS = {
  look: 'rounded-card bg-ink-soft text-cream border-3 border-cream/25',
  paper: '-rotate-1 rounded-sm bg-cream text-ink shadow-stage',
  phone: 'rounded-card rounded-bl-none bg-saved text-ink',
} as const

/** One thing up close, with whatever is written on it or can be noticed about it. */
export function NoteCard({
  thing,
  isNew = false,
  onClose,
  back,
  children,
}: {
  thing: HeldItem
  /** It just came into the player's hands. */
  isNew?: boolean
  onClose: () => void
  /** What leaving it alone is called, when it does not go into the bag. */
  back?: string
  /** What else can be done with it. */
  children?: ReactNode
}) {
  const { t } = useTranslation('solo')
  const { name, note, as = 'look', tool } = thing
  return (
    <motion.section
      aria-label={name}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-10 flex items-center justify-center bg-ink/85 p-4"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <motion.div
        initial={{ y: 40, scale: 0.85 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 340, damping: 22 }}
        className="relative flex max-h-full w-full max-w-lg flex-col items-center gap-4 overflow-y-auto"
      >
        <div className="flex h-[min(38dvh,18rem)] shrink-0 justify-center">
          <ThingPicture thing={{ asset: thing.asset, flat: true }} />
        </div>
        {isNew && (
          <p className="-rotate-2 rounded-sm bg-saved px-3 py-1 font-display text-label font-black text-ink">
            {t('bag.got')}
          </p>
        )}
        <h3 className="font-display text-title font-black text-marquee">{keepThaiWords(name)}</h3>
        {note && (
          <p data-note={as} className={`w-full p-4 text-lead ${LOOKS[as]}`}>
            {keepThaiWords(note)}
          </p>
        )}
        {tool && (
          <p className="w-full rounded-card border-2 border-marquee/60 bg-ink px-4 py-3 text-body">
            <strong className="block font-display text-label text-marquee">{t('bag.howTo')}</strong>
            {keepThaiWords(tool.how || t(`tool.${tool.kind}`))}
          </p>
        )}
        {children}
        <Button autoFocus variant={children ? 'secondary' : 'primary'} onClick={onClose}>
          {back ?? t(children ? 'bag.back' : 'search.keep')}
        </Button>
      </motion.div>
    </motion.section>
  )
}
