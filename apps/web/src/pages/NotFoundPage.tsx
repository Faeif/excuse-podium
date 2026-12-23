import { assetUrl } from '@ep/assets'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../ui/Button.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'

export function NotFoundPage() {
  const { t } = useTranslation('entry')
  const excuses = t('lost.excuses', { returnObjects: true })
  const [turn, setTurn] = useState(0)

  return (
    <StageFrame fullBleed>
      <section className="relative isolate flex flex-1 flex-col items-center justify-end overflow-hidden px-4 pb-28 text-center md:pb-10">
        <img
          src={assetUrl('backdrop.interrogation-room', 1536)}
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover opacity-60"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/40 to-ink/60" />
        <motion.img
          key={turn}
          src={assetUrl('cast.dorm-night.somjeed.neutral', 1024)}
          alt=""
          initial={{ rotate: turn % 2 ? 4 : -4, scale: 0.94 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 14 }}
          className="h-[38dvh] w-auto origin-bottom"
        />
        <div className="flex w-full max-w-2xl flex-col items-center gap-4 rounded-lg border-3 border-ink bg-paper p-5 text-ink shadow-stage">
          <h1 className="font-display text-title font-bold">{t('lost.heading')}</h1>
          <p aria-live="polite" className="font-display text-heading font-black text-balance">
            “{excuses[turn % excuses.length]}”
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="danger" onClick={() => setTurn(turn + 1)}>
              {t('lost.again')}
            </Button>
            <Link href="/" className={buttonClass('primary')}>
              {t('lost.home')}
            </Link>
          </div>
        </div>
      </section>
    </StageFrame>
  )
}
