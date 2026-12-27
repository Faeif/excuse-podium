import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { buttonClass } from '../../ui/Button.tsx'
import { updatePreferences } from '../settings/preferencesStore.ts'
import { Answer, type AnswerActions } from './Answer.tsx'
import { Composer, type ComposerProps } from './Composer.tsx'

interface ChatPanelProps extends ComposerProps, Omit<AnswerActions, 'onRetry' | 'onReply'> {
  /** Where to sign in, for someone who still has to. */
  signIn: string | null
}

const NEAR_END_PX = 80

/** Follows what is being written, until the reader scrolls up to read something else. */
function useFollow(news: readonly unknown[]) {
  const list = useRef<HTMLDivElement>(null)
  const wasAt = useRef(0)
  const [isFollowing, setIsFollowing] = useState(true)
  const toEnd = () => list.current?.scrollTo({ top: list.current.scrollHeight })
  // biome-ignore lint/correctness/useExhaustiveDependencies: anything new in the log scrolls it
  useEffect(() => {
    if (isFollowing) toEnd()
  }, [news, isFollowing])
  // Whoever sends something wants to see the answer.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new message, not a longer one
  useEffect(() => setIsFollowing(true), [news.length])
  const onScroll = () => {
    const box = list.current
    if (!box) return
    const isNearEnd = box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END_PX
    // Text that grows faster than it scrolls also leaves the end behind. Only going up is a reader.
    if (isNearEnd || box.scrollTop < wasAt.current) setIsFollowing(isNearEnd)
    wasAt.current = box.scrollTop
  }
  return { list, onScroll, isFollowing, follow: () => setIsFollowing(true) }
}

/** Say what the story should be, watch it change, and take back what you do not like. */
export function ChatPanel({
  chat,
  offer,
  target,
  signIn,
  coins,
  playBonusCoins,
  ...actions
}: ChatPanelProps) {
  const { t } = useTranslation('studio')
  const { log, isWorking } = chat
  const { list, onScroll, isFollowing, follow } = useFollow(log)
  return (
    <>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={list}
          role="log"
          aria-label={t('chat.log')}
          aria-busy={isWorking}
          onScroll={onScroll}
          // Positioned, or labels only read aloud escape it and make the whole panel scroll.
          className="relative flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pr-1"
        >
          {log.length === 0 && (
            <div className="my-auto flex flex-col gap-2 text-center">
              <h3 className="font-display text-heading font-black italic">{t('chat.hello')}</h3>
              <p className="text-body text-cream-dim">{t('chat.empty')}</p>
            </div>
          )}
          {log.map((entry) =>
            entry.from === 'creator' ? (
              <p
                key={entry.id}
                className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-card rounded-br-sm bg-ink-soft px-4 py-2.5 text-body"
              >
                {entry.text}
              </p>
            ) : (
              <Answer
                key={entry.id}
                entry={entry}
                isLast={entry === log.at(-1)}
                {...actions}
                onReply={(text, mode) => {
                  if (mode) updatePreferences({ chatMode: mode })
                  void chat.send({ text, ...(mode && { mode }) })
                }}
                onRetry={chat.retry}
                onGoOn={() => void chat.send({ text: t('chat.goOnOrder') })}
              />
            ),
          )}
        </div>
        {!isFollowing && (
          <button
            type="button"
            aria-label={t('chat.toEnd')}
            onClick={follow}
            className="absolute bottom-2 left-1/2 flex size-11 -translate-x-1/2 cursor-pointer items-center justify-center rounded-pill border-2 border-cream/30 bg-ink text-lead hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
          >
            <span aria-hidden="true">↓</span>
          </button>
        )}
      </div>
      {signIn ? (
        <Link href={signIn} className={buttonClass()}>
          {t('chat.signIn')}
        </Link>
      ) : (
        <Composer
          chat={chat}
          offer={offer}
          target={target}
          coins={coins}
          playBonusCoins={playBonusCoins}
          onTopUp={actions.onTopUp}
        />
      )}
    </>
  )
}
