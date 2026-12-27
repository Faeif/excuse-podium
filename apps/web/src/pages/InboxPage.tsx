import { assetUrl, hasAsset } from '@ep/assets'
import type { CharacterThread } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { loginPath } from '../features/entry/returnPath.ts'
import { fetchInbox, replyInbox } from '../features/solo/extrasApi.ts'
import { readSavedPlayerName } from '../lib/storyFormat.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { RowBones } from '../ui/Bones.tsx'
import { Button, buttonClass } from '../ui/Button.tsx'
import { Input } from '../ui/Field.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { Sticker } from '../ui/Sticker.tsx'

type InboxState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'failed' }
  | { status: 'ready'; threads: CharacterThread[] }

export function InboxPage() {
  const { t, i18n } = useTranslation('solo')
  const locale = normalizeLocale(i18n.language)
  const [state, setState] = useState<InboxState>({ status: 'loading' })
  const [activeStory, setActiveStory] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt retries load
  useEffect(() => {
    let active = true
    setState({ status: 'loading' })
    fetchInbox(locale).then(
      (res) => {
        if (!active) return
        if (res === 'signedOut') setState({ status: 'signedOut' })
        else {
          setState({ status: 'ready', threads: res.threads })
          setActiveStory((cur) => cur ?? res.threads[0]?.story ?? null)
        }
      },
      () => active && setState({ status: 'failed' }),
    )
    return () => {
      active = false
    }
  }, [locale, attempt])

  const selected =
    state.status === 'ready'
      ? (state.threads.find((item) => item.story === activeStory) ?? state.threads[0] ?? null)
      : null

  async function onSend(event: FormEvent) {
    event.preventDefault()
    if (!selected || !draft.trim() || sending) return
    setSending(true)
    setSendError(false)
    try {
      const playerName = readSavedPlayerName()
      const updated = await replyInbox(selected.story, {
        locale,
        text: draft.trim(),
        ...(playerName && { playerName }),
      })
      setState((prev) =>
        prev.status !== 'ready'
          ? prev
          : {
              status: 'ready',
              threads: prev.threads.map((item) => (item.story === updated.story ? updated : item)),
            },
      )
      setDraft('')
    } catch {
      setSendError(true)
    } finally {
      setSending(false)
    }
  }

  return (
    <StageFrame wide>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Sticker id="sticker.chat" size="md" />
              <h1 className="font-display text-display font-black text-cream italic">
                {t('inbox.title')}
              </h1>
            </div>
            <p className="max-w-2xl text-body text-cream-dim">{t('inbox.subtitle')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/trophies" className={buttonClass('secondary')}>
              {t('keepsake.nav')}
            </Link>
            <Link href="/episodes" className={buttonClass('primary')}>
              {t('inbox.emptyCta')}
            </Link>
          </div>
        </header>

        {state.status === 'loading' && (
          <RowBones label={t('loading')} count={4} className="flex flex-col gap-3" />
        )}

        {state.status === 'signedOut' && (
          <div className="flex flex-col items-center gap-4 rounded-card border-3 border-dashed border-cream/25 px-6 py-14 text-center">
            <Sticker id="sticker.chat" size="lg" />
            <p className="max-w-md text-lead text-cream-dim">{t('inbox.signIn')}</p>
            <Link href={loginPath('/inbox')} className={buttonClass('primary', 'lg')}>
              {t('inbox.signInCta')}
            </Link>
          </div>
        )}

        {state.status === 'failed' && (
          <div role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="text-lead text-onair">{t('failed')}</p>
            <Button onClick={() => setAttempt((n) => n + 1)}>{t('retry')}</Button>
          </div>
        )}

        {state.status === 'ready' && state.threads.length === 0 && (
          <div className="flex flex-col items-center gap-4 rounded-card border-3 border-dashed border-cream/25 px-6 py-14 text-center">
            <Sticker id="sticker.chat" size="lg" />
            <p className="max-w-md text-lead text-cream-dim">{t('inbox.empty')}</p>
            <Link href="/episodes" className={buttonClass('primary', 'lg')}>
              {t('inbox.emptyCta')}
            </Link>
          </div>
        )}

        {state.status === 'ready' && selected && (
          <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <ul className="flex flex-col gap-2">
              {state.threads.map((thread) => {
                const isSelected = thread.story === selected.story
                const latest = thread.messages.at(-1)
                return (
                  <li key={thread.story}>
                    <button
                      type="button"
                      onClick={() => setActiveStory(thread.story)}
                      className={`flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-card border-2 p-3 text-left transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
                        isSelected
                          ? 'border-marquee bg-ink-soft'
                          : 'border-cream/15 bg-ink-soft/60 hover:border-cream/40'
                      }`}
                    >
                      {hasAsset(thread.portrait) && (
                        <img
                          src={assetUrl(thread.portrait, 256)}
                          alt=""
                          className="size-12 shrink-0 rounded-pill border-2 border-cream/20 bg-ink object-cover object-top"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-label font-black text-cream">
                          {thread.characterName}
                        </p>
                        <p className="truncate text-caption text-cream-dim">
                          {latest?.body ?? thread.storyTitle}
                        </p>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>

            <section className="flex flex-col gap-4 rounded-card border-3 border-cream/15 bg-ink-soft p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream/15 pb-3">
                <div className="flex items-center gap-3">
                  {hasAsset(selected.portrait) && (
                    <img
                      src={assetUrl(selected.portrait, 256)}
                      alt={selected.characterName}
                      className="size-12 shrink-0 rounded-pill border-2 border-marquee bg-ink object-cover object-top"
                    />
                  )}
                  <div>
                    <h2 className="font-display text-title font-black text-cream">
                      {selected.characterName}
                    </h2>
                    <p className="text-caption text-cream-dim">
                      {t('inbox.fromStory', {
                        title: selected.storyTitle,
                        ending: selected.endingTitle,
                      })}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/stories/${selected.story}/play`}
                  className={buttonClass('secondary', 'sm')}
                >
                  {t('inbox.playStory')}
                </Link>
              </div>

              <ul className="flex max-h-96 flex-col gap-3 overflow-y-auto pr-1">
                {selected.messages.map((msg) => (
                  <li
                    key={msg.id}
                    className={`flex ${msg.sender === 'player' ? 'justify-end' : 'justify-start'}`}
                  >
                    <p
                      className={`max-w-[85%] rounded-card px-4 py-2.5 text-body ${
                        msg.sender === 'player'
                          ? 'bg-marquee font-medium text-ink'
                          : 'border-2 border-cream/15 bg-ink text-cream'
                      }`}
                    >
                      {keepThaiWords(msg.body)}
                    </p>
                  </li>
                ))}
              </ul>

              {sendError && (
                <p role="alert" className="text-small text-onair">
                  {t('inbox.failed')}
                </p>
              )}

              <form onSubmit={(e) => void onSend(e)} className="flex gap-2">
                <Input
                  value={draft}
                  maxLength={200}
                  disabled={sending}
                  placeholder={t('inbox.replyPlaceholder', { name: selected.characterName })}
                  onChange={(e) => setDraft(e.target.value)}
                  className="flex-1"
                />
                <Button type="submit" disabled={sending || !draft.trim()}>
                  {t(sending ? 'inbox.sending' : 'inbox.send')}
                </Button>
              </form>
            </section>
          </div>
        )}
      </div>
    </StageFrame>
  )
}
