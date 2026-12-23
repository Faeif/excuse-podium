import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { play } from '../../sfx/sfx.ts'
import { Button } from '../../ui/Button.tsx'
import { TextArea } from '../../ui/Field.tsx'
import { Sticker } from '../../ui/Sticker.tsx'

type Answer = Extract<SoloTurnResponse['next'], { kind: 'answer' }>
type Say = NonNullable<Answer['say']>

const TONE = {
  sweet: { edge: 'border-t-drama', text: 'text-drama' },
  playful: { edge: 'border-t-chaos', text: 'text-chaos' },
  risky: { edge: 'border-t-onair', text: 'text-onair' },
  bold: { edge: 'border-t-saved', text: 'text-saved' },
} as const

interface SoloAnswerProps {
  answer: Answer
  sending: boolean
  onPick: (option: number) => void
  onSay: (text: string) => void
}

export function SoloAnswer({ answer, sending, onPick, onSay }: SoloAnswerProps) {
  const { t } = useTranslation('solo')
  const [ownWords, setOwnWords] = useState(false)
  if (ownWords && answer.say) {
    return (
      <OwnWords
        say={answer.say}
        sending={sending}
        onSay={onSay}
        onBack={() => setOwnWords(false)}
      />
    )
  }
  return (
    <section aria-label={answer.prompt} className="flex w-full max-w-5xl flex-col gap-2">
      <p className="self-start rounded-md bg-ink/85 px-3 py-1 font-display text-label font-bold text-marquee">
        {answer.prompt}
      </p>
      <ul className="grid gap-2 md:auto-cols-fr md:grid-flow-col">
        {answer.options.map(({ index, label, tone }) => (
          <motion.li
            key={label}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26, delay: index * 0.06 }}
          >
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                play('tap')
                onPick(index)
              }}
              className={`flex size-full min-h-13 cursor-pointer flex-col justify-center gap-0.5 rounded-md border-2 border-t-4 border-cream/20 bg-ink-soft px-4 py-2 text-left text-body text-cream transition-[translate,border-color] duration-fast hover:-translate-y-0.5 hover:border-cream focus-visible:outline-3 focus-visible:outline-cream active:translate-y-0.5 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none ${tone ? TONE[tone].edge : ''}`}
            >
              {tone && (
                <span className={`font-display text-caption font-bold ${TONE[tone].text}`}>
                  {t(`tone.${tone}`)}
                </span>
              )}
              {label}
            </button>
          </motion.li>
        ))}
      </ul>
      {answer.say && (
        <Button variant="danger" disabled={sending} onClick={() => setOwnWords(true)}>
          <Sticker id="sticker.pencil" size="xs" />
          {t('sayInstead')}
        </Button>
      )}
    </section>
  )
}

function OwnWords({
  say,
  sending,
  onSay,
  onBack,
}: {
  say: Say
  sending: boolean
  onSay: (text: string) => void
  onBack: () => void
}) {
  const { t } = useTranslation('solo')
  const [text, setText] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)
  const rules = useId()
  const ready = text.trim().length > 0 && !sending
  const addWord = (word: string) => {
    setText((current) => `${current}${current && !current.endsWith(' ') ? ' ' : ''}${word}`)
    box.current?.focus()
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) onSay(text.trim())
      }}
      className="flex w-full max-w-3xl flex-col gap-3 rounded-card border-2 border-cream/20 bg-ink-soft p-4"
    >
      <div id={rules} className="flex flex-col gap-2">
        <p className="font-display text-label font-bold text-saved">{t('mustWords')}</p>
        <ul className="flex flex-wrap gap-2">
          {say.must.map(({ word, used }) => (
            <li key={word}>
              <button
                type="button"
                disabled={used}
                onClick={() => addWord(word)}
                className="min-h-11 cursor-pointer rounded-pill border-2 border-saved px-3 font-display text-label font-bold text-cream hover:bg-saved hover:text-ink focus-visible:outline-3 focus-visible:outline-cream disabled:cursor-default disabled:border-cream/20 disabled:bg-transparent disabled:text-muted disabled:line-through"
              >
                {word}
              </button>
            </li>
          ))}
        </ul>
        <p className="text-small text-cream-dim">
          <strong className="font-display text-onair">{t('bannedWords')}</strong>{' '}
          {say.banned.join(' · ')}
        </p>
      </div>
      <TextArea
        ref={box}
        rows={2}
        value={text}
        maxLength={say.maxChars}
        autoFocus
        aria-label={t('placeholder', { name: say.to })}
        aria-describedby={rules}
        placeholder={t('placeholder', { name: say.to })}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
          event.preventDefault()
          event.currentTarget.form?.requestSubmit()
        }}
        className="resize-none text-lead"
      />
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          {t('backToPick')}
        </Button>
        <Button type="submit" variant="danger" disabled={!ready}>
          {sending ? t('thinking', { name: say.to }) : t('send')}
        </Button>
      </div>
    </form>
  )
}
