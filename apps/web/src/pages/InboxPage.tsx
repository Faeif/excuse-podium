import { assetUrl, hasAsset } from '@ep/assets'
import type {
  CatalogSummaryItem,
  CharacterMemoryItem,
  CharacterThread,
  InboxQuotaStatus,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import {
  addInboxMemory,
  deleteInboxMemory,
  deleteInboxThread,
  fetchInbox,
  fetchInboxMemories,
  InboxReplyError,
  replyInbox,
  startInboxThread,
} from '../features/solo/extrasApi.ts'
import { useListen } from '../features/studio/useListen.ts'
import { VoicePicker } from '../features/studio/VoicePicker.tsx'
import { readSavedPlayerName } from '../lib/storyFormat.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { ActorAvatar } from '../stage/renderers/ActorAvatar.tsx'
import { plateForStagePreset } from '../stage/renderers/stagePlates.ts'
import { RowBones } from '../ui/Bones.tsx'
import { Button, buttonClass } from '../ui/Button.tsx'
import {
  IconChat,
  IconCoin,
  IconDots,
  IconPanelRight,
  IconPlus,
  IconSearch,
  IconSend,
  IconSpark,
  IconTrash,
  IconVolume,
} from '../ui/ExploreIcons.tsx'
import { Input } from '../ui/Field.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { Sticker } from '../ui/Sticker.tsx'
import { noteCoinsSpent } from '../voice/useCoinWallet.ts'

type InboxState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'failed' }
  | { status: 'ready'; threads: CharacterThread[]; quota?: InboxQuotaStatus }

type ChatMode = 'scene' | 'dm'

const VOICE_PREF_KEY = 'ep:inbox-voices'

