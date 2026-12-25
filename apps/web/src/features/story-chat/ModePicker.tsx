import { CHAT_MODES } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tick } from '../../ui/Choice.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { updatePreferences, usePreferences } from '../settings/preferencesStore.ts'

/** Whether the AI gets going, lays out a plan first, or thinks the idea through with you. */
export function ModePicker() {
  const { t } = useTranslation('studio')
  const { chatMode } = usePreferences()
  const [isOpen, setIsOpen] = useState(false)
  const name = t(`chat.mode.${chatMode}.name`)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t('chat.mode.button', { name })}
        onClick={() => setIsOpen(true)}
        className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-pill border-2 px-3 text-caption transition-colors focus-visible:outline-3 focus-visible:outline-cream ${chatMode === 'auto' ? 'border-cream/20 text-cream-dim hover:text-cream' : 'border-marquee text-marquee'}`}
      >
        {name}
        <span aria-hidden="true">▾</span>
      </button>
      <Modal open={isOpen} title={t('chat.mode.heading')} onClose={() => setIsOpen(false)}>
        <div className="flex flex-col gap-2">
          {CHAT_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={mode === chatMode}
              onClick={() => {
                updatePreferences({ chatMode: mode })
                setIsOpen(false)
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md border-2 border-cream/15 bg-ink px-4 py-3 text-left hover:border-cream/50 focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-display text-body font-bold">
                  {t(`chat.mode.${mode}.name`)}
                </span>
                <span className="block text-caption text-cream-dim">
                  {t(`chat.mode.${mode}.about`)}
                </span>
              </span>
              {mode === chatMode && <Tick />}
            </button>
          ))}
        </div>
      </Modal>
    </>
  )
}
