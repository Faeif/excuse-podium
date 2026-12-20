import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearch } from 'wouter'
import { stages } from '../content.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

const STEPS = [
  { id: 1, labelKey: 'pages.create.step1Label', descKey: 'pages.create.step1Desc' },
  { id: 2, labelKey: 'pages.create.step2Label', descKey: 'pages.create.step2Desc' },
  { id: 3, labelKey: 'pages.create.step3Label', descKey: 'pages.create.step3Desc' },
  { id: 4, labelKey: 'pages.create.step4Label', descKey: 'pages.create.step4Desc' },
] as const

export function CreatePage() {
  const { t } = useTranslation()
  const search = useSearch()
  const remixOf = new URLSearchParams(search).get('remixOf')
  const sourceStage = remixOf ? stages.find((s) => s.spec.id === remixOf) : null
  const [step, setStep] = useState<number>(1)
  const currentStep = STEPS[step - 1] ?? STEPS[0]

  return (
    <StageFrame>
      <div className="flex flex-col gap-6">
        {sourceStage && (
          <Card
            variant="surface"
            className="flex flex-wrap items-center justify-between gap-2 border-marquee"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="marquee">{t('pages.create.remixBadge')}</Pill>
              <p className="font-display text-label font-bold text-cream">
                {t('pages.create.remixBanner', { title: sourceStage.text.title })}
              </p>
            </div>
          </Card>
        )}

        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-display font-black italic text-cream">
            {sourceStage ? t('pages.create.titleRemix') : t('pages.create.titleNew')}
          </h1>
          <nav aria-label={t('pages.create.stepsNavAria')} className="flex flex-wrap gap-2">
            {STEPS.map((s) => (
              <Button
                key={s.id}
                size="sm"
                variant={step === s.id ? 'primary' : 'secondary'}
                onClick={() => setStep(s.id)}
              >
                {t(s.labelKey)}
              </Button>
            ))}
          </nav>
        </header>

        {/* [GP-07] Teammate slot: replace step panels with full Create forms, AI Draft, VoiceProfile picker, Story Board, and Publish */}
        <Card variant="stage" className="flex min-h-72 flex-col justify-between gap-4">
          <div>
            <Pill tone="logic">{t('pages.create.stepCounter', { step })}</Pill>
            <h2 className="mt-3 font-display text-title font-extrabold text-marquee">
              {t(currentStep.labelKey)}
            </h2>
            <p className="mt-2 text-body text-cream-dim">{t(currentStep.descKey)}</p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              disabled={step === 1}
              onClick={() => setStep((prev) => Math.max(1, prev - 1))}
            >
              {t('common.prevStep')}
            </Button>
            <Button
              variant="primary"
              disabled={step === 4}
              onClick={() => setStep((prev) => Math.min(4, prev + 1))}
            >
              {t('common.nextStep')}
            </Button>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
