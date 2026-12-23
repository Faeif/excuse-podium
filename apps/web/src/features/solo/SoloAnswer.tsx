import { matchesLiveWord, type SoloTurnResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { motion } from 'motion/react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { play } from '../../sfx/sfx.ts'
import { Button } from '../../ui/Button.tsx'
import { TextArea } from '../../ui/Field.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { canDictate } from './dictation.ts'
import { type MicState, useDictation } from './useDictation.ts'

type Answer = Extract<SoloTurnResponse['next'], { kind: 'answer' }>
type Say = NonNullable<Answer['say']>

const TONE = {
  sweet: { edge: 'border-t-drama', text: 'text-drama' },
  playful: { edge: 'border-t-chaos', text: 'text-chaos' },
  risky: { edge: 'border-t-onair', text: 'text-onair' },
  bold: { edge: 'border-t-saved', text: 'text-saved' },
} as const

interface SoloAnswerProps {
  storyId: string
  answer: Answer
  sending: boolean
  onPick: (option: number) => void
  onSay: (text: string) => void
}

export function SoloAnswer({ storyId, answer, sending, onPick, onSay }: SoloAnswerProps) {
  const { t } = useTranslation('solo')
  const [ownWords, setOwnWords] = useState(false)
  if (ownWords && answer.say) {
    return (
      <OwnWords
        storyId={storyId}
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
          <Sticker id="sticker.mic" size="xs" />
          {t('sayInstead')}
        </Button>
      )}
    </section>
  )
}

function OwnWords({
  storyId,
  say,
  sending,
  onSay,
  onBack,
}: {
  storyId: string
  say: Say
  sending: boolean
  onSay: (text: string) => void
  onBack: () => void
}) {
  const { t, i18n } = useTranslation('solo')
  const [text, setText] = useState('')
  const [hasMic] = useState(canDictate)
  const { mic, start, stop } = useDictation(storyId, normalizeLocale(i18n.language), (heard) =>
    setText(heard.slice(0, say.maxChars)),
  )
  const micBusy = mic.status === 'opening' || mic.status === 'on' || mic.status === 'finishing'
  const box = useRef<HTMLTextAreaElement>(null)
  const rules = useId()
  const ready = text.trim().length > 0 && !sending && !micBusy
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
                disabled={used || micBusy}
                onClick={() => addWord(word)}
                className={`min-h-11 cursor-pointer rounded-pill border-2 px-3 font-display text-label font-bold enabled:hover:bg-saved enabled:hover:text-ink focus-visible:outline-3 focus-visible:outline-cream disabled:cursor-default ${used ? 'border-cream/20 text-muted line-through' : matchesLiveWord(text, word) ? 'border-saved bg-saved text-ink' : 'border-saved text-cream'}`}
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
        readOnly={micBusy}
        autoFocus={!hasMic}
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
      {hasMic && (
        <MicButton
          mic={mic}
          disabled={sending}
          onStart={start}
          onStop={stop}
          retake={text !== ''}
        />
      )}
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

function MicButton({
  mic,
  disabled,
  retake,
  onStart,
  onStop,
}: {
  mic: MicState
  disabled: boolean
  retake: boolean
  onStart: () => void
  onStop: () => void
}) {
  const { t } = useTranslation('solo')
  const problem = mic.status === 'failed' || mic.status === 'silent' ? mic.status : null
  return (
    <div className="flex flex-col gap-2">
      {mic.status === 'on' ? (
        <Button size="lg" variant="saved" onClick={onStop}>
          <span
            aria-hidden="true"
            className="size-3 animate-pulse rounded-pill bg-onair motion-reduce:animate-none"
          />
          {t('mic.stop', { left: mic.left })}
        </Button>
      ) : (
        <Button
          size="lg"
          disabled={disabled || mic.status === 'opening' || mic.status === 'finishing'}
          onClick={onStart}
        >
          <Sticker id="sticker.mic" size="xs" />
          {t(
            mic.status === 'opening' || mic.status === 'finishing'
              ? `mic.${mic.status}`
              : retake
                ? 'mic.again'
                : 'mic.start',
          )}
        </Button>
      )}
      {problem && (
        <p role="alert" className="text-center text-small text-cream">
          {t(`mic.${problem}`)}
        </p>
      )}
    </div>
  )
}
