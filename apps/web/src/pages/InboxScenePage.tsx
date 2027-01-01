import { assetUrl, hasAsset } from '@ep/assets'
import type {
  CharacterMemoryItem,
  CharacterMessageItem,
  CharacterThread,
  InboxQuotaStatus,
  ScenePacingAction,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'wouter'
import { loginPath } from '../features/entry/returnPath.ts'
import {
  addInboxMemory,
  deleteInboxMemory,
  fetchInbox,
  fetchInboxMemories,
  InboxReplyError,
  replyInbox,
  startInboxThread,
} from '../features/solo/extrasApi.ts'
import { useListen } from '../features/studio/useListen.ts'
import { readSavedPlayerName } from '../lib/storyFormat.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { ActorAvatar } from '../stage/renderers/ActorAvatar.tsx'
import { plateForStagePreset } from '../stage/renderers/stagePlates.ts'
import { SceneCast } from '../stage/SceneCast.tsx'
import { HeroBones } from '../ui/Bones.tsx'
import { Button, buttonClass } from '../ui/Button.tsx'
import {
  IconBolt,
  IconChat,
  IconChevron,
  IconCoin,
  IconFilm,
  IconPanelRight,
  IconSend,
  IconSpark,
  IconTrash,
  IconVolume,
  IconX,
} from '../ui/ExploreIcons.tsx'
import { noteCoinsSpent } from '../voice/useCoinWallet.ts'

/** Splits `(narration)` or `*action*` segments from spoken dialogue in Group Scene mode. */
function parseSceneSegments(
  body: string,
): { id: string; kind: 'action' | 'speech'; text: string }[] {
  const parts = body.split(/(\([^)]+\)|\*[^*]+\*)/g).filter((s) => s.trim().length > 0)
  if (parts.length === 0) return [{ id: '0', kind: 'speech', text: body }]
  let offset = 0
  return parts.map((segment) => {
    const trimmed = segment.trim()
    const id = `${offset}:${trimmed.slice(0, 12)}`
    offset += segment.length
    if (
      (trimmed.startsWith('(') && trimmed.endsWith(')')) ||
      (trimmed.startsWith('*') && trimmed.endsWith('*'))
    ) {
      return { id, kind: 'action', text: trimmed.slice(1, -1).trim() }
    }
    return { id, kind: 'speech', text: trimmed }
  })
}

/**
 * Dedicated Full-Bleed Group Scene Roleplay Stage with Multi-Character Cast & AI Director
 * (Inspired by Hiyam Yam frames 016 & 019 — completely separated from Private DM history).
 */
