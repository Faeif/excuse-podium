import { REPORT_KINDS } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { reportStory } from './listings.ts'

const NOTE_LETTERS = 300

/** Lets anyone tell the reviewers that something is wrong with a story. */
export function ReportStory({ slug }: { slug: string }) {
  const { t } = useTranslation('create')
  const [isOpen, setIsOpen] = useState(false)
  const [kind, setKind] = useState<(typeof REPORT_KINDS)[number]>()
  const [note, setNote] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const send = async () => {
    if (!kind) return
    setState('sending')
    const text = note.replace(/\s+/g, ' ').trim()
    await reportStory(slug, { kind, ...(text && { note: text }) }).then(
      () => setState('sent'),
      () => setState('failed'),
    )
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="min-h-11 cursor-pointer text-label text-cream-dim underline"
      >
        {t('report.open')}
      </button>
      <Modal open={isOpen} title={t('report.heading')} onClose={() => setIsOpen(false)}>
        {state === 'sent' ? (
          <p role="status">{t('report.sent')}</p>
        ) : (
          <>
            <Choice
              label={t('report.kind')}
              value={kind}
              options={REPORT_KINDS.map((value) => ({ value, label: t(`report.kinds.${value}`) }))}
              onPick={setKind}
            />
            <label className="flex flex-col gap-1 font-display text-caption font-bold text-cream-dim">
              {t('report.note')}
              <textarea
                rows={3}
                maxLength={NOTE_LETTERS}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="rounded-md border-2 border-cream/20 bg-ink p-3 font-body text-body font-normal text-cream focus-visible:outline-3 focus-visible:outline-cream"
              />
            </label>
            {state === 'failed' && (
              <p role="alert" className="text-label font-bold text-onair">
                {t('report.failed')}
              </p>
            )}
            <Button disabled={!kind || state === 'sending'} onClick={() => void send()}>
              {t('report.send')}
            </Button>
          </>
        )}
      </Modal>
    </>
  )
}
