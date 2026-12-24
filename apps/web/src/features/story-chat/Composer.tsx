import { type ChatModels, STORY_CHAT_LIMITS, type StoryChatRequest } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ModelPicker } from './ModelPicker.tsx'
import type { StoryChat } from './useStoryChat.ts'

const IDEAS = ['opinion', 'funny', 'twist', 'harder', 'secret', 'shorter', 'dialogue'] as const

export interface ComposerProps {
  chat: StoryChat
  offer: ChatModels
  /** What is open next to the chat, and so what "only this" means. */
  target: { only: NonNullable<StoryChatRequest['only']>; name: string }
}

const chip =
  'min-h-11 shrink-0 cursor-pointer rounded-pill border-2 px-3 text-caption transition-colors focus-visible:outline-3 focus-visible:outline-cream'

/** One box for everything that goes with a message: the words, where they apply and who answers. */
export function Composer({ chat, offer, target }: ComposerProps) {
  const { t } = useTranslation('studio')
  const [text, setText] = useState('')
  const [isNarrow, setIsNarrow] = useState(false)
  const { isWorking } = chat
  const send = (words: string) => {
    if (!words.trim() || isWorking) return
    void chat.send({ text: words.trim(), only: isNarrow ? target.only : undefined })
    setText('')
  }
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        send(text)
      }}
    >
      {!isWorking && !text && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {IDEAS.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => send(t(`chat.ideas.${idea}`))}
              className={`${chip} border-cream/20 text-cream-dim hover:border-cream/50 hover:text-cream`}
            >
              {t(`chat.ideas.${idea}`)}
            </button>
          ))}
        </div>
      )}
      <div className="rounded-card border-2 border-cream/25 bg-ink-soft p-2 focus-within:border-marquee">
        <textarea
          rows={1}
          value={text}
          maxLength={STORY_CHAT_LIMITS.text}
          aria-label={t('chat.ask')}
          placeholder={t('chat.placeholder')}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Thai keyboards use Enter to accept a word too.
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            send(text)
          }}
          className="field-sizing-content max-h-40 min-h-11 w-full resize-none bg-transparent px-2 py-2 text-body text-cream outline-none placeholder:text-cream-dim"
        />
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={isNarrow}
            onClick={() => setIsNarrow(!isNarrow)}
            className={`${chip} max-w-36 truncate border-transparent text-cream-dim hover:text-cream aria-pressed:border-marquee aria-pressed:text-marquee`}
          >
            {isNarrow && <span aria-hidden="true">✓ </span>}
            {t('chat.only', { name: target.name })}
          </button>
          <span className="flex min-w-0 flex-1 justify-end">
            <ModelPicker offer={offer} />
          </span>
          {isWorking ? (
            <RoundButton label={t('chat.stop')} onClick={chat.stop}>
              <span className="size-3.5 bg-ink" />
            </RoundButton>
          ) : (
            <RoundButton label={t('chat.send')} disabled={!text.trim()}>
              ↑
            </RoundButton>
          )}
        </div>
      </div>
      <p className="text-center text-caption text-cream-dim">{t('chat.free')}</p>
    </form>
  )
}

/** Sends the form unless it is given something else to do. */
function RoundButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick?: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type={onClick ? 'button' : 'submit'}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-pill bg-marquee font-display text-heading font-black text-ink transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cream active:scale-95 motion-reduce:transition-none disabled:cursor-default disabled:bg-cream/15 disabled:text-cream-dim"
    >
      <span aria-hidden="true" className="contents">
        {children}
      </span>
    </button>
  )
}