export function InboxScenePage() {
  const { storyId } = useParams<{ storyId: string }>()
  const { t, i18n } = useTranslation('solo')
  const locale = normalizeLocale(i18n.language)
  const reducedMotion = useReducedMotion()
  const [, navigate] = useLocation()
  const { heard, listen, stop } = useListen()

  const [status, setStatus] = useState<'loading' | 'signedOut' | 'failed' | 'ready'>('loading')
  const [thread, setThread] = useState<CharacterThread | null>(null)
  const [quota, setQuota] = useState<InboxQuotaStatus | undefined>(undefined)
  const [memories, setMemories] = useState<CharacterMemoryItem[]>([])
  const [targetCastId, setTargetCastId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [optimisticText, setOptimisticText] = useState<string | null>(null)
  const [sendError, setSendError] = useState<'generic' | 'coins' | null>(null)
  const [autoMemoryToast, setAutoMemoryToast] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!storyId) return
    let active = true
    setStatus('loading')
    ;(async () => {
      const inbox = await fetchInbox(locale)
      if (!active) return
      if (inbox === 'signedOut') {
        setStatus('signedOut')
        return
      }
      let found = inbox.threads.find((th) => th.story === storyId) ?? null
      let nextQuota = inbox.quota
      if (!found) {
        const started = await startInboxThread(storyId, { locale }).catch(() => null)
        if (!active) return
        if (started === 'signedOut') {
          setStatus('signedOut')
          return
        }
        if (started) {
          found = started.thread
          nextQuota = started.quota ?? nextQuota
        }
      }
      if (!found) {
        setStatus('failed')
        return
      }
      setThread(found)
      setQuota(nextQuota)
      setStatus('ready')
      const mems = await fetchInboxMemories(storyId).catch(() => [])
      if (active) setMemories(mems)
    })().catch(() => {
      if (active) setStatus('failed')
    })
    return () => {
      active = false
    }
  }, [storyId, locale])

  const sceneMessages: CharacterMessageItem[] = useMemo(() => {
    const base = thread?.sceneMessages ?? []
    if (!optimisticText) return base
    return [
      ...base,
      {
        id: 'scene-optimistic',
        sender: 'player',
        body: optimisticText,
        createdAt: new Date().toISOString(),
        channel: 'scene',
        speakerKind: 'player',
      },
    ]
  }, [thread, optimisticText])

  const scrollCount = sceneMessages.length + (sending ? 1 : 0)
  useEffect(() => {
    if (scrollCount === 0) return
    endRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'end',
    })
  }, [scrollCount, reducedMotion])

  const castList = useMemo(() => {
    if (!thread) return []
    if (thread.cast && thread.cast.length > 0) return thread.cast
    return [
      {
        id: thread.characterId,
        name: thread.characterName,
        portrait: thread.portrait,
        visual: thread.visual,
      },
    ]
  }, [thread])

  const activeSpeakerId = useMemo(() => {
    const lastChar = [...sceneMessages]
      .reverse()
      .find((m) => m.sender === 'character' && m.speakerKind !== 'director')
    return lastChar?.speakerId ?? targetCastId ?? castList[0]?.id ?? null
  }, [sceneMessages, targetCastId, castList])

  async function sendSceneTurn(rawText: string, pacing: ScenePacingAction = 'normal') {
    const text = rawText.trim()
    if (!thread || !text || sending) return
    setSending(true)
    setSendError(null)
    setOptimisticText(text)
    if (pacing === 'normal') setDraft('')
    try {
      const playerName = readSavedPlayerName()
      const res = await replyInbox(thread.story, {
        locale,
        text,
        channel: 'scene',
        pacing,
        ...(targetCastId ? { targetCharacterId: targetCastId } : {}),
        ...(playerName ? { playerName } : {}),
      })
      setThread(res.thread)
      if (res.quota) setQuota(res.quota)
      const addedMems = res.newMemories ?? []
      if (addedMems.length > 0) {
        setMemories((prev) => [...addedMems, ...prev])
        const newest = addedMems[0]
        if (newest) {
          setAutoMemoryToast(newest.content)
          setTimeout(() => setAutoMemoryToast(null), 4200)
        }
      }
      noteCoinsSpent()
    } catch (error) {
      if (pacing === 'normal') setDraft(text)
      if (error instanceof InboxReplyError && error.status === 402) setSendError('coins')
      else setSendError('generic')
    } finally {
      setOptimisticText(null)
      setSending(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void sendSceneTurn(draft, 'normal')
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendSceneTurn(draft, 'normal')
    }
  }

  async function onPin(body: string) {
    if (!thread) return
    const saved = await addInboxMemory(thread.story, {
      kind: 'pin',
      content: body.slice(0, 200),
      visibility: 'shared',
    }).catch(() => null)
    if (saved) setMemories((prev) => [saved, ...prev])
  }

  async function onDeleteMem(id: string) {
    if (!thread) return
    await deleteInboxMemory(thread.story, id).catch(() => {})
    setMemories((prev) => prev.filter((m) => m.id !== id))
  }

  if (status === 'loading') {
    return (
      <div className="flex h-dvh items-center justify-center bg-ink p-6">
        <HeroBones label={t('inbox.modeScene')} />
      </div>
    )
  }

  if (status === 'signedOut') {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-ink p-6 text-center">
        <p className="font-display text-lead font-bold text-cream">{t('inbox.signIn')}</p>
        <Link
          href={loginPath(`/inbox/${encodeURIComponent(storyId ?? '')}/scene`)}
          className={buttonClass('primary', 'lg')}
        >
          {t('inbox.signInCta')}
        </Link>
      </div>
    )
  }

  if (status === 'failed' || !thread) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-ink p-6 text-center">
        <p className="text-lead text-cream">{t('failed')}</p>
        <Link href="/inbox" className={buttonClass('secondary')}>
          {t('inbox.backToDm')}
        </Link>
      </div>
    )
  }

  const backdrop =
    plateForStagePreset(thread.stagePreset) ??
    (hasAsset(thread.backdrop) ? thread.backdrop : undefined)
  const freeLeft = quota ? Math.max(0, quota.freeLimit - quota.freeUsed) : null

  return (
    <div className="relative isolate flex h-dvh w-full flex-col overflow-hidden bg-ink text-cream">
      {/* Full-bleed darkened atmospheric scene backdrop */}
      {backdrop && (
        <img
          src={assetUrl(backdrop, 1536)}
          alt=""
          className="pointer-events-none absolute inset-0 -z-20 size-full object-cover brightness-40"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-ink/80 via-ink/35 to-ink/95"
      />

      {/* Top Glass HUD Bar (Hiyam frame 016 style) */}
      <header className="z-20 flex shrink-0 items-center justify-between gap-2 px-3 pt-3 pb-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href={`/inbox?story=${encodeURIComponent(thread.story)}`}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-pill border border-cream/20 bg-ink/70 px-3 font-display text-caption font-bold text-cream backdrop-blur-md hover:border-marquee"
          >
            <IconChevron direction="left" size={14} />
            <span className="max-sm:hidden">{t('inbox.backToDm')}</span>
          </Link>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-pill border border-onair/50 bg-onair/20 px-2.5 py-1 font-mono text-micro font-black text-cream backdrop-blur-md">
            <span className="size-2 rounded-pill bg-onair" />
            {t('inbox.onAirBadge')}
          </span>
          <div className="hidden min-w-0 sm:block">
            <h1 className="truncate font-display text-small font-black text-cream">
              {keepThaiWords(thread.storyTitle)}
            </h1>
            <p className="truncate text-micro text-cream-dim">{t('inbox.sceneSubtitle')}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label={t('inbox.memoriesHeading')}
            className="flex size-9 cursor-pointer items-center justify-center rounded-pill border border-cream/20 bg-ink/70 text-cream backdrop-blur-md hover:border-marquee"
          >
            <IconPanelRight size={16} />
          </button>
          <Link
            href={`/stories/${encodeURIComponent(thread.story)}/play`}
            className="hidden min-h-9 items-center rounded-pill border border-marquee/60 bg-marquee px-3 font-display text-caption font-black text-ink sm:inline-flex"
          >
            {t('inbox.playEpisodeCta')}
          </Link>
        </div>
      </header>

      {/* Cast Roster Selector Pill Strip (Address Everyone or Focus 1 Cast Member) */}
      <div className="z-20 flex shrink-0 items-center justify-center gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">
        <button
          type="button"
          onClick={() => setTargetCastId(null)}
          className={`shrink-0 cursor-pointer rounded-pill border px-3 py-1 font-display text-micro font-bold backdrop-blur-md transition-colors ${
            targetCastId === null
              ? 'border-marquee bg-marquee text-ink'
              : 'border-cream/20 bg-ink/60 text-cream-dim hover:text-cream'
          }`}
        >
          {t('inbox.addressEveryone')}
        </button>
        {castList.map((member) => {
          const active = targetCastId === member.id
          return (
            <button
              key={member.id}
              type="button"
              onClick={() => setTargetCastId(active ? null : member.id)}
              className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-pill border py-0.5 pr-3 pl-1 font-display text-micro font-bold backdrop-blur-md transition-colors ${
                active
                  ? 'border-marquee bg-marquee text-ink'
                  : 'border-cream/20 bg-ink/60 text-cream hover:border-marquee/60'
              }`}
            >
              <span className="size-6 overflow-hidden rounded-pill bg-ink-soft">
                <ActorAvatar
                  visual={member.visual}
                  portrait={member.portrait}
                  alt=""
                  pose="neutral"
                  className="size-full object-cover object-top"
                />
              </span>
              <span>{keepThaiWords(member.name)}</span>
            </button>
          )
        })}
      </div>

      {/* Live Multi-Character Visual Stage (upper 34% on mobile, 38% on desktop) */}
      <div className="relative h-[32dvh] shrink-0 overflow-hidden sm:h-[36dvh]">
        <SceneCast
          actors={castList.slice(0, 3).map((member) => ({
            id: member.id,
            name: member.name,
            asset: member.portrait.replace(/\.neutral$/, ''),
            visual: member.visual,
            pose: member.id === activeSpeakerId && sending ? 'shocked-rage' : 'neutral',
          }))}
          speakerId={activeSpeakerId}
          isSpeaking={Boolean(heard)}
          className="absolute inset-x-0 top-1 bottom-0"
        />
      </div>

      {/* Translucent Narrative & Multi-Character Dialogue Feed */}
      <div className="z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-2 sm:px-6 [scrollbar-width:thin]">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 pb-3">
          <AnimatePresence initial={false}>
            {sceneMessages.map((msg) => {
              const isPlayer = msg.sender === 'player'
              const isDirector = msg.speakerKind === 'director'
              const speaker = castList.find((c) => c.id === msg.speakerId) ?? castList[0]
              const isListening = heard?.key === `scene:${msg.id}` && heard.status === 'speaking'

              if (isDirector) {
                return (
                  <motion.div
                    key={msg.id}
                    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-card border border-marquee/35 bg-ink/80 px-4 py-3 backdrop-blur-md"
                  >
                    <div className="mb-1 flex items-center gap-1.5 font-mono text-micro font-black text-marquee">
                      <IconFilm size={12} />
                      <span>{t('inbox.directorBadge')}</span>
                    </div>
                    <p className="text-body leading-relaxed text-cream italic">
                      {keepThaiWords(msg.body)}
                    </p>
                  </motion.div>
                )
              }

              if (isPlayer) {
                return (
                  <motion.div
                    key={msg.id}
                    initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className="self-end rounded-bubble rounded-br-tail bg-marquee px-4 py-2.5 text-body font-medium text-ink shadow-sm"
                  >
                    {keepThaiWords(msg.body)}
                  </motion.div>
                )
              }

              return (
                <motion.div
                  key={msg.id}
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="group flex items-start gap-2.5 rounded-card border border-cream/15 bg-ink-soft/85 p-3.5 backdrop-blur-md"
                >
                  {speaker && (
                    <span className="size-10 shrink-0 overflow-hidden rounded-pill border border-marquee/50 bg-ink">
                      <ActorAvatar
                        visual={speaker.visual}
                        portrait={speaker.portrait}
                        alt=""
                        pose="neutral"
                        className="size-full object-cover object-top"
                      />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-display text-caption font-black text-marquee">
                        {keepThaiWords(msg.speakerName ?? speaker?.name ?? thread.characterName)}
                      </span>
                      <div className="flex items-center gap-1 opacity-75 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => void onPin(msg.body)}
                          className="cursor-pointer rounded-pill border border-cream/15 px-2 py-0.5 text-micro text-cream-dim hover:border-marquee hover:text-marquee"
                        >
                          {t('inbox.pinnedBadge')}
                        </button>
                        <button
                          type="button"
                          aria-label={t('inbox.listen')}
                          onClick={() =>
                            isListening
                              ? stop()
                              : listen(`scene:${msg.id}`, {
                                  locale,
                                  say: msg.body,
                                  who: { portrait: speaker?.portrait ?? thread.portrait },
                                })
                          }
                          className={`cursor-pointer p-1 ${isListening ? 'text-marquee' : 'text-cream-dim hover:text-cream'}`}
                        >
                          <IconVolume size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5 text-body leading-relaxed">
                      {parseSceneSegments(msg.body).map((seg) =>
                        seg.kind === 'action' ? (
                          <p key={seg.id} className="text-small text-cream-dim italic">
                            {keepThaiWords(seg.text)}
                          </p>
                        ) : (
                          <p
                            key={seg.id}
                            className="border-l-2 border-marquee/60 pl-2.5 text-cream"
                          >
                            {keepThaiWords(seg.text)}
                          </p>
                        ),
                      )}
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>

          {sending && (
            <div className="flex items-center gap-2 self-start rounded-pill border border-cream/15 bg-ink/80 px-4 py-2 text-caption text-marquee backdrop-blur-md">
              <IconSpark size={14} className="animate-pulse" />
              <span>{t('inbox.sending')}</span>
            </div>
          )}

          {autoMemoryToast && (
            <div className="mx-auto flex items-center gap-1.5 rounded-pill border border-marquee/40 bg-marquee/15 px-3 py-1 text-micro font-bold text-marquee backdrop-blur-md">
              <IconSpark size={12} />
              <span>{t('inbox.autoRemembered', { fact: autoMemoryToast })}</span>
            </div>
          )}

          <div ref={endRef} />
        </div>
      </div>

      {/* Bottom Composer + Hiyam 3-Button Director Pacing Bar */}
      <div className="z-20 shrink-0 border-t border-cream/15 bg-ink/90 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-5">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {sendError === 'coins' ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-onair/60 bg-onair/15 px-3 py-2 text-small text-cream"
            >
              <span>{t('inbox.coinsLow')}</span>
              <Link href="/settings?tab=plan" className={buttonClass('primary', 'sm')}>
                {t('inbox.topUpCta')}
              </Link>
            </div>
          ) : sendError === 'generic' ? (
            <p role="alert" className="text-caption text-onair">
              {t('inbox.failed')}
            </p>
          ) : null}

          <form onSubmit={onSubmit} className="flex items-end gap-2">
            <textarea
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t('inbox.scenePlaceholder')}
              maxLength={240}
              disabled={sending}
              className="min-h-11 max-h-28 flex-1 resize-none rounded-bubble border border-cream/20 bg-ink-soft px-4 py-2.5 text-body text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
            />
            <Button
              type="submit"
              size="sm"
              disabled={sending || !draft.trim()}
              aria-label={t('inbox.send')}
              className="min-h-11 shrink-0 gap-1.5 rounded-pill px-4"
            >
              <IconSend size={16} />
              <span className="max-sm:hidden">{t('inbox.send')}</span>
            </Button>
          </form>

          {/* Hiyam 3-Button Director Pacing Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const pulledId = targetCastId ?? castList[0]?.id
                  const pulledTarget = castList.find((c) => c.id === pulledId)
                  const qs = new URLSearchParams({ story: thread.story, pullAside: '1' })
                  if (pulledTarget) qs.set('char', pulledTarget.id)
                  void startInboxThread(thread.story, {
                    locale,
                    ...(pulledTarget ? { characterId: pulledTarget.id } : {}),
                  })
                    .catch(() => null)
                    .finally(() => navigate(`/chat?${qs.toString()}`))
                }}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-pill border border-marquee/40 bg-ink-soft px-3 font-display text-micro font-bold text-cream hover:border-marquee hover:text-marquee"
              >
                <IconChat size={13} />
                {targetCastId
                  ? t('inbox.pullAsideNamed', {
                      name: castList.find((c) => c.id === targetCastId)?.name ?? '',
                    })
                  : t('inbox.pullAsideCta')}
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendSceneTurn(t('inbox.addTensionPrompt'), 'add_tension')}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-pill border border-onair/40 bg-onair/15 px-3 font-display text-micro font-bold text-cream hover:border-onair disabled:opacity-50"
              >
                <IconBolt size={13} className="text-marquee" />
                {t('inbox.addTensionCta')}
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendSceneTurn(t('inbox.nextBeatPrompt'), 'next_beat')}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-pill border border-cream/20 bg-ink-soft px-3 font-display text-micro font-bold text-cream hover:border-marquee disabled:opacity-50"
              >
                <IconFilm size={13} className="text-marquee" />
                {t('inbox.nextBeatCta')}
              </button>
            </div>

            {quota && (
              <span className="inline-flex items-center gap-1 font-mono text-micro font-bold text-cream-dim">
                {quota.unlimited ? (
                  <span className="text-marquee">{t('inbox.passUnlimited')}</span>
                ) : freeLeft && freeLeft > 0 ? (
                  <span>
                    {t('inbox.freeQuotaLeft', { left: freeLeft, limit: quota.freeLimit })}
                  </span>
                ) : (
                  <>
                    <IconCoin size={12} className="text-marquee" />
                    <span>{quota.balance}</span>
                  </>
                )}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Shared Memories Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-ink/70 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-sm flex-col gap-3 overflow-y-auto border-l border-cream/15 bg-ink-soft p-4">
            <div className="flex items-center justify-between">
              <strong className="font-display text-lead font-black text-cream">
                {t('inbox.memoriesHeading')}
              </strong>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="flex size-8 cursor-pointer items-center justify-center rounded-pill border border-cream/20 text-cream-dim"
              >
                <IconX size={15} />
              </button>
            </div>
            {thread.summary && (
              <div className="rounded-lg border border-cream/10 bg-ink p-3">
                <p className="font-display text-caption font-bold text-marquee">
                  {t('inbox.summaryHeading')}
                </p>
                <p className="mt-1 text-micro text-cream-dim">{thread.summary}</p>
              </div>
            )}
            {memories.length === 0 ? (
              <p className="text-caption text-cream-dim">{t('inbox.memoriesEmpty')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {memories.map((mem) => (
                  <li
                    key={mem.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-cream/10 bg-ink p-2.5 text-caption text-cream"
                  >
                    <span className="min-w-0 flex-1">{mem.content}</span>
                    <button
                      type="button"
                      onClick={() => void onDeleteMem(mem.id)}
                      className="shrink-0 cursor-pointer text-cream-dim hover:text-onair"
                    >
                      <IconTrash size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
