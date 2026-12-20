import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearch } from 'wouter'
import { stages } from '../content.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'
import { VoiceCloneStudio } from '../voice/VoiceCloneStudio.tsx'

const STEPS = [
  { id: 1, labelKey: 'pages.create.step1Label', descKey: 'pages.create.step1Desc' },
  { id: 2, labelKey: 'pages.create.step2Label', descKey: 'pages.create.step2Desc' },
  { id: 3, labelKey: 'pages.create.step3Label', descKey: 'pages.create.step3Desc' },
  { id: 4, labelKey: 'pages.create.step4Label', descKey: 'pages.create.step4Desc' },
] as const

const MAX_DIRECTOR_NOTES = 6
const MAX_DIRECTOR_NOTE_CHARS = 160

interface DirectorNote {
  id: number
  text: string
}

function DirectorNotesSection() {
  const { t } = useTranslation()
  const nextId = useRef(1)
  const [notes, setNotes] = useState<DirectorNote[]>([{ id: 0, text: '' }])

  const update = (id: number, text: string) =>
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, text } : n)))
  const remove = (id: number) => setNotes((prev) => prev.filter((n) => n.id !== id))
  const add = () => {
    const id = nextId.current++
    setNotes((prev) => (prev.length >= MAX_DIRECTOR_NOTES ? prev : [...prev, { id, text: '' }]))
  }

  return (
    <Card variant="surface" className="flex flex-col gap-3 border-logic">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-title font-extrabold text-cream">
          {t('pages.create.directorNotesTitle')}
        </h2>
        <Pill tone="logic">{t('pages.create.directorNotesLock')}</Pill>
      </div>
      <p className="text-small text-cream-dim">{t('pages.create.directorNotesLockBody')}</p>
      <ol className="flex flex-col gap-2">
        {notes.map((note, index) => (
          <li key={note.id} className="flex items-center gap-2">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-pill border-2 border-ink bg-logic font-display text-label font-black text-cream">
              {index + 1}
            </span>
            <input
              value={note.text}
              maxLength={MAX_DIRECTOR_NOTE_CHARS}
              aria-label={t('pages.create.directorNoteLabel', { n: index + 1 })}
              placeholder={t('pages.create.directorNotePlaceholder')}
              onChange={(e) => update(note.id, e.target.value)}
              className="min-h-11 flex-1 rounded-md border-2 border-ink-soft bg-ink px-3 py-2 text-small text-cream placeholder:text-cream-dim focus-visible:border-logic focus-visible:outline-none"
            />
            <button
              type="button"
              aria-label={t('pages.create.directorNoteRemove', { n: index + 1 })}
              onClick={() => remove(note.id)}
              className="flex size-11 shrink-0 items-center justify-center rounded-pill border-2 border-ink-soft font-display text-label font-bold text-cream-dim hover:border-onair hover:text-onair"
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={notes.length >= MAX_DIRECTOR_NOTES}
          onClick={add}
        >
          {t('pages.create.directorNoteAdd')}
        </Button>
        <span className="font-display text-micro font-bold tabular-nums text-cream-dim">
          {t('pages.create.directorNotesCount', { count: notes.length, max: MAX_DIRECTOR_NOTES })}
        </span>
      </div>
    </Card>
  )
}

export function CreatePage() {
  const { t } = useTranslation()
  const search = useSearch()
  const remixOf = new URLSearchParams(search).get('remixOf')
  const sourceStage = remixOf ? stages.find((s) => s.spec.id === remixOf) : null
  const [step, setStep] = useState<number>(1)
  const [showVoiceStudio, setShowVoiceStudio] = useState(false)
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

        <DirectorNotesSection />

        <Card variant="surface" className="flex flex-col gap-3 border-marquee">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-small text-cream-dim">{t('voiceClone.createEntryHint')}</p>
            <Button
              size="sm"
              variant={showVoiceStudio ? 'secondary' : 'primary'}
              onClick={() => setShowVoiceStudio((prev) => !prev)}
            >
              {showVoiceStudio
                ? t('voiceClone.createEntryToggleClose')
                : t('voiceClone.createEntryToggleOpen')}
            </Button>
          </div>
          {showVoiceStudio && <VoiceCloneStudio />}
        </Card>
      </div>
    </StageFrame>
  )
}
