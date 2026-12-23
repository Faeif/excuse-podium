import type { SoloBeat, SoloTurnResponse } from '@ep/contracts'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { SoloAnswer } from '../features/solo/SoloAnswer.tsx'
import { SoloEnding } from '../features/solo/SoloEnding.tsx'
import { SoloHud } from '../features/solo/SoloHud.tsx'
import { SoloLine, SoloStage } from '../features/solo/SoloStage.tsx'
import { useSoloGame } from '../features/solo/useSoloGame.ts'
import { play } from '../sfx/sfx.ts'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

export function SoloPlayPage() {
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation('solo')
  const { game, restart, decide, readTo } = useSoloGame(id)

  if (game.status !== 'playing') {
    return (
      <StageFrame>
        <div role="status" className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="font-display text-title font-bold text-cream">{t(game.status)}</p>
          {game.status === 'failed' && <Button onClick={restart}>{t('retry')}</Button>}
          {game.status === 'missing' && (
            <Link href="/episodes" className={buttonClass()}>
              {t('browse')}
            </Link>
          )}
        </div>
      </StageFrame>
    )
  }

  const { turn, beat, sending, newEnding } = game
  const { next, beats } = turn
  const line = beats[beat]
  return (
    <SoloStage turn={turn} beat={beat} header={<SoloHud storyId={id} turn={turn} />}>
      {!line && next.kind === 'ending' ? (
        <SoloEnding storyId={id} ending={next} isNew={newEnding} onRestart={restart} />
      ) : (
        <div className="flex flex-col items-center gap-3 p-3 pb-5 md:p-6">
          <Verdict turn={turn} beat={beat} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${turn.state.nodeId}-${beat}`}
              aria-live="polite"
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="flex w-full max-w-5xl flex-col items-center"
            >
              <SoloLine turn={turn} beat={line as SoloBeat} />
            </motion.div>
          </AnimatePresence>
          {next.kind === 'answer' && beat >= beats.length - 1 ? (
            <>
              {sending === 'failed' && (
                <p role="alert" className="text-body text-onair">
                  {t('sendFailed')}
                </p>
              )}
              <SoloAnswer
                key={turn.state.nodeId}
                storyId={id}
                answer={next}
                sending={sending === 'yes'}
                onPick={(option) => decide({ kind: 'choice', option })}
                onSay={(text) => decide({ kind: 'say', text })}
              />
            </>
          ) : (
            <NextLine
              onNext={() => {
                play('tap')
                readTo(beat + 1)
              }}
            />
          )}
        </div>
      )}
    </SoloStage>
  )
}

/** The whole stage is a tap target; it stays apart from the button, which moves on hover. */
function NextLine({ onNext }: { onNext: () => void }) {
  const { t } = useTranslation('solo')
  return (
    <>
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={onNext}
        className="absolute inset-0 z-10 cursor-pointer"
      />
      <Button size="lg" autoFocus className="relative z-10" onClick={onNext}>
        {t('next')}
      </Button>
    </>
  )
}

/** Tells the player whether their own words worked and which rule decided it. */
function Verdict({ turn, beat }: { turn: SoloTurnResponse; beat: number }) {
  const { t } = useTranslation('solo')
  const { verdict } = turn
  if (!verdict || beat > 1) return null
  return (
    <motion.p
      role="status"
      initial={{ scale: 1.8, rotate: 6, opacity: 0 }}
      animate={{ scale: 1, rotate: -2, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 20 }}
      className={`rounded-md border-3 border-ink px-4 py-2 font-display text-lead font-black ${verdict.believed ? 'bg-saved text-ink' : 'bg-onair text-cream'}`}
    >
      {verdict.believed
        ? t('believed', { word: verdict.word })
        : t(`doubted.${verdict.reason ?? 'not-convincing'}`, { word: verdict.word })}
    </motion.p>
  )
}
