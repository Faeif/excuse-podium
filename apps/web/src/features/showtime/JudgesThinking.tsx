import type { Player } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { DefendantAvatar, StageShell } from './BroadcastChrome.tsx'

export function JudgesThinking({ stageTitle, speaker }: { stageTitle?: string; speaker?: Player }) {
  const { t } = useTranslation('cards')
  const reducedMotion = useReducedMotion()
  return (
    <StageShell stageTitle={stageTitle} showBackdrop>
      <div role="status" className="flex flex-col items-center gap-5 text-center">
        {speaker && (
          <motion.div
            animate={reducedMotion ? undefined : { rotate: [-3, 3, -3] }}
            transition={{ duration: 1.6, repeat: Number.POSITIVE_INFINITY }}
          >
            <DefendantAvatar
              name={speaker.displayName}
              avatarId={speaker.avatarId}
              seat={speaker.seat}
              size="xl"
            />
          </motion.div>
        )}
        <h1 className="font-display text-hero font-black italic text-cream">
          {t('record.judging')}
        </h1>
        {speaker && (
          <p className="text-title text-cream-dim">
            {t('record.judgingSpeaker', { name: speaker.displayName })}
          </p>
        )}
      </div>
    </StageShell>
  )
}
