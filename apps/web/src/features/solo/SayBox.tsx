import { matchesLiveWord, type SoloTurnResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { TextArea } from '../../ui/Field.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { canDictate } from './dictation.ts'
import { dropFirstWords, readFirstWords } from './firstWords.ts'
import { Starters } from './Starters.tsx'
import type { PlayedStory } from './soloApi.ts'
import { type MicState, useDictation } from './useDictation.ts'

export type Say = NonNullable<Extract<SoloTurnResponse['next'], { kind: 'answer' }>['say']>

interface SayBoxProps {
  story: PlayedStory
  say: Say
  sending: boolean
  /** Opens the microphone without a tap, for a player who is already talking. */
  handsFree: boolean
  /** The room goes quiet while the microphone is open, or it would hear the music. */
  onListening: (listening: boolean) => void
  onSay: (text: string, spoken: boolean) => void
}

/** Speak or type to the character. Speaking sends itself when the player stops talking. */
export function SayBox({ story, say, sending, handsFree, onListening, onSay }: SayBoxProps) {
  const { t, i18n } = useTranslation('solo')
  const [text, setText] = useState(() => readFirstWords(story.id).slice(0, say.maxChars))
  /** What they were given to begin with. By itself it is no answer yet. */
  const [begin, setBegin] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const [hasMic] = useState(canDictate)
  const { mic, start, stop } = useDictation(story, normalizeLocale(i18n.language), {
    onText: (heard) => setText(heard.slice(0, say.maxChars)),
    onDone: (heard) => answer(heard.slice(0, say.maxChars), true),
  })
  function answer(words: string, spoken: boolean) {
    dropFirstWords()
    onSay(words, spoken)
  }
  const micBusy = mic.status === 'opening' || mic.status === 'on' || mic.status === 'finishing'
  const words = useId()
  const isUnsaid = text.trim() === '' || text === begin
  const ready = !isUnsaid && !sending && !micBusy
  const problem = mic.status === 'failed' || mic.status === 'silent' ? mic.status : null

  const listen = () => {
    setText('')
    void start()
  }
  useEffect(() => {
    if (!micBusy) return
    onListening(true)
    return () => onListening(false)
  }, [micBusy, onListening])

  const listenRef = useRef(listen)
  listenRef.current = listen
  useEffect(() => {
    if (handsFree) listenRef.current()
  }, [handsFree])

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) answer(text.trim(), false)
      }}
      className="flex w-full flex-col gap-2"
    >
      <WordHints id={words} say={say} text={text} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="relative min-w-0 flex-1">
          <TextArea
            ref={field}
            rows={1}
            value={text}
            maxLength={say.maxChars}
            readOnly={micBusy}
            aria-label={t('placeholder', { name: say.to })}
            aria-describedby={words}
            placeholder={
              mic.status === 'on' ? begin || t('mic.listening') : t('placeholder', { name: say.to })
            }
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
            className={`field-sizing-content max-h-28 min-h-13 resize-none text-lead ${isUnsaid ? 'pr-13' : ''}`}
          />
          {isUnsaid && !micBusy && (
            <Starters
              current={begin}
              disabled={sending}
              onPick={(next) => {
                setBegin(next)
                setText(next)
                field.current?.focus()
              }}
            />
          )}
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2">
          {hasMic && (
            <MicButton
              mic={mic}
              prominent={!ready}
              disabled={sending}
              onStart={listen}
              onStop={stop}
            />
          )}
          <Button
            type="submit"
            variant={ready ? 'danger' : 'secondary'}
            size="md"
            disabled={!ready}
            className="min-w-24 flex-1 sm:flex-none"
          >
            {t('send')}
          </Button>
        </div>
      </div>
      {problem && (
        <p role="alert" className="text-small text-cream">
          {t(`mic.${problem}`)}
        </p>
      )}
    </form>
  )
}

function WordHints({ id, say, text }: { id: string; say: Say; text: string }) {
  const { t } = useTranslation('solo')
  return (
    <div id={id} className="flex flex-col gap-0.5 text-small md:flex-row md:gap-4">
      {say.must.length > 0 && (
        <p className="overflow-x-auto whitespace-nowrap text-cream">
          <strong className="font-display text-saved">{t('bonusWords')}</strong>{' '}
          {say.must.map(({ word, used }) => (
            <span
              key={word}
              className={`mr-1 inline-block rounded-md px-1.5 ${used ? 'text-muted line-through' : matchesLiveWord(text, word) ? 'bg-saved text-ink' : 'bg-ink-soft'}`}
            >
              {word}
            </span>
          ))}
        </p>
      )}
      {say.banned.length > 0 && (
        <p className="overflow-x-auto whitespace-nowrap text-cream-dim">
          <strong className="font-display text-onair">{t('bannedWords')}</strong>{' '}
          {say.banned.join(' · ')}
        </p>
      )}
    </div>
  )
}

function MicButton({
  mic,
  prominent,
  disabled,
  onStart,
  onStop,
}: {
  mic: MicState
  prominent: boolean
  disabled: boolean
  onStart: () => void
  onStop: () => void
}) {
  const { t } = useTranslation('solo')
  if (mic.status === 'on') {
    return (
      <Button variant="saved" size="md" onClick={onStop} className="flex-1 sm:flex-none">
        <span
          aria-hidden="true"
          className="size-3 animate-pulse rounded-pill bg-onair motion-reduce:animate-none"
        />
        {t('mic.stop', { left: mic.left })}
      </Button>
    )
  }
  const waiting = mic.status === 'opening' || mic.status === 'finishing' ? mic.status : null
  return (
    <Button
      variant={prominent ? 'danger' : 'secondary'}
      size="md"
      disabled={disabled || waiting !== null}
      onClick={onStart}
      className="flex-1 sm:flex-none"
    >
      <Sticker id="sticker.mic" size="xs" />
      {t(`mic.${waiting ?? 'start'}`)}
    </Button>
  )
}
