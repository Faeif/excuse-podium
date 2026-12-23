import { CREATE_TEXT_LIMITS } from '@ep/contracts'
import { type Dispatch, type SetStateAction, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearch } from 'wouter'
import { stages } from '../content.ts'
import { EpisodeCreateWizard } from '../features/create/EpisodeCreateWizard.tsx'
import { Input } from '../ui/Field.tsx'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

const STEPS = [
  { id: 1, labelKey: 'pages.create.step1Label' },
  { id: 2, labelKey: 'pages.create.step2Label' },
  { id: 3, labelKey: 'pages.create.step3Label' },
  { id: 4, labelKey: 'pages.create.step4Label' },
] as const

const STEP_TONE = {
  before: 'border-saved text-saved',
  current: 'border-ink bg-marquee text-ink',
  after: 'border-cream/20 text-cream-dim hover:text-cream',
} as const

const MAX_DIRECTOR_NOTES = 6

interface DirectorNote {
  id: number
  text: string
}

function DirectorNotesSection({
  notes,
  setNotes,
}: {
  notes: DirectorNote[]
  setNotes: Dispatch<SetStateAction<DirectorNote[]>>
}) {
  const { t } = useTranslation()
  const nextId = useRef(1)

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
            <Input
              value={note.text}
              maxLength={CREATE_TEXT_LIMITS.directorNote}
              aria-label={t('pages.create.directorNoteLabel', { n: index + 1 })}
              placeholder={t('pages.create.directorNotePlaceholder')}
              onChange={(e) => update(note.id, e.target.value)}
              className="flex-1"
            />
            <Button
              type="button"
              aria-label={t('pages.create.directorNoteRemove', { n: index + 1 })}
              onClick={() => remove(note.id)}
              variant="secondary"
              size="sm"
            >
              ✕
            </Button>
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

export function PartyCreatePage() {
  const { t } = useTranslation()
  const search = useSearch()
  const remixOf = new URLSearchParams(search).get('remixOf')
  const sourceStage = remixOf ? stages.find((s) => s.spec.id === remixOf) : null
  const [step, setStep] = useState<number>(1)
  const [notes, setNotes] = useState<DirectorNote[]>([{ id: 0, text: '' }])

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
          <nav
            aria-label={t('pages.create.stepsNavAria')}
            className="grid grid-cols-4 gap-2 max-sm:w-full sm:flex sm:flex-wrap"
          >
            {STEPS.map(({ id, labelKey }) => (
              <button
                key={id}
                type="button"
                aria-label={t(labelKey)}
                aria-current={id === step ? 'step' : undefined}
                onClick={() => setStep(id)}
                className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-pill border-2 px-4 font-display text-label font-bold focus-visible:outline-3 focus-visible:outline-cream ${STEP_TONE[id === step ? 'current' : id < step ? 'before' : 'after']}`}
              >
                <span aria-hidden="true" className="sm:hidden">
                  {id}
                </span>
                <span className="max-sm:hidden">{t(labelKey)}</span>
              </button>
            ))}
          </nav>
          <p className="w-full font-display text-lead font-bold text-marquee sm:hidden">
            {STEPS.filter(({ id }) => id === step).map(({ labelKey }) => t(labelKey))}
          </p>
        </header>

        <EpisodeCreateWizard
          step={step}
          onStepChange={setStep}
          remixTitle={sourceStage?.text.title}
          directorNotes={notes.map((note) => note.text)}
        />

        {step === 3 && <DirectorNotesSection notes={notes} setNotes={setNotes} />}
      </div>
    </StageFrame>
  )
}
