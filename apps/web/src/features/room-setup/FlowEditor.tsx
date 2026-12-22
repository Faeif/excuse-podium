import type { AssetId } from '@ep/assets'
import type { RoundFlow } from '@ep/contracts'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { defaultFlow, moveStep, toggleStep } from './flow.ts'

const STEP_STICKER = {
  SABOTAGE: 'sticker.tornado',
  CHALLENGE: 'sticker.dice',
  PREP: 'sticker.hourglass',
  TWIST: 'sticker.sparkles',
} as const satisfies Record<RoundFlow[number], AssetId>

const FIXED_ROW =
  'flex min-h-11 items-center rounded-md border-2 border-dashed border-cream/25 px-3 text-small text-cream-dim'

export function FlowEditor({
  flow,
  onChange,
}: {
  flow: RoundFlow
  onChange: (flow: RoundFlow) => void
}) {
  const { t } = useTranslation('entry')
  const { t: tCards } = useTranslation('cards')
  const reducedMotion = useReducedMotion()
  const removed = defaultFlow.filter((step) => !flow.includes(step))

  return (
    <details className="rounded-card border-2 border-cream/20 bg-ink-soft p-3 text-cream">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 font-bold">
        {t('flow.title')}
        <span className="text-small font-normal text-cream-dim">
          {flow.map((step) => tCards(`phase.${step}`)).join(' → ')}
        </span>
      </summary>
      <ol className="mt-3 flex flex-col gap-2">
        <li className={FIXED_ROW}>{t('flow.first')}</li>
        <AnimatePresence initial={false}>
          {flow.map((step, index) => {
            const name = tCards(`phase.${step}`)
            return (
              <motion.li
                key={step}
                layout={reducedMotion ? false : 'position'}
                exit={reducedMotion ? undefined : { opacity: 0 }}
                className="flex items-center gap-2 rounded-md border-2 border-ink bg-paper p-1 pl-3 text-ink"
              >
                <Sticker id={STEP_STICKER[step]} size="sm" />
                <span className="min-w-0 flex-1 font-display text-body font-bold">{name}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-11 px-0! text-ink!"
                  aria-label={t('flow.up', { step: name })}
                  disabled={index === 0}
                  onClick={() => onChange(moveStep(flow, step, -1))}
                >
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-11 px-0! text-ink!"
                  aria-label={t('flow.down', { step: name })}
                  disabled={index === flow.length - 1}
                  onClick={() => onChange(moveStep(flow, step, 1))}
                >
                  ↓
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-11 px-0! text-ink!"
                  aria-label={t('flow.remove', { step: name })}
                  disabled={flow.length === 1}
                  onClick={() => onChange(toggleStep(flow, step))}
                >
                  ×
                </Button>
              </motion.li>
            )
          })}
        </AnimatePresence>
        <li className={FIXED_ROW}>{t('flow.last')}</li>
      </ol>
      {removed.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {removed.map((step) => (
            <Button
              key={step}
              size="sm"
              variant="secondary"
              aria-label={t('flow.add', { step: tCards(`phase.${step}`) })}
              onClick={() => onChange(toggleStep(flow, step))}
            >
              + {tCards(`phase.${step}`)}
            </Button>
          ))}
        </div>
      )}
    </details>
  )
}
