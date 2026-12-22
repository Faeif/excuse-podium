import type { RoomSnapshot } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { situationText, twistText } from '../../content.ts'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Card } from '../../ui/Card.tsx'
import { CountdownBox, StageShell } from './BroadcastChrome.tsx'

export function TwistCard({ text, compact = false }: { text: string; compact?: boolean }) {
  const { t } = useTranslation('cards')
  const reducedMotion = useReducedMotion()
  return (
    <motion.div
      className="w-full"
      initial={reducedMotion ? false : { scale: 1.3, rotate: -6, opacity: 0 }}
      animate={{ scale: 1, rotate: compact ? 0 : -1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
    >
      <Card
        variant="paper"
        className={`flex flex-col gap-2 border-4 border-ink bg-chaos! text-center text-ink shadow-offset-onair ${compact ? 'p-5' : 'px-10 py-12'}`}
      >
        <p className="font-display text-label font-black">{t('twist.title')}</p>
        <p
          className={`text-balance break-words font-display leading-tight font-black ${compact ? 'text-title' : 'text-display'}`}
        >
          {text}
        </p>
        <p className="text-small font-bold">{t('twist.hint')}</p>
      </Card>
    </motion.div>
  )
}

export function TwistStage({
  snapshot,
  stageTitle,
  clockOffsetMs,
}: {
  snapshot: RoomSnapshot
  stageTitle?: string
  clockOffsetMs: number
}) {
  const { t } = useTranslation('cards')
  const countdown = useServerCountdown(snapshot.phaseEndsAt, clockOffsetMs)
  const twist = twistText(snapshot)
  return (
    <StageShell stageTitle={stageTitle} situation={situationText(snapshot)} showBackdrop>
      <section aria-label={t('twist.title')} className="flex flex-col items-center gap-6">
        {twist && <TwistCard text={twist} />}
        {countdown !== null && (
          <CountdownBox seconds={countdown} srLabel={t('prep.seconds', { seconds: countdown })} />
        )}
      </section>
    </StageShell>
  )
}