function readVoicePrefs(): Record<string, string> {
  try {
    const raw = localStorage.getItem(VOICE_PREF_KEY)
    return raw ? (JSON.parse(raw) as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function saveVoicePref(storyId: string, voice: string) {
  try {
    const prev = readVoicePrefs()
    localStorage.setItem(VOICE_PREF_KEY, JSON.stringify({ ...prev, [storyId]: voice }))
  } catch {
    // ignore storage quota
  }
}

function isToday(iso: string): boolean {
  const date = new Date(iso)
  const now = new Date()
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}

/** Splits `(narration)` or `*action*` segments from spoken dialogue in Scene-RP mode. */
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

export function InboxPage() {
  const { t, i18n } = useTranslation('solo')
  const locale = normalizeLocale(i18n.language)
  const [params, setParams] = useSearchParams()
  const requestedStory = params.get('story')
  const { catalog } = useCatalog()
  const { heard, listen, stop } = useListen()

  const [state, setState] = useState<InboxState>({ status: 'loading' })
  const [activeStory, setActiveStory] = useState<string | null>(requestedStory)
  const [mode, setMode] = useState<ChatMode>('scene')
  const [showInspector, setShowInspector] = useState(true)
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<'generic' | 'coins' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [voiceModalOpen, setVoiceModalOpen] = useState(false)
  const [menuStoryId, setMenuStoryId] = useState<string | null>(null)
  const [voicePrefs, setVoicePrefs] = useState<Record<string, string>>(readVoicePrefs)
  const [memories, setMemories] = useState<CharacterMemoryItem[]>([])
  const [memoryDraft, setMemoryDraft] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt retries load
  useEffect(() => {
    let active = true
    setState({ status: 'loading' })
    fetchInbox(locale).then(
      (res) => {
        if (!active) return
        if (res === 'signedOut') setState({ status: 'signedOut' })
        else {
          setState({ status: 'ready', threads: res.threads, quota: res.quota })
          setActiveStory((cur) => {
            if (requestedStory && res.threads.some((th) => th.story === requestedStory)) {
              return requestedStory
            }
            if (cur && res.threads.some((th) => th.story === cur)) return cur
            return res.threads[0]?.story ?? null
          })
        }
      },
      () => active && setState({ status: 'failed' }),
    )
    return () => {
      active = false
    }
  }, [locale, attempt, requestedStory])

  const threads = state.status === 'ready' ? state.threads : []
  const quota = state.status === 'ready' ? state.quota : undefined
  const selected = useMemo(
    () => threads.find((item) => item.story === activeStory) ?? threads[0] ?? null,
    [threads, activeStory],
  )

  const selectedStoryId = selected?.story ?? null
  useEffect(() => {
    if (!selectedStoryId) {
      setMemories([])
      return
    }
    let active = true
    fetchInboxMemories(selectedStoryId)
      .then((list) => {
        if (active) setMemories(list)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [selectedStoryId])

  async function onAddMemory(kind: 'memory' | 'pin', rawContent: string) {
    const content = rawContent.trim().slice(0, 200)
    if (!selected || !content) return
    const created = await addInboxMemory(selected.story, { kind, content })
    setMemories((prev) => [created, ...prev])
    if (kind === 'memory') setMemoryDraft('')
  }

  async function onDeleteMemory(memoryId: string) {
    if (!selected) return
    await deleteInboxMemory(selected.story, memoryId)
    setMemories((prev) => prev.filter((m) => m.id !== memoryId))
  }

  const scrollSignal = selected ? `${selected.story}:${selected.messages.length}` : ''
  useEffect(() => {
    if (!scrollSignal) return
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [scrollSignal])

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return threads
    return threads.filter(
      (th) =>
        th.characterName.toLowerCase().includes(q) ||
        th.storyTitle.toLowerCase().includes(q) ||
        th.messages.some((m) => m.body.toLowerCase().includes(q)),
    )
  }, [threads, search])

  const todayThreads = filteredThreads.filter((th) => isToday(th.updatedAt))
  const olderThreads = filteredThreads.filter((th) => !isToday(th.updatedAt))

  function selectThread(storyId: string) {
    stop()
    setActiveStory(storyId)
    setMenuStoryId(null)
    setSendError(null)
    setParams({ story: storyId }, { replace: true })
  }

  async function sendText(rawText: string) {
    const text = rawText.trim()
    if (!selected || !text || sending) return
    setSending(true)
    setSendError(null)
    try {
      const playerName = readSavedPlayerName()
      const res = await replyInbox(selected.story, {
        locale,
        text,
        ...(playerName && { playerName }),
      })
      setState((prev) =>
        prev.status !== 'ready'
          ? prev
          : {
              status: 'ready',
              threads: prev.threads.map((item) =>
                item.story === res.thread.story ? res.thread : item,
              ),
              quota: res.quota ?? prev.quota,
            },
      )
      setDraft('')
      noteCoinsSpent()
    } catch (error) {
      if (error instanceof InboxReplyError && error.status === 402) {
        setSendError('coins')
      } else {
        setSendError('generic')
      }
    } finally {
      setSending(false)
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    await sendText(draft)
  }

  async function onStartCharacter(item: CatalogSummaryItem) {
    const res = await startInboxThread(item.id, { locale })
    if (res === 'signedOut') {
      setState({ status: 'signedOut' })
      return
    }
    setState((prev) => {
      if (prev.status !== 'ready') return prev
      const rest = prev.threads.filter((th) => th.story !== res.thread.story)
      return {
        status: 'ready',
        threads: [res.thread, ...rest],
        quota: res.quota ?? prev.quota,
      }
    })
    setAddModalOpen(false)
    selectThread(res.thread.story)
  }

  async function onDeleteOrReset(storyId: string, resetOnly: boolean) {
    setMenuStoryId(null)
    await deleteInboxThread(storyId, { resetOnly })
    if (resetOnly) {
      setAttempt((n) => n + 1)
      return
    }
    setState((prev) => {
      if (prev.status !== 'ready') return prev
      const remaining = prev.threads.filter((th) => th.story !== storyId)
      if (activeStory === storyId) {
        setActiveStory(remaining[0]?.story ?? null)
      }
      return { ...prev, threads: remaining }
    })
  }

  function speakMessage(msgId: string, body: string) {
    if (!selected) return
    if (heard?.key === msgId && heard.status === 'speaking') {
      stop()
      return
    }
    const chosenVoice = voicePrefs[selected.story]
    void listen(msgId, {
      locale,
      say: body.slice(0, 220),
      who: {
        portrait: selected.portrait,
        ...(chosenVoice ? { voice: chosenVoice } : {}),
      },
    })
  }

  const plateBackdrop = selected
    ? (plateForStagePreset(selected.stagePreset) ??
      (hasAsset(selected.backdrop) ? selected.backdrop : undefined))
    : undefined

  const isQuestion = Boolean(selected?.messages.at(-1)?.body.includes('?'))
  const quickReplies = selected
    ? isQuestion
      ? [t('inbox.quickQuestion1'), t('inbox.quickQuestion2'), t('inbox.quickQuestion3')]
      : [t('inbox.quickDefault1'), t('inbox.quickDefault2'), t('inbox.quickDefault3')]
    : []

  const freeRemaining = quota ? Math.max(0, quota.freeLimit - quota.freeUsed) : null
  const bondLevel = selected ? Math.min(5, 1 + Math.floor(selected.messages.length / 4)) : 1
  const bondProgressPct = selected ? Math.min(100, ((selected.messages.length % 4) / 4) * 100) : 0

  return (
    <StageFrame wide>
      <div className="flex flex-col gap-4">
        {state.status === 'loading' && (
          <RowBones label={t('loading')} count={4} className="flex flex-col gap-3 py-8" />
        )}

        {state.status === 'signedOut' && (
          <div className="flex flex-col items-center gap-4 rounded-card border-3 border-dashed border-cream/25 px-6 py-16 text-center">
            <Sticker id="sticker.chat" size="lg" />
            <h1 className="font-display text-heading font-black text-cream">{t('inbox.title')}</h1>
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

        {state.status === 'ready' && (
          <div className="grid min-h-[calc(100dvh-7rem)] grid-cols-1 overflow-hidden rounded-card border-2 border-cream/15 bg-ink-soft lg:h-[calc(100dvh-7rem)] lg:grid-cols-[17.5rem_minmax(0,1fr)_auto]">
            {/* LEFT COLUMN: Thread List + Search + Add-Friend */}
            <aside className="flex min-h-0 flex-col border-b border-cream/15 bg-ink/85 lg:border-r lg:border-b-0">
              <div className="flex items-center justify-between gap-2 border-b border-cream/10 px-3 py-3">
                <h1 className="flex min-w-0 items-center gap-1.5 truncate font-display text-label font-black whitespace-nowrap text-cream">
                  <IconChat size={17} className="shrink-0 text-marquee" />
                  <span className="truncate">{t('inbox.nav')}</span>
                </h1>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-pill bg-marquee px-2.5 font-display text-caption font-black whitespace-nowrap text-ink transition-transform hover:scale-105"
                >
                  <IconPlus size={13} />
                  {t('inbox.addFriend')}
                </button>
              </div>

              <div className="p-2.5">
                <div className="relative">
                  <IconSearch
                    size={15}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-cream-dim"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('inbox.searchPlaceholder')}
                    className="min-h-9 w-full rounded-pill border border-cream/15 bg-ink-soft pr-3 pl-8 text-caption text-cream placeholder:text-cream-dim/70 focus:border-marquee focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-2 pb-3 [scrollbar-width:thin]">
                {threads.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 px-3 py-10 text-center">
                    <p className="text-small text-cream-dim">{t('inbox.emptySidebar')}</p>
                    <Button size="sm" onClick={() => setAddModalOpen(true)}>
                      <IconPlus size={14} />
                      {t('inbox.browseCharacters')}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {todayThreads.length > 0 && (
                      <ThreadGroup
                        label={t('inbox.today')}
                        items={todayThreads}
                        selectedStory={selected?.story ?? null}
                        menuStoryId={menuStoryId}
                        actionsLabel={t('inbox.chatActions')}
                        resetLabel={t('inbox.resetChat')}
                        deleteLabel={t('inbox.deleteChat')}
                        onSelect={selectThread}
                        onToggleMenu={(id) => setMenuStoryId((cur) => (cur === id ? null : id))}
                        onDelete={(id) => void onDeleteOrReset(id, false)}
                        onReset={(id) => void onDeleteOrReset(id, true)}
                      />
                    )}
                    {olderThreads.length > 0 && (
                      <ThreadGroup
                        label={t('inbox.earlier')}
                        items={olderThreads}
                        selectedStory={selected?.story ?? null}
                        menuStoryId={menuStoryId}
                        actionsLabel={t('inbox.chatActions')}
                        resetLabel={t('inbox.resetChat')}
                        deleteLabel={t('inbox.deleteChat')}
                        onSelect={selectThread}
                        onToggleMenu={(id) => setMenuStoryId((cur) => (cur === id ? null : id))}
                        onDelete={(id) => void onDeleteOrReset(id, false)}
                        onReset={(id) => void onDeleteOrReset(id, true)}
                      />
                    )}
                  </div>
                )}
              </div>
            </aside>

            {/* CENTER COLUMN: Full-Viewport Scene-RP <-> DM Chat Room */}
            <section className="relative isolate flex min-h-[28rem] min-w-0 flex-col bg-ink lg:min-h-0">
              {selected ? (
                <>
                  {mode === 'scene' && plateBackdrop && (
                    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
                      <img
                        src={assetUrl(plateBackdrop, 1024)}
                        alt=""
                        className="size-full object-cover opacity-22"
                      />
                      <div className="absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/60 to-ink/95" />
                    </div>
                  )}

                  {/* Chat Header */}
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-cream/15 bg-ink/85 px-4 py-2.5 backdrop-blur-sm">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="size-10 shrink-0 overflow-hidden rounded-pill border-2 border-marquee bg-ink-soft">
                        <ActorAvatar
                          visual={selected.visual}
                          portrait={selected.portrait}
                          alt={selected.characterName}
                          className="size-full object-cover object-top"
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="truncate font-display text-label font-black text-cream">
                            {selected.characterName}
                          </h2>
                          <span className="rounded-pill bg-marquee/20 px-2 py-0.5 font-mono text-caption font-bold text-marquee">
                            Lv {bondLevel}
                          </span>
                        </div>
                        <p className="truncate text-caption text-cream-dim">
                          {selected.storyTitle} · {selected.endingTitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div
                        role="tablist"
                        aria-label="Chat view mode"
                        className="flex rounded-pill border border-cream/20 bg-ink-soft p-0.5"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={mode === 'scene'}
                          onClick={() => setMode('scene')}
                          className={`cursor-pointer rounded-pill px-3 py-1 font-display text-caption font-bold transition-colors ${
                            mode === 'scene'
                              ? 'bg-marquee text-ink'
                              : 'text-cream-dim hover:text-cream'
                          }`}
                        >
                          {t('inbox.modeScene')}
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={mode === 'dm'}
                          onClick={() => setMode('dm')}
                          className={`cursor-pointer rounded-pill px-3 py-1 font-display text-caption font-bold transition-colors ${
                            mode === 'dm'
                              ? 'bg-marquee text-ink'
                              : 'text-cream-dim hover:text-cream'
                          }`}
                        >
                          DM
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowInspector((v) => !v)}
                        aria-label={t('inbox.toggleInspector')}
                        className={`hidden size-9 cursor-pointer items-center justify-center rounded-lg border transition-colors xl:flex ${
                          showInspector
                            ? 'border-marquee text-marquee'
                            : 'border-cream/20 text-cream-dim hover:text-cream'
                        }`}
                      >
                        <IconPanelRight size={17} />
                      </button>
                    </div>
                  </header>

                  {/* Messages Feed */}
                  <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 [scrollbar-width:thin]">
                    <div className="mx-auto flex max-w-2xl flex-col gap-3.5">
                      <div className="rounded-lg border border-cream/10 bg-ink-soft/75 px-3.5 py-2 text-center text-caption text-cream-dim">
                        {selected.isDirectChat
                          ? t('inbox.directChatBanner', {
                              name: selected.characterName,
                              title: selected.storyTitle,
                            })
                          : t('inbox.fromStory', {
                              title: selected.storyTitle,
                              ending: selected.endingTitle,
                            })}
                      </div>

                      {selected.messages.map((msg) => {
                        const isPlayer = msg.sender === 'player'
                        const isSpeakingThis = heard?.key === msg.id && heard.status === 'speaking'
                        if (mode === 'scene' && !isPlayer) {
                          const segments = parseSceneSegments(msg.body)
                          return (
                            <article
                              key={msg.id}
                              className="flex items-start gap-3 rounded-card border border-cream/15 bg-ink-soft/85 p-4 backdrop-blur-sm"
                            >
                              <span className="size-9 shrink-0 overflow-hidden rounded-pill border border-marquee/60 bg-ink">
                                <ActorAvatar
                                  visual={selected.visual}
                                  portrait={selected.portrait}
                                  alt={selected.characterName}
                                  className="size-full object-cover object-top"
                                />
                              </span>
                              <div className="flex min-w-0 flex-1 flex-col gap-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-display text-caption font-black text-marquee">
                                    {selected.characterName}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => void onAddMemory('pin', msg.body)}
                                      aria-label={t('inbox.pinMessage')}
                                      title={t('inbox.pinMessage')}
                                      className="inline-flex h-7 cursor-pointer items-center justify-center rounded-pill border border-cream/20 px-2 text-caption text-cream-dim transition-colors hover:border-marquee hover:text-marquee"
                                    >
                                      {t('inbox.pinnedBadge')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => speakMessage(msg.id, msg.body)}
                                      aria-label={t('inbox.listen')}
                                      className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-pill border transition-colors ${
                                        isSpeakingThis
                                          ? 'border-marquee bg-marquee text-ink'
                                          : 'border-cream/20 text-cream-dim hover:border-marquee hover:text-marquee'
                                      }`}
                                    >
                                      <IconVolume size={13} />
                                    </button>
                                  </div>
                                </div>
                                {segments.map((seg) =>
                                  seg.kind === 'action' ? (
                                    <p
                                      key={`${msg.id}-${seg.id}`}
                                      className="text-small text-cream-dim italic"
                                    >
                                      {keepThaiWords(seg.text)}
                                    </p>
                                  ) : (
                                    <p
                                      key={`${msg.id}-${seg.id}`}
                                      className="border-l-2 border-marquee pl-3 text-body text-cream"
                                    >
                                      {keepThaiWords(seg.text)}
                                    </p>
                                  ),
                                )}
                              </div>
                            </article>
                          )
                        }

                        return (
                          <div
                            key={msg.id}
                            className={`flex items-end gap-2 ${isPlayer ? 'justify-end' : 'justify-start'}`}
                          >
                            {!isPlayer && (
                              <span className="size-8 shrink-0 overflow-hidden rounded-pill border border-cream/20 bg-ink-soft">
                                <ActorAvatar
                                  visual={selected.visual}
                                  portrait={selected.portrait}
                                  alt={selected.characterName}
                                  className="size-full object-cover object-top"
                                />
                              </span>
                            )}
                            <div
                              className={`flex max-w-[82%] flex-col gap-1 rounded-card px-4 py-2.5 text-body ${
                                isPlayer
                                  ? 'bg-marquee font-medium text-ink'
                                  : 'border border-cream/15 bg-ink-soft text-cream'
                              }`}
                            >
                              <p>{keepThaiWords(msg.body)}</p>
                              {!isPlayer && (
                                <button
                                  type="button"
                                  onClick={() => speakMessage(msg.id, msg.body)}
                                  className="self-end text-caption text-cream-dim hover:text-marquee"
                                  aria-label={t('inbox.listen')}
                                >
                                  <IconVolume size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                      <div ref={endRef} />
                    </div>
                  </div>

                  {/* Tap-to-Reply Chips + Bottom Composer + Calm Non-Intrusive Quota Status */}
                  <div className="border-t border-cream/15 bg-ink/90 px-4 py-3 backdrop-blur-sm">
                    <div className="mx-auto flex max-w-2xl flex-col gap-2.5">
                      {!sending && quickReplies.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="mr-1 text-caption font-bold text-cream-dim">
                            {t('inbox.quickReplyLabel')}
                          </span>
                          {quickReplies.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => void sendText(chip)}
                              className="cursor-pointer rounded-pill border border-cream/20 bg-ink-soft px-3 py-1 text-caption text-cream transition-colors hover:border-marquee hover:text-marquee"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}

                      {sendError === 'coins' && (
                        <div
                          role="alert"
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-onair/50 bg-ink-soft px-3 py-2 text-small text-cream"
                        >
                          <span>{t('inbox.coinsLow')}</span>
                          <Link href="/account" className={buttonClass('primary', 'sm')}>
                            {t('inbox.topUpCta')}
                          </Link>
                        </div>
                      )}

                      {sendError === 'generic' && (
                        <p role="alert" className="text-small text-onair">
                          {t('inbox.failed')}
                        </p>
                      )}

                      <form onSubmit={(e) => void onSubmit(e)} className="flex items-center gap-2">
                        <Input
                          value={draft}
                          maxLength={200}
                          disabled={sending}
                          placeholder={t('inbox.replyPlaceholder', {
                            name: selected.characterName,
                          })}
                          onChange={(e) => setDraft(e.target.value)}
                          className="min-h-11 flex-1"
                        />
                        <Button type="submit" disabled={sending || !draft.trim()}>
                          <IconSend size={16} />
                          <span className="max-sm:hidden">
                            {t(sending ? 'inbox.sending' : 'inbox.send')}
                          </span>
                        </Button>
                      </form>

                      <div className="flex items-center justify-between text-caption text-cream-dim">
                        <span>{t('inbox.fictionalNotice')}</span>
                        {quota && (
                          <span className="inline-flex items-center gap-1.5 rounded-pill border border-cream/15 bg-ink-soft px-2.5 py-0.5 font-mono text-caption text-cream-dim">
                            {quota.unlimited ? (
                              <>
                                <IconSpark size={12} className="text-marquee" />
                                {t('inbox.passUnlimited')}
                              </>
                            ) : freeRemaining && freeRemaining > 0 ? (
                              t('inbox.freeQuotaLeft', {
                                left: freeRemaining,
                                limit: quota.freeLimit,
                              })
                            ) : (
                              <>
                                <IconCoin size={12} className="text-marquee" />
                                {quota.costPerTurn}
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
                  <Sticker id="sticker.chat" size="lg" />
                  <h2 className="font-display text-heading font-black text-cream">
                    {t('inbox.pickTitle')}
                  </h2>
                  <p className="max-w-md text-body text-cream-dim">{t('inbox.pickBody')}</p>
                  <Button size="lg" onClick={() => setAddModalOpen(true)}>
                    <IconPlus size={16} />
                    {t('inbox.pickCta')}
                  </Button>
                </div>
              )}
            </section>

            {/* RIGHT COLLAPSIBLE INSPECTOR */}
            {selected && showInspector && (
              <aside className="hidden w-76 flex-col gap-4 overflow-y-auto border-l border-cream/15 bg-ink/85 p-4 xl:flex [scrollbar-width:thin]">
                <div className="relative isolate flex aspect-[4/3] items-end justify-center overflow-hidden rounded-card border-2 border-marquee/60 bg-ink-soft">
                  {plateBackdrop && (
                    <img
                      src={assetUrl(plateBackdrop, 768)}
                      alt=""
                      className="absolute inset-0 -z-10 size-full object-cover opacity-80"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-5 h-1/2 bg-gradient-to-t from-ink via-ink/35 to-transparent" />
                  <ActorAvatar
                    visual={selected.visual}
                    portrait={selected.portrait}
                    alt={selected.characterName}
                    className="h-[88%] w-[84%] object-contain object-bottom drop-shadow-md"
                  />
                </div>

                <div>
                  <h3 className="font-display text-title font-black text-cream">
                    {selected.characterName}
                  </h3>
                  <p className="text-caption text-cream-dim">{selected.storyTitle}</p>
                </div>

                <div className="flex flex-col gap-2 rounded-card border border-cream/15 bg-ink-soft p-3">
                  <div className="flex items-center justify-between text-caption">
                    <span className="font-bold text-cream">{t('inbox.bondLabel')}</span>
                    <span className="font-mono font-bold text-marquee">
                      Lv {bondLevel} · {t('inbox.msgsCount', { count: selected.messages.length })}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-pill bg-ink">
                    <div
                      className="h-full rounded-pill bg-marquee transition-[width]"
                      style={{ width: `${Math.max(15, bondProgressPct)}%` }}
                    />
                  </div>
                  <p className="text-caption text-cream-dim">
                    {t('inbox.statusLabel', { status: selected.endingTitle })}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setVoiceModalOpen(true)}
                  className="flex cursor-pointer items-center justify-between rounded-card border border-cream/20 bg-ink-soft px-3.5 py-2.5 text-left transition-colors hover:border-marquee"
                >
                  <span className="flex items-center gap-2 font-display text-caption font-bold text-cream">
                    <IconVolume size={16} className="text-marquee" />
                    {t('inbox.voiceTitle')}
                  </span>
                  <span className="text-caption text-marquee">
                    {voicePrefs[selected.story] ? t('inbox.voiceCustom') : t('inbox.voiceChange')}
                  </span>
                </button>

                {/* Persistent Memories & Pinned Messages (v1.8.0 DB-backed) */}
                <div className="flex flex-col gap-2 rounded-card border border-cream/15 bg-ink-soft p-3">
                  <span className="font-display text-caption font-bold text-marquee">
                    {t('inbox.memoriesHeading')}
                  </span>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void onAddMemory('memory', memoryDraft)
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={memoryDraft}
                      maxLength={200}
                      onChange={(e) => setMemoryDraft(e.target.value)}
                      placeholder={t('inbox.memoryPlaceholder')}
                      className="min-h-8 min-w-0 flex-1 rounded-md border border-cream/15 bg-ink px-2.5 text-caption text-cream placeholder:text-cream-dim/60 focus:border-marquee focus:outline-none"
                    />
                    <Button type="submit" size="sm" disabled={!memoryDraft.trim()}>
                      {t('inbox.memoryAdd')}
                    </Button>
                  </form>
                  {memories.length === 0 ? (
                    <p className="text-caption text-cream-dim">{t('inbox.memoriesEmpty')}</p>
                  ) : (
                    <ul className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
                      {memories.map((mem) => (
                        <li
                          key={mem.id}
                          className="flex items-start justify-between gap-2 rounded-md border border-cream/10 bg-ink px-2.5 py-1.5 text-caption text-cream"
                        >
                          <span className="min-w-0 flex-1 break-words">
                            {mem.kind === 'pin' && (
                              <span className="mr-1 rounded bg-marquee/20 px-1 font-bold text-marquee">
                                {t('inbox.pinnedBadge')}
                              </span>
                            )}
                            {mem.content}
                          </span>
                          <button
                            type="button"
                            onClick={() => void onDeleteMemory(mem.id)}
                            aria-label={t('inbox.deleteChat')}
                            className="shrink-0 cursor-pointer text-cream-dim hover:text-onair"
                          >
                            ✕
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-auto flex flex-col gap-2">
                  <Link
                    href={`/stories/${selected.story}/play`}
                    className={`${buttonClass('primary')} w-full justify-center`}
                  >
                    {t('inbox.playEpisodeCta')}
                  </Link>
                  <Link
                    href={`/stories/${selected.story}`}
                    className={`${buttonClass('secondary', 'sm')} w-full justify-center`}
                  >
                    {t('inbox.episodeDetails')}
                  </Link>
                </div>
              </aside>
            )}
          </div>
        )}
      </div>

      {addModalOpen && (
        <AddCharacterModal
          items={catalog?.items ?? []}
          existingStories={new Set(threads.map((th) => th.story))}
          locale={locale}
          title={t('inbox.addModalTitle')}
          subtitle={t('inbox.addModalSub')}
          searchPlaceholder={t('inbox.addModalSearch')}
          openLabel={t('inbox.openExisting')}
          startLabel={t('inbox.startChatChip')}
          onPick={(item) => void onStartCharacter(item)}
          onClose={() => setAddModalOpen(false)}
        />
      )}

      {voiceModalOpen && selected && (
        <VoicePicker
          portrait={selected.portrait}
          value={voicePrefs[selected.story]}
          locale={locale}
          sample={
            selected.messages.find((m) => m.sender === 'character')?.body.slice(0, 120) ??
            selected.characterName
          }
          onPick={(voice) => {
            saveVoicePref(selected.story, voice)
            setVoicePrefs((prev) => ({ ...prev, [selected.story]: voice }))
            setVoiceModalOpen(false)
          }}
          onClose={() => setVoiceModalOpen(false)}
        />
      )}
    </StageFrame>
  )
}

function ThreadGroup({
  label,
  items,
  selectedStory,
  menuStoryId,
  actionsLabel,
  resetLabel,
  deleteLabel,
  onSelect,
  onToggleMenu,
  onDelete,
  onReset,
}: {
  label: string
  items: readonly CharacterThread[]
  selectedStory: string | null
  menuStoryId: string | null
  actionsLabel: string
  resetLabel: string
  deleteLabel: string
  onSelect: (storyId: string) => void
  onToggleMenu: (storyId: string) => void
  onDelete: (storyId: string) => void
  onReset: (storyId: string) => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="px-2 py-1 text-caption font-bold text-cream-dim">{label}</span>
      <ul className="flex flex-col gap-1">
        {items.map((thread) => {
          const isSelected = thread.story === selectedStory
          const latest = thread.messages.at(-1)
          const menuOpen = menuStoryId === thread.story
          return (
            <li key={thread.story} className="relative">
              <div
                className={`flex items-center gap-2 rounded-lg border p-2 transition-colors ${
                  isSelected
                    ? 'border-marquee bg-ink-soft'
                    : 'border-transparent hover:bg-ink-soft/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(thread.story)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-cream"
                >
                  <span className="size-10 shrink-0 overflow-hidden rounded-pill border border-cream/20 bg-ink">
                    <ActorAvatar
                      visual={thread.visual}
                      portrait={thread.portrait}
                      alt={thread.characterName}
                      className="size-full object-cover object-top"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-caption font-black text-cream">
                      {thread.characterName}
                    </span>
                    <span className="block truncate text-caption text-cream-dim">
                      {latest?.body ?? thread.storyTitle}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleMenu(thread.story)}
                  aria-label={actionsLabel}
                  className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-cream-dim hover:bg-ink hover:text-cream"
                >
                  <IconDots size={15} />
                </button>
              </div>
              {menuOpen && (
                <div className="absolute top-12 right-2 z-30 flex w-44 flex-col gap-1 rounded-lg border border-cream/20 bg-ink p-1.5 shadow-stage">
                  <button
                    type="button"
                    onClick={() => onReset(thread.story)}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-caption text-cream hover:bg-ink-soft"
                  >
                    {resetLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(thread.story)}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-caption text-onair hover:bg-ink-soft"
                  >
                    <IconTrash size={13} />
                    {deleteLabel}
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function AddCharacterModal({
  items,
  existingStories,
  locale,
  title,
  subtitle,
  searchPlaceholder,
  openLabel,
  startLabel,
  onPick,
  onClose,
}: {
  items: readonly CatalogSummaryItem[]
  existingStories: ReadonlySet<string>
  locale: 'th' | 'en'
  title: string
  subtitle: string
  searchPlaceholder: string
  openLabel: string
  startLabel: string
  onPick: (item: CatalogSummaryItem) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? items.filter((item) =>
          [item.leadNameTh, item.leadNameEn, item.titleTh, item.titleEn, item.hookTh]
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : items
    return list.slice(0, 24)
  }, [items, query])

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={onClose}
      aria-label={title}
      className="m-auto max-h-[82dvh] w-[min(92vw,42rem)] overflow-hidden rounded-card border-2 border-marquee bg-ink-soft p-0 text-cream shadow-stage backdrop:bg-ink/80 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[82dvh] flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-heading font-black text-cream">{title}</h2>
            <p className="text-caption text-cream-dim">{subtitle}</p>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose}>
            ✕
          </Button>
        </div>

        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchPlaceholder}
        />

        <ul className="grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 [scrollbar-width:thin]">
          {filtered.map((item) => {
            const name = pickLocale(locale, item.leadNameTh, item.leadNameEn)
            const storyTitle = pickLocale(locale, item.titleTh, item.titleEn)
            const already = existingStories.has(item.id)
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onPick(item)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-card border border-cream/15 bg-ink p-2.5 text-left transition-colors hover:border-marquee"
                >
                  <span className="size-12 shrink-0 overflow-hidden rounded-pill border border-cream/20 bg-ink-soft">
                    <ActorAvatar
                      visual={item.actorPreview}
                      portrait={item.leadAssetId}
                      alt={name}
                      className="size-full object-cover object-top"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-label font-black text-cream">
                      {name}
                    </span>
                    <span className="block truncate text-caption text-cream-dim">{storyTitle}</span>
                  </span>
                  <span className="shrink-0 rounded-pill bg-marquee/20 px-2.5 py-1 font-display text-caption font-bold text-marquee">
                    {already ? openLabel : startLabel}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </dialog>
  )
}
