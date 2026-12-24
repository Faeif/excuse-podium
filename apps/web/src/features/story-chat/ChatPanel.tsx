import { type ChatModels, STORY_CHAT_LIMITS, type StoryChatRequest } from '@ep/contracts'
import type { StoryChange } from '@ep/contracts/story-tools'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { TextArea } from '../../ui/Field.tsx'
import type { AiEntry, StopReason } from './chatLog.ts'
import { ModelPicker } from './ModelPicker.tsx'
import type { StoryChat } from './useStoryChat.ts'

const IDEAS = ['funny', 'twist', 'harder', 'secret', 'shorter', 'dialogue'] as const

interface ChatPanelProps {
  chat: StoryChat
  offer: ChatModels
  /** What is open next to the chat, and so what "only this" means. */
  target: { only: NonNullable<StoryChatRequest['only']>; name: string }
  /** Where to sign in, for someone who still has to. */
  signIn: string | null
  isLatest: (entry: AiEntry) => boolean
  onUndo: (entry: AiEntry) => void
  onShow: (change: StoryChange) => void
  onPlay: () => void
}

/** Say what the story should be, watch it change, and take back what you do not like. */
export function ChatPanel({ chat, offer, target, signIn, ...actions }: ChatPanelProps) {
  const { t } = useTranslation('studio')
  const { log, isWorking } = chat
  const end = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: anything new in the log scrolls it
  useEffect(() => {
    // Newer browsers answer with a promise, which an effect must not return.
    void end.current?.scrollIntoView({ block: 'nearest' })
  }, [log])
  return (
    <>
      <div
        role="log"
        aria-label={t('chat.log')}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto"
      >
        {log.length === 0 && <p className="text-body text-cream-dim">{t('chat.empty')}</p>}
        {log.map((entry) =>
          entry.from === 'creator' ? (
            <p
              key={entry.id}
              className="max-w-[90%] self-end whitespace-pre-wrap break-words rounded-md rounded-br-none bg-marquee px-3 py-2 text-body text-ink"
            >
              {entry.text}
            </p>
          ) : (
            <Answer
              key={entry.id}
              entry={entry}
              {...actions}
              onGoOn={() => void chat.send({ text: t('chat.goOnOrder') })}
            />
          ),
        )}
        <div ref={end} />
      </div>
      {signIn ? (
        <Link href={signIn} className={buttonClass()}>
          {t('chat.signIn')}
        </Link>
      ) : (
        <Composer chat={chat} offer={offer} target={target} isWorking={isWorking} />
      )}
    </>
  )
}

type AnswerProps = { entry: AiEntry } & Pick<
  ChatPanelProps,
  'isLatest' | 'onUndo' | 'onShow' | 'onPlay'
> & { onGoOn: () => void }

const UNFINISHED = new Set<StopReason>(['budget', 'too-long', 'failed', 'stopped'])

function Answer({ entry, isLatest, onUndo, onShow, onPlay, onGoOn }: AnswerProps) {
  const { t } = useTranslation('studio')
  const { text, changes, end } = entry
  const why = end && end.why !== 'done' ? t(`chat.why.${end.why}`) : ''
  const canGoOn = end && UNFINISHED.has(end.why) && changes.length > 0
  return (
    <div className="flex flex-col gap-2">
      {text && <p className="whitespace-pre-wrap break-words text-body">{text}</p>}
      {changes.length > 0 && <Changes changes={changes} onShow={onShow} />}
      {!end && (
        <p
          role="status"
          className="animate-pulse text-label text-marquee motion-reduce:animate-none"
        >
          {t(changes.length > 0 ? 'chat.workingOn' : 'chat.working')}
        </p>
      )}
      {why && (
        <p role="alert" className="text-label font-bold text-marquee">
          {why}
        </p>
      )}
      {end && (
        <div className="flex flex-wrap items-center gap-2">
          {isLatest(entry) && changes.length > 0 && (
            <>
              {canGoOn && (
                <Button size="sm" onClick={onGoOn}>
                  {t('chat.goOn')}
                </Button>
              )}
              <Button size="sm" variant={canGoOn ? 'secondary' : 'primary'} onClick={onPlay}>
                {t('chat.play')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onUndo(entry)}>
                {t('chat.undo')}
              </Button>
            </>
          )}
          {end.coins > 0 && (
            <span className="text-caption text-cream-dim">
              {end.model.replace(/^.*: /, '')} · {t('chat.coins', { count: end.coins })}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/** Changing one thing five times is one line for the reader. */
function lastPerItem(changes: readonly StoryChange[]): StoryChange[] {
  const byItem = new Map<string, StoryChange>()
  for (const change of changes) {
    const key = `${change.part}:${change.id}`
    const first = byItem.get(key)
    const did = first?.did === 'added' && change.did === 'changed' ? 'added' : change.did
    byItem.set(key, { ...change, did })
  }
  return [...byItem.values()]
}

function Changes({
  changes,
  onShow,
}: {
  changes: readonly StoryChange[]
  onShow: (change: StoryChange) => void
}) {
  const { t } = useTranslation('studio')
  return (
    <ul
      aria-label={t('chat.changes')}
      className="divide-y-2 divide-cream/10 overflow-hidden rounded-md border-2 border-cream/20 bg-ink-soft"
    >
      {lastPerItem(changes).map((change) => (
        <li key={`${change.part}:${change.id}`}>
          <button
            type="button"
            disabled={change.did === 'removed'}
            onClick={() => onShow(change)}
            className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-label hover:bg-ink focus-visible:outline-3 focus-visible:outline-cream disabled:pointer-events-none"
          >
            <span className="shrink-0 font-display font-bold text-marquee">
              {t(`chat.did.${change.did}`)}
              {t(`chat.part.${change.part}`)}
            </span>
            <span className="min-w-0 truncate">{change.part !== 'story' && change.name}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Composer({
  chat,
  offer,
  target,
  isWorking,
}: Pick<ChatPanelProps, 'chat' | 'offer' | 'target'> & { isWorking: boolean }) {
  const { t } = useTranslation('studio')
  const [text, setText] = useState('')
  const [isNarrow, setIsNarrow] = useState(false)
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
      {!isWorking && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Button
            size="sm"
            variant={isNarrow ? 'primary' : 'secondary'}
            aria-pressed={isNarrow}
            onClick={() => setIsNarrow(!isNarrow)}
            className="shrink-0"
          >
            {isNarrow && <span aria-hidden="true">✓</span>}
            {t('chat.only', { name: target.name })}
          </Button>
          {IDEAS.map((idea) => (
            <Button
              key={idea}
              size="sm"
              variant="secondary"
              onClick={() => send(t(`chat.ideas.${idea}`))}
              className="shrink-0"
            >
              {t(`chat.ideas.${idea}`)}
            </Button>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2">
        <TextArea
          rows={2}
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
        />
        {isWorking ? (
          <Button variant="danger" onClick={chat.stop}>
            {t('chat.stop')}
          </Button>
        ) : (
          <Button type="submit" disabled={!text.trim()}>
            {t('chat.send')}
          </Button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <ModelPicker offer={offer} />
        <span className="shrink-0 text-caption text-cream-dim">{t('chat.free')}</span>
      </div>
    </form>
  )
}
