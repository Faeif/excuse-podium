import type { RoomSnapshot } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { twistText } from '../../content.ts'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { StageShell } from './BroadcastChrome.tsx'

export function TwistCard({
  text,
  compact = false,
  secondsLeft,
  secondsTotal,
}: {
  text: string
  compact?: boolean
  secondsLeft?: number | null
  secondsTotal?: number
}) {
  const { t } = useTranslation('cards')
  const reducedMotion = useReducedMotion()
  return (
    <motion.div
      className="relative w-full max-w-4xl"
      initial={reducedMotion ? false : { scale: 1.3, rotate: -8, opacity: 0 }}
      animate={{ scale: 1, rotate: compact ? 0 : -2, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
    >
      <span
        aria-hidden="true"
        className={`absolute z-10 -rotate-6 rounded-md border-4 border-ink bg-onair font-display font-black text-cream ${compact ? '-top-5 left-3 px-4 py-1 text-title' : '-top-7 -left-6 px-5 py-2 text-display'}`}
      >
        {t('twist.tag')}
      </span>
      <Card
        variant="paper"
        className={`flex flex-col items-center border-4 border-ink bg-cream! text-center text-ink shadow-offset-onair! ${compact ? 'gap-4 px-6 pt-9 pb-8' : 'gap-4 px-12 py-10'}`}
      >
        <Sticker id="sticker.tornado" size="lg" />
        <h2
          className={`inline-flex items-center rounded-pill border-2 border-ink bg-marquee font-display font-extrabold text-ink ${compact ? 'px-5 py-1.5 text-lead sm:text-title' : 'px-6 py-1.5 text-heading'}`}
        >
          {t('twist.hint')}
        </h2>
        <p
          className={`text-balance break-words font-display leading-snug font-black ${compact ? 'text-heading sm:text-display' : 'text-hero'}`}
        >
          {keepThaiWords(text)}
        </p>
        {secondsLeft != null && secondsTotal && (
          <div className="flex w-full items-center gap-4">
            <div className="h-3 flex-1 overflow-hidden rounded-pill bg-ink/15">
              <div
                className="h-full origin-left bg-ink transition-transform duration-1000 ease-linear motion-reduce:transition-none"
                style={{ transform: `scaleX(${Math.min(1, secondsLeft / secondsTotal)})` }}
              />
            </div>
            <span className="font-display text-title font-black tabular-nums">
              <span aria-hidden="true">{secondsLeft}</span>
              <span className="sr-only">{t('prep.seconds', { seconds: secondsLeft })}</span>
            </span>
          </div>
        )}
      </Card>
    </motion.div>
  )
}

export function TwistStage({
  snapshot,
  stageTitle,
  backdrop,
  clockOffsetMs,
  onSkip,
}: {
  snapshot: RoomSnapshot
  stageTitle?: string
  backdrop?: string
  clockOffsetMs: number
  onSkip?: (() => void) | undefined
}) {
  const { t } = useTranslation('cards')
  const countdown = useServerCountdown(snapshot.phaseEndsAt, clockOffsetMs)
  const twist = twistText(snapshot)
  return (
    <StageShell
      stageTitle={stageTitle}
      showBackdrop
      backdrop={backdrop}
      footer={
        onSkip && (
          <Button variant="secondary" className="ml-auto" onClick={onSkip}>
            {t('chrome.skip')}
          </Button>
        )
      }
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 opacity-15"
        style={{
          backgroundImage:
            'repeating-linear-gradient(135deg, var(--color-marquee) 0 32px, transparent 32px 72px)',
        }}
      />
      <section aria-label={t('twist.title')} className="flex justify-center">
        {twist && (
          <TwistCard
            text={twist}
            secondsLeft={countdown}
            secondsTotal={snapshot.rules.seconds.twist}
          />
        )}
      </section>
    </StageShell>
  )
}
