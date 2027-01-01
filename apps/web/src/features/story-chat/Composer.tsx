import { type ChatModels, STORY_CHAT_LIMITS, type StoryChatRequest } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AddMenu, type Extras } from './AddMenu.tsx'
import type { Step } from './chatLog.ts'
import { ModelPicker } from './ModelPicker.tsx'
import { ModePicker } from './ModePicker.tsx'
import type { StoryChat } from './useStoryChat.ts'

const IDEAS = ['opinion', 'funny', 'twist', 'harder', 'secret', 'shorter', 'dialogue'] as const

export interface ComposerProps {
  chat: StoryChat
  offer: ChatModels
  /** What the creator can still spend on the AI. Unknown until the wallet has loaded. */
  coins: number | null
  /** Play-only bonus coins shown as context when AI coins run out so users aren't confused. */
  playBonusCoins?: number | undefined
  onTopUp: () => void
  /** What is open next to the chat, and so what "only this" means. */
  target: { only: NonNullable<StoryChatRequest['only']>; name: string }
}

const NOTHING_EXTRA: Extras = { isNarrow: false, skills: [] }

const chip =
  'min-h-11 shrink-0 cursor-pointer rounded-pill border-2 px-3 text-caption transition-colors focus-visible:outline-3 focus-visible:outline-cream'

/** What the AI would do next. Nothing while it waits for an answer of its own. */
function ideasFor(steps: readonly Step[]): readonly string[] | undefined {
  if (steps.some(({ kind }) => kind === 'ask')) return []
  return steps.find((step) => step.kind === 'next')?.ideas
}

/** One box for everything that goes with a message: the words, where they apply and who answers. */
export function Composer({
  chat,
  offer,
  target,
  coins,
  playBonusCoins = 0,
  onTopUp,
}: ComposerProps) {
  const { t } = useTranslation('studio')
  const [text, setText] = useState('')
  const [extras, setExtras] = useState(NOTHING_EXTRA)
  const [isAdding, setIsAdding] = useState(false)
  const { isNarrow, skills } = extras
  const { isWorking, log } = chat
  const last = log.at(-1)
  const ideas =
    ideasFor(last?.from === 'ai' ? last.steps : []) ?? IDEAS.map((idea) => t(`chat.ideas.${idea}`))
  const send = (words: string) => {
    if (!words.trim() || isWorking) return
    void chat.send({
      text: words.trim(),
      only: isNarrow ? target.only : undefined,
      skills: [...skills],
    })
    setText('')
    setExtras({ ...extras, skills: [] })
  }
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        send(text)
      }}
    >
      {!isWorking && !text && ideas.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => send(idea)}
              className={`${chip} border-cream/20 text-cream-dim hover:border-cream/50 hover:text-cream`}
            >
              {idea}
            </button>
          ))}
        </div>
      )}
      <div className="rounded-card border-2 border-cream/25 bg-ink-soft p-2 focus-within:border-marquee">
        {(isNarrow || skills.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {isNarrow && (
              <Extra
                name={t('chat.only', { name: target.name })}
                onRemove={() => setExtras({ ...extras, isNarrow: false })}
              />
            )}
            {skills.map((id) => (
              <Extra
                key={id}
                name={t(`chat.skill.${id}.name`)}
                onRemove={() =>
                  setExtras({ ...extras, skills: skills.filter((one) => one !== id) })
                }
              />
            ))}
          </div>
        )}
        <textarea
          data-own-keys=""
          rows={1}
          value={text}
          maxLength={STORY_CHAT_LIMITS.text}
          aria-label={t('chat.ask')}
          placeholder={t('chat.placeholder')}
          onChange={({ target: { value } }) => {
            // A slash opens the skills, as in other chats.
            if (value === '/') setIsAdding(true)
            else setText(value)
          }}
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
            aria-label={t('chat.add.heading')}
            aria-haspopup="dialog"
            onClick={() => setIsAdding(true)}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-pill text-heading text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
          >
            <span aria-hidden="true">+</span>
          </button>
          <ModePicker />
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
      {coins !== null && (
        <div className="flex flex-col items-center gap-0.5 text-center">
          <p className="flex items-center justify-center gap-1 text-caption text-cream-dim tabular-nums">
            {t('chat.left', { count: coins })}
            <button
              type="button"
              onClick={onTopUp}
              className="min-h-11 cursor-pointer rounded-pill px-2 font-bold text-marquee hover:underline focus-visible:outline-3 focus-visible:outline-cream"
            >
              {t('chat.topUp')}
            </button>
          </p>
          {coins === 0 && playBonusCoins > 0 && (
            <p className="text-micro text-saved">
              {t('chat.playBonusOnlyNote', { bonus: playBonusCoins })}
            </p>
          )}
        </div>
      )}
      <AddMenu
        isOpen={isAdding}
        onClose={() => setIsAdding(false)}
        target={target.name}
        extras={extras}
        onChange={setExtras}
        onInsertPrompt={(snippet) =>
          setText((prev) => `${prev ? `${prev}\n` : ''}${snippet}`.slice(0, STORY_CHAT_LIMITS.text))
        }
      />
    </form>
  )
}

function Extra({ name, onRemove }: { name: string; onRemove: () => void }) {
  const { t } = useTranslation('studio')
  return (
    <button
      type="button"
      aria-label={t('chat.add.remove', { name })}
      onClick={onRemove}
      className={`${chip} max-w-full truncate border-marquee text-marquee`}
    >
      {name} <span aria-hidden="true">✕</span>
    </button>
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
