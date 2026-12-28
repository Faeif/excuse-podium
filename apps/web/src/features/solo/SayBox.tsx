import { matchesLiveWord, type SoloTurnResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, SpeechComposer, Sticker, TextArea, WordChipGroup } from '../../ui/index.ts'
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
    <SpeechComposer
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) answer(text.trim(), false)
      }}
      hints={
        (say.must.length > 0 || say.banned.length > 0) && (
          <div
            id={words}
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 sm:gap-x-3 sm:gap-y-1.5"
          >
            <WordChipGroup
              label={t('bonusWords')}
              tone="saved"
              items={say.must.map(({ word, used }) => ({
                word,
                state: used ? 'used' : matchesLiveWord(text, word) ? 'matched' : 'idle',
              }))}
            />
            <WordChipGroup
              label={t('bannedWords')}
              tone="onair"
              items={say.banned.map((word) => ({
                word,
                state: matchesLiveWord(text, word) ? 'matched' : 'idle',
              }))}
            />
          </div>
        )
      }
      input={
        <>
          <TextArea
            ref={field}
            tone="paper"
            rows={1}
            value={text}
            maxLength={say.maxChars}
            readOnly={micBusy}
            aria-label={t('placeholder', { name: say.to })}
            aria-describedby={say.must.length > 0 || say.banned.length > 0 ? words : undefined}
            placeholder={
              mic.status === 'on' ? begin || t('mic.listening') : t('placeholder', { name: say.to })
            }
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
            className={`field-sizing-content max-h-24 min-h-11 resize-none px-3 ${isUnsaid ? 'pr-12' : ''}`}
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
        </>
      }
      actions={
        <>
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
            variant="primary"
            size="md"
            disabled={!ready}
            className="shrink-0 px-3 sm:px-5"
          >
            {t('send')}
          </Button>
        </>
      }
      error={problem ? t(`mic.${problem}`) : undefined}
    />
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
      <Button variant="saved" size="md" onClick={onStop} className="shrink-0 px-3 sm:px-5">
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
      className="shrink-0 px-3 sm:px-5"
    >
      <Sticker id="sticker.mic" size="xs" />
      {t(`mic.${waiting ?? 'start'}`)}
    </Button>
  )
}
