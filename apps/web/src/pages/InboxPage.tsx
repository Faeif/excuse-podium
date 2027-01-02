import { assetUrl, hasAsset } from '@ep/assets'
import {
  type CatalogSummaryItem,
  CHAT_MODEL_TIERS,
  type CharacterMemoryItem,
  type CharacterMessageItem,
  type CharacterThread,
  type ChatModelTier,
  type ChatThreadKind,
  type InboxQuotaStatus,
  resolveBcp47,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { RichRoleplayText } from '../features/chat/RichRoleplayText.tsx'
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
  updateInboxPersona,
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
  IconArrowDown,
  IconChat,
  IconCheck,
  IconChevron,
  IconCoin,
  IconDots,
  IconFilm,
  IconPanelRight,
  IconPlus,
  IconSearch,
  IconSend,
  IconSpark,
  IconTrash,
  IconVolume,
  IconX,
} from '../ui/ExploreIcons.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { Sticker } from '../ui/Sticker.tsx'
import {
  IconFlame,
  IconGift,
  IconHeart,
  IconImage,
  IconPin,
  IconRefresh,
  IconShare,
  IconSparkles,
} from '../ui/StudioIcons.tsx'
import { noteCoinsSpent } from '../voice/useCoinWallet.ts'

const CHAT_GIFTS = [
  { id: 'boba', assetId: 'prop.boba', key: 'inbox.gift_boba' },
  { id: 'chicken', assetId: 'prop.fried-chicken', key: 'inbox.gift_chicken' },
  { id: 'mookata', assetId: 'prop.mookata', key: 'inbox.gift_mookata' },
  { id: 'cake', assetId: 'prop.cake-eaten', key: 'inbox.gift_cake' },
  { id: 'letter', assetId: 'prop.envelope-sealed', key: 'inbox.gift_letter' },
  { id: 'photo', assetId: 'prop.photo-strip', key: 'inbox.gift_photo' },
] as const

const KNOWN_MOODS = new Set([
  'neutral',
  'happy',
  'blush',
  'thinking',
  'sad',
  'angry',
  'shocked',
  'smirk',
])

type InboxFilterTab = 'primary' | 'episode_dm' | 'soul_rp' | 'unread'

const PINNED_THREADS_KEY = 'ep:chat:pinned:v1'
const RP_ROOMS_KEY = 'ep:chat:rp-rooms:v1'
const MODEL_TIER_KEY = 'ep:chat:model-tier:v1'

function readStringList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    const arr = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(arr) ? arr.map(String) : []
  } catch {
    return []
  }
}

function writeStringList(key: string, items: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items))
  } catch {
    // ignore storage errors
  }
}

function readModelTier(): ChatModelTier {
  try {
    const v = localStorage.getItem(MODEL_TIER_KEY)
    if (v === 'economy' || v === 'balanced' || v === 'deep' || v === 'master') return v
  } catch {}
  return 'balanced'
}

type InboxState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'failed' }
  | { status: 'ready'; threads: CharacterThread[]; quota?: InboxQuotaStatus }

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

function formatClock(iso: string, lang?: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return ''
  return d.toLocaleTimeString(resolveBcp47(lang), { hour: '2-digit', minute: '2-digit' })
}

/** World-class full-viewport Private DM Messenger (Mobile Master-Detail + Edge-to-Edge Desktop). */
export function InboxPage() {
  const { t, i18n } = useTranslation('solo')
  const locale = normalizeLocale(i18n.language)
  const reducedMotion = useReducedMotion()
  const [params, setParams] = useSearchParams()
  const requestedStory = params.get('story')
  const requestedChar = params.get('char')
  const isPullAside = params.get('pullAside') === '1'
  const { catalog } = useCatalog()
  const { heard, listen, stop } = useListen()

  const [state, setState] = useState<InboxState>({ status: 'loading' })
  const [activeStory, setActiveStory] = useState<string | null>(requestedStory)
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(requestedStory))
  const [showInspector, setShowInspector] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false,
  )
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [optimisticText, setOptimisticText] = useState<string | null>(null)
  const [sendError, setSendError] = useState<'generic' | 'coins' | null>(null)
  const [autoMemoryToast, setAutoMemoryToast] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [voiceModalOpen, setVoiceModalOpen] = useState(false)
  const [menuStoryId, setMenuStoryId] = useState<string | null>(null)
  const [voicePrefs, setVoicePrefs] = useState<Record<string, string>>(readVoicePrefs)
  const [memories, setMemories] = useState<CharacterMemoryItem[]>([])
  const [memoryDraft, setMemoryDraft] = useState('')
  const [personaDraft, setPersonaDraft] = useState('')
  const [personaSaved, setPersonaSaved] = useState(false)
  const [showScrollDown, setShowScrollDown] = useState(false)
  const [activeBubbleMenu, setActiveBubbleMenu] = useState<string | null>(null)
  const [filterTab, setFilterTab] = useState<InboxFilterTab>('primary')
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => readStringList(PINNED_THREADS_KEY))
  const [rpRoomIds, setRpRoomIds] = useState<string[]>(() => readStringList(RP_ROOMS_KEY))
  const [modelTier, setModelTier] = useState<ChatModelTier>(() => readModelTier())
  const [backdropOverride, setBackdropOverride] = useState<boolean | null>(null)
  const [giftMenuOpen, setGiftMenuOpen] = useState(false)
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null)
  const [switchingCharId, setSwitchingCharId] = useState<string | null>(null)
  const [latestMeta, setLatestMeta] = useState<{
    mood?: string
    heart?: number
    trust?: number
    choices?: string[]
  } | null>(null)

  const togglePinThread = (storyId: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(storyId)
        ? prev.filter((id) => id !== storyId)
        : [storyId, ...prev].slice(0, 5)
      writeStringList(PINNED_THREADS_KEY, next)
      return next
    })
  }

  const setThreadRoomKind = (storyId: string, kind: ChatThreadKind) => {
    setRpRoomIds((prev) => {
      const next =
        kind === 'soul_rp' ? [...new Set([storyId, ...prev])] : prev.filter((id) => id !== storyId)
      writeStringList(RP_ROOMS_KEY, next)
      return next
    })
  }

  const pickModelTier = (tier: ChatModelTier) => {
    setModelTier(tier)
    try {
      localStorage.setItem(MODEL_TIER_KEY, tier)
    } catch {}
  }

  const getThreadKind = useCallback(
    (th: CharacterThread): ChatThreadKind => {
      if (th.threadKind) return th.threadKind
      if (th.format === 'chat-rp' || rpRoomIds.includes(th.story)) return 'soul_rp'
      return 'episode_dm'
    },
    [rpRoomIds],
  )

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt retries load
  useEffect(() => {
    let active = true
    setState({ status: 'loading' })
    fetchInbox(locale).then(
      async (res) => {
        if (!active) return
        if (res === 'signedOut') {
          setState({ status: 'signedOut' })
          return
        }
        let nextThreads = res.threads
        let nextQuota = res.quota
        const requestedKind = params.get('kind') === 'soul_rp' ? 'soul_rp' : undefined
        // When arriving from `/souls` -> "Start Chat" on a new character not yet in inbox, auto-initialize their thread!
        if (requestedStory && !nextThreads.some((th) => th.story === requestedStory)) {
          try {
            const started = await startInboxThread(requestedStory, { locale })
            if (active && started !== 'signedOut' && started?.thread) {
              nextThreads = [
                started.thread,
                ...nextThreads.filter((th) => th.story !== started.thread.story),
              ]
              if (started.quota) nextQuota = started.quota
              if (requestedKind === 'soul_rp') {
                setThreadRoomKind(started.thread.story, 'soul_rp')
              }
            }
          } catch {
            // If slug cannot be started, fall through to existing threads gracefully
          }
        }
        if (!active) return
        setState({ status: 'ready', threads: nextThreads, quota: nextQuota })
        setActiveStory((cur) => {
          if (requestedStory && nextThreads.some((th) => th.story === requestedStory)) {
            return requestedStory
          }
          if (cur && nextThreads.some((th) => th.story === cur)) return cur
          return nextThreads[0]?.story ?? null
        })
        if (requestedStory) {
          if (requestedKind === 'soul_rp') setThreadRoomKind(requestedStory, 'soul_rp')
          setMobileShowThread(true)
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
  const selectedPersona = selected?.playerPersona ?? ''
  useEffect(() => {
    if (!selectedStoryId) return
    setPersonaDraft(selectedPersona)
    setPersonaSaved(false)
  }, [selectedStoryId, selectedPersona])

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

  const scrollToBottom = useCallback(
    (instant = false) => {
      endRef.current?.scrollIntoView({
        behavior: instant || reducedMotion ? 'auto' : 'smooth',
        block: 'end',
      })
    },
    [reducedMotion],
  )

  const scrollSignal = selected
    ? `${selected.story}:${selected.messages.length}:${optimisticText ? 1 : 0}:${sending ? 1 : 0}`
    : ''
  useEffect(() => {
    if (!scrollSignal) return
    scrollToBottom()
  }, [scrollSignal, scrollToBottom])

  const onMessagesScroll = () => {
    const el = scrollContainerRef.current
    if (!el) return
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollDown(dist > 140)
  }

  // Auto-grow composer textarea up to 4 lines.
  const draftLen = draft.length
  useEffect(() => {
    const el = textareaRef.current
    if (!el || draftLen < 0) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }, [draftLen])

  async function onAddMemory(kind: 'memory' | 'pin', rawContent: string) {
    const content = rawContent.trim().slice(0, 200)
    if (!selected || !content) return
    const created = await addInboxMemory(selected.story, {
      kind,
      content,
      visibility: kind === 'pin' ? 'shared' : 'private',
    })
    setMemories((prev) => [created, ...prev])
    if (kind === 'memory') setMemoryDraft('')
    setActiveBubbleMenu(null)
  }

  async function onDeleteMemory(memoryId: string) {
    if (!selected) return
    await deleteInboxMemory(selected.story, memoryId)
    setMemories((prev) => prev.filter((m) => m.id !== memoryId))
  }

  async function onSavePersona() {
    if (!selected) return
    const saved = await updateInboxPersona(selected.story, personaDraft)
    setState((prev) =>
      prev.status !== 'ready'
        ? prev
        : {
            ...prev,
            threads: prev.threads.map((item) =>
              item.story === selected.story ? { ...item, playerPersona: saved } : item,
            ),
          },
    )
    setPersonaSaved(true)
    setTimeout(() => setPersonaSaved(false), 2000)
  }

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = threads.filter((th) => {
      const kind = getThreadKind(th)
      if (filterTab === 'episode_dm' && kind !== 'episode_dm') return false
      if (filterTab === 'soul_rp' && kind !== 'soul_rp') return false
      if (filterTab === 'unread') {
        const last = th.messages.at(-1)
        if (last?.sender !== 'character') return false
      }
      if (!q) return true
      return (
        th.characterName.toLowerCase().includes(q) ||
        th.storyTitle.toLowerCase().includes(q) ||
        th.messages.some((m) => m.body.toLowerCase().includes(q))
      )
    })
    return [...base].sort((a, b) => {
      const aPin = pinnedIds.includes(a.story) ? 1 : 0
      const bPin = pinnedIds.includes(b.story) ? 1 : 0
      if (aPin !== bPin) return bPin - aPin
      return b.updatedAt.localeCompare(a.updatedAt)
    })
  }, [threads, search, filterTab, pinnedIds, getThreadKind])

  const selectedThreadKind: ChatThreadKind = selected ? getThreadKind(selected) : 'episode_dm'
  const isSoulRp = selectedThreadKind === 'soul_rp'
  const showCharBackdrop = backdropOverride ?? true

  // When arriving from Group Scene "Pull Aside" (?char=alice), switch active DM character to that exact cast member
  useEffect(() => {
    if (!selected || !requestedChar) return
    if (selected.characterId === requestedChar) return
    const existsInCast = selected.cast?.some((m) => m.id === requestedChar)
    if (!existsInCast) return
    let active = true
    setSwitchingCharId(requestedChar)
    void startInboxThread(selected.story, { locale, characterId: requestedChar })
      .then((res) => {
        if (!active || res === 'signedOut') return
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
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSwitchingCharId(null)
      })
    return () => {
      active = false
    }
  }, [selected, requestedChar, locale])

  async function onSwitchCastMember(memberId: string) {
    if (!selected || selected.characterId === memberId || switchingCharId) return
    setSwitchingCharId(memberId)
    try {
      const res = await startInboxThread(selected.story, { locale, characterId: memberId })
      if (res === 'signedOut') return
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
      setParams({ story: selected.story, char: memberId }, { replace: true })
    } catch {
      // keep current character on transient error
    } finally {
      setSwitchingCharId(null)
    }
  }

  async function onShareQuote(msgId: string, body: string) {
    if (!selected) return
    const quote = `“${body
      .replace(/\*[^*]+\*/g, '')
      .trim()
      .slice(0, 220)}” — ${selected.characterName} (Excuse Podium)`
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ text: quote, url: window.location.href })
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(quote)
      }
      setCopiedQuoteId(msgId)
      setTimeout(() => setCopiedQuoteId((cur) => (cur === msgId ? null : cur)), 1800)
    } catch {
      // user cancelled share sheet
    }
  }

  const todayThreads = filteredThreads.filter((th) => isToday(th.updatedAt))
  const olderThreads = filteredThreads.filter((th) => !isToday(th.updatedAt))

  function selectThread(storyId: string) {
    stop()
    setActiveStory(storyId)
    setMobileShowThread(true)
    setMenuStoryId(null)
    setSendError(null)
    setActiveBubbleMenu(null)
    setLatestMeta(null)
    setParams({ story: storyId }, { replace: true })
  }

  async function sendText(rawText: string, action: 'send' | 'continue' | 'regenerate' = 'send') {
    const text = action === 'continue' ? rawText.trim() || '...' : rawText.trim()
    if (!selected || !text || sending) return
    setSending(true)
    setSendError(null)
    setOptimisticText(action === 'send' ? text : null)
    if (action === 'send') setDraft('')
    try {
      const playerName = readSavedPlayerName()
      const res = await replyInbox(selected.story, {
        locale,
        text,
        channel: 'dm',
        targetCharacterId: selected.characterId,
        threadKind: selectedThreadKind,
        modelTier,
        action,
        ...(playerName && { playerName }),
      })
      const lastCharMsg = [...(res.newMessages ?? [])]
        .reverse()
        .find((m) => m.sender === 'character')
      if (lastCharMsg) {
        setLatestMeta({
          ...(lastCharMsg.mood ? { mood: lastCharMsg.mood } : {}),
          ...(lastCharMsg.heartDelta !== undefined ? { heart: lastCharMsg.heartDelta } : {}),
          ...(lastCharMsg.trustDelta !== undefined ? { trust: lastCharMsg.trustDelta } : {}),
          ...(lastCharMsg.starterChoices?.length ? { choices: lastCharMsg.starterChoices } : {}),
        })
      }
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
      setDraft(text)
      if (error instanceof InboxReplyError && error.status === 402) {
        setSendError('coins')
      } else {
        setSendError('generic')
      }
    } finally {
      setOptimisticText(null)
      setSending(false)
    }
  }

  function onReplySubmit(event: FormEvent) {
    event.preventDefault()
    void sendText(draft)
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendText(draft)
    }
  }

  async function onStartDirectChat(item: CatalogSummaryItem) {
    try {
      const res = await startInboxThread(item.id, { locale })
      if (res === 'signedOut') return
      setState((prev) => {
        if (prev.status !== 'ready') return prev
        const exists = prev.threads.some((th) => th.story === res.thread.story)
        const nextThreads = exists
          ? prev.threads.map((th) => (th.story === res.thread.story ? res.thread : th))
          : [res.thread, ...prev.threads]
        return {
          status: 'ready',
          threads: nextThreads,
          quota: res.quota ?? prev.quota,
        }
      })
      setActiveStory(res.thread.story)
      setMobileShowThread(true)
      setParams({ story: res.thread.story }, { replace: true })
      setAddModalOpen(false)
    } catch {
      // keep modal open for retry
    }
  }

  async function onDeleteOrReset(storyId: string, resetOnly: boolean) {
    setMenuStoryId(null)
    try {
      await deleteInboxThread(storyId, { resetOnly, ...(resetOnly ? { channel: 'dm' } : {}) })
      const refreshed = await fetchInbox(locale)
      if (refreshed === 'signedOut') return
      setState({ status: 'ready', threads: refreshed.threads, quota: refreshed.quota })
      if (!resetOnly && activeStory === storyId) {
        const next = refreshed.threads[0]?.story ?? null
        setActiveStory(next)
        setMobileShowThread(Boolean(next))
        if (next) setParams({ story: next }, { replace: true })
        else setParams({}, { replace: true })
      }
    } catch {
      // ignore transient error
    }
  }

  const quickReplies = useMemo(() => {
    if (!selected) return []
    if (latestMeta?.choices && latestMeta.choices.length > 0) return latestMeta.choices
    const lastChar = [...selected.messages].reverse().find((m) => m.sender === 'character')
    const isQuestion = Boolean(lastChar?.body.includes('?') || lastChar?.body.includes('？'))
    return isQuestion
      ? [t('inbox.quickQuestion1'), t('inbox.quickQuestion2'), t('inbox.quickQuestion3')]
      : [t('inbox.quickDefault1'), t('inbox.quickDefault2'), t('inbox.quickDefault3')]
  }, [selected, latestMeta, t])

  const bondLevel = selected ? Math.min(10, 1 + Math.floor(selected.messages.length / 4)) : 1
  const bondProgress = selected ? ((selected.messages.length % 4) / 4) * 100 : 0
  const freeLeft = quota ? Math.max(0, quota.freeLimit - quota.freeUsed) : null

  const displayMessages: CharacterMessageItem[] = useMemo(() => {
    if (!selected) return []
    if (!optimisticText) return selected.messages
    return [
      ...selected.messages,
      {
        id: 'optimistic-msg',
        sender: 'player',
        body: optimisticText,
        createdAt: new Date().toISOString(),
        channel: 'dm',
        speakerKind: 'player',
      },
    ]
  }, [selected, optimisticText])

  if (state.status === 'loading') {
    return (
      <StageFrame wide>
        <div className="py-6">
          <RowBones label={t('inbox.title')} count={4} className="grid gap-3" />
        </div>
      </StageFrame>
    )
  }

  if (state.status === 'signedOut') {
    return (
      <StageFrame wide>
        <div className="flex flex-col items-center gap-4 rounded-card border-2 border-cream/15 bg-ink-soft p-10 text-center">
          <Sticker id="sticker.sparkles" size="lg" />
          <p className="font-display text-lead font-bold text-cream">{t('inbox.signIn')}</p>
          <Link href={loginPath('/inbox')} className={buttonClass('primary', 'lg')}>
            {t('inbox.signInCta')}
          </Link>
        </div>
      </StageFrame>
    )
  }

  if (state.status === 'failed') {
    return (
      <StageFrame wide>
        <div role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="text-lead text-cream">{t('failed')}</p>
          <Button onClick={() => setAttempt((n) => n + 1)}>{t('retry')}</Button>
        </div>
      </StageFrame>
    )
  }

  const activeVoice = selected ? voicePrefs[selected.story] : undefined

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-ink md:mt-2 md:h-[calc(100dvh-5rem)] md:border-t md:border-cream/10">
      {/* LEFT COLUMN — Thread List (Full-screen on Mobile when no thread selected) */}
      <aside
        className={`flex min-h-0 w-full shrink-0 flex-col border-cream/10 bg-ink-soft/75 md:w-72 md:border-r lg:w-80 ${
          mobileShowThread && selected ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-cream/10 px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/episodes"
              aria-label={t('common.back', { ns: 'common' })}
              className="flex size-9 shrink-0 items-center justify-center rounded-pill border border-cream/15 text-cream-dim hover:border-marquee hover:text-cream md:hidden"
            >
              <IconChevron direction="left" size={16} />
            </Link>
            <IconChat size={18} className="shrink-0 text-marquee" />
            <h1 className="truncate font-display text-lead font-black whitespace-nowrap text-cream italic">
              {t('inbox.nav')}
            </h1>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setAddModalOpen(true)}
            className="min-h-9 shrink-0 gap-1 rounded-pill px-3 whitespace-nowrap"
          >
            <IconPlus size={14} />
            {t('inbox.addFriendShort')}
          </Button>
        </div>

        <div className="flex flex-col gap-2 px-3 py-2.5">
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
              aria-label={t('inbox.searchPlaceholder')}
              className="min-h-9 w-full rounded-pill border border-cream/15 bg-ink pr-3 pl-9 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
            />
          </div>

          {/* IG-Style Scalable 4 Filter Tabs (หลัก / จากด่าน / สวมบทบาท / ยังไม่อ่าน) */}
          <div className="grid grid-cols-4 gap-1 rounded-md bg-ink p-0.5">
            {(
              [
                ['primary', t('inbox.tabPrimary')],
                ['episode_dm', t('inbox.tabEpisodeDm')],
                ['soul_rp', t('inbox.tabSoulRp')],
                ['unread', t('inbox.tabUnread')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilterTab(id)}
                className={`cursor-pointer truncate rounded-sm py-1 text-center text-micro font-semibold transition-colors ${
                  filterTab === id
                    ? 'bg-cream/[0.14] text-cream'
                    : 'text-cream-dim hover:text-cream'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Quick Discovery & Soul Creation Shortcuts */}
          <div className="flex items-center gap-1.5">
            <Link
              href="/swipe"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-pill border border-cream/12 bg-ink px-2.5 py-1 text-micro font-medium text-cream/80 hover:border-marquee hover:text-cream"
            >
              <IconSparkles size={12} className="text-marquee" />
              <span className="truncate">{t('inbox.discoverSwipe')}</span>
            </Link>
            <Link
              href="/create"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-pill border border-marquee/35 bg-marquee/10 px-2.5 py-1 text-micro font-medium text-marquee hover:bg-marquee hover:text-ink"
            >
              <IconPlus size={12} />
              <span className="truncate">{t('inbox.createSoulBtn')}</span>
            </Link>
          </div>
        </div>

        {/* Frontia / IG Notes Style "New Friends" Circular Carousel */}
        {catalog && catalog.items.length > 0 && (
          <div className="flex flex-col gap-1.5 border-b border-cream/[0.08] px-3 pb-2.5">
            <span className="text-micro font-semibold text-cream/55">
              {t('inbox.newFriendsStrip')}
            </span>
            <div className="flex gap-2.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
              {catalog.items.slice(0, 8).map((item) => {
                const leadName = pickLocale(i18n.language, item.leadNameTh, item.leadNameEn)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void onStartDirectChat(item)}
                    className="group flex w-14 shrink-0 cursor-pointer flex-col items-center gap-1"
                  >
                    <span className="relative size-11 overflow-hidden rounded-pill bg-ink ring-2 ring-marquee/55 transition-transform group-hover:scale-105">
                      {hasAsset(item.leadAssetId) && (
                        <img
                          src={assetUrl(item.leadAssetId, 160)}
                          alt={leadName}
                          loading="lazy"
                          className="size-full object-cover object-top"
                        />
                      )}
                    </span>
                    <span className="w-full truncate text-center text-micro text-cream/80 group-hover:text-cream">
                      {leadName}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pb-4 [scrollbar-width:thin]">
          {filteredThreads.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
              <p className="text-small text-cream-dim">{t('inbox.emptySidebar')}</p>
              <Button size="sm" onClick={() => setAddModalOpen(true)}>
                {t('inbox.browseCharacters')}
              </Button>
            </div>
          ) : (
            <>
              {todayThreads.length > 0 && (
                <ThreadGroup
                  label={t('inbox.today')}
                  threads={todayThreads}
                  activeStory={selected?.story ?? null}
                  menuStoryId={menuStoryId}
                  onSelect={selectThread}
                  onToggleMenu={(id) => setMenuStoryId((cur) => (cur === id ? null : id))}
                  onReset={(id) => void onDeleteOrReset(id, true)}
                  onDelete={(id) => void onDeleteOrReset(id, false)}
                />
              )}
              {olderThreads.length > 0 && (
                <ThreadGroup
                  label={t('inbox.earlier')}
                  threads={olderThreads}
                  activeStory={selected?.story ?? null}
                  menuStoryId={menuStoryId}
                  onSelect={selectThread}
                  onToggleMenu={(id) => setMenuStoryId((cur) => (cur === id ? null : id))}
                  onReset={(id) => void onDeleteOrReset(id, true)}
                  onDelete={(id) => void onDeleteOrReset(id, false)}
                />
              )}
            </>
          )}
        </div>
      </aside>

      {/* CENTER COLUMN — Immersive Character Chat (Khui AI Backdrop × Hiyam Messenger) */}
      <main
        className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-ink ${
          !mobileShowThread && selected ? 'hidden md:flex' : 'flex'
        }`}
      >
        {selected ? (
          <>
            {/* Full-Bleed Atmospheric Character Backdrop Layer (auto ON in Soul RP & Pull-Aside, 1-click toggle) */}
            {showCharBackdrop && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
              >
                {(() => {
                  const bg =
                    plateForStagePreset(selected.stagePreset) ??
                    (hasAsset(selected.backdrop) ? selected.backdrop : undefined)
                  return bg ? (
                    <img
                      src={assetUrl(bg, 1024)}
                      alt=""
                      className="absolute inset-0 size-full scale-105 object-cover opacity-35 blur-xs brightness-50"
                    />
                  ) : null
                })()}
                <div className="absolute inset-0 flex items-start justify-center pt-12">
                  <ActorAvatar
                    visual={selected.visual}
                    portrait={selected.portrait}
                    alt=""
                    pose="neutral"
                    className="h-[88%] max-w-none object-contain object-top opacity-45 drop-shadow-2xl sm:opacity-55"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/65 to-ink/95" />
              </div>
            )}

            {/* Clean Native Chat Header (Zero 390px overlap!) */}
            <header className="z-10 flex shrink-0 items-center justify-between gap-2 border-b border-cream/10 bg-ink/85 px-3 py-2.5 backdrop-blur-md sm:px-4">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label={t('inbox.backToList')}
                  className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-pill border border-cream/15 text-cream hover:border-marquee md:hidden"
                >
                  <IconChevron direction="left" size={16} />
                </button>
                <span className="relative size-10 shrink-0 overflow-hidden rounded-pill border-2 border-marquee/70 bg-ink-soft">
                  <ActorAvatar
                    visual={selected.visual}
                    portrait={selected.portrait}
                    alt={selected.characterName}
                    pose="neutral"
                    className="size-full object-cover object-top"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 size-2.5 rounded-pill border-2 border-ink bg-saved"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="min-w-0 truncate font-display text-label font-black text-cream sm:text-lead">
                      {keepThaiWords(selected.characterName)}
                    </h2>
                    <span className="shrink-0 rounded-pill bg-marquee/15 px-1.5 py-0.5 font-mono text-micro font-bold text-marquee">
                      Lv {bondLevel}
                    </span>
                  </div>
                  <p className="truncate text-caption text-cream-dim">
                    {sending ? (
                      <span className="text-marquee">{t('inbox.typingStatus')}</span>
                    ) : (
                      selected.storyTitle
                    )}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBackdropOverride((cur) => !(cur ?? showCharBackdrop))}
                  aria-label={t('inbox.toggleBackdrop')}
                  aria-pressed={showCharBackdrop}
                  title={t('inbox.toggleBackdrop')}
                  className={`flex size-9 cursor-pointer items-center justify-center rounded-pill border transition-colors ${
                    showCharBackdrop
                      ? 'border-marquee/60 bg-marquee/15 text-marquee'
                      : 'border-cream/15 text-cream-dim hover:border-marquee hover:text-cream'
                  }`}
                >
                  <IconImage size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => togglePinThread(selected.story)}
                  aria-label={t('inbox.pinThread')}
                  aria-pressed={pinnedIds.includes(selected.story)}
                  title={t('inbox.pinThread')}
                  className={`hidden size-9 cursor-pointer items-center justify-center rounded-pill border transition-colors sm:flex ${
                    pinnedIds.includes(selected.story)
                      ? 'border-marquee bg-marquee/15 text-marquee'
                      : 'border-cream/15 text-cream-dim hover:border-marquee hover:text-cream'
                  }`}
                >
                  <IconPin size={14} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setThreadRoomKind(selected.story, isSoulRp ? 'episode_dm' : 'soul_rp')
                  }
                  aria-label={isSoulRp ? t('inbox.modeSoulRp') : t('inbox.switchToSoulRp')}
                  className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-pill border px-2.5 text-micro font-semibold transition-colors ${
                    isSoulRp
                      ? 'border-marquee bg-marquee text-ink'
                      : 'border-cream/15 bg-ink-soft text-cream/80 hover:border-marquee hover:text-cream'
                  }`}
                >
                  <IconSparkles size={13} />
                  <span className="max-sm:hidden">
                    {isSoulRp ? t('inbox.modeSoulRp') : t('inbox.switchToSoulRp')}
                  </span>
                </button>
                <Link
                  href={`/inbox/${encodeURIComponent(selected.story)}/scene`}
                  aria-label={t('inbox.enterSceneCta')}
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-pill border border-marquee/60 bg-marquee/15 px-2.5 font-display text-caption font-black text-marquee transition-colors hover:bg-marquee hover:text-ink focus-visible:outline-2 focus-visible:outline-cream sm:px-3"
                >
                  <IconFilm size={14} />
                  <span className="max-sm:hidden">{t('inbox.enterSceneCta')}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setShowInspector((v) => !v)}
                  aria-label={t('inbox.toggleInspector')}
                  aria-pressed={showInspector}
                  className={`flex size-9 cursor-pointer items-center justify-center rounded-pill border transition-colors focus-visible:outline-2 focus-visible:outline-cream ${
                    showInspector
                      ? 'border-marquee bg-marquee/15 text-marquee'
                      : 'border-cream/15 bg-ink-soft text-cream-dim hover:text-cream'
                  }`}
                >
                  <IconPanelRight size={16} />
                </button>
              </div>
            </header>

            {/* Multi-Cast Switcher Strip — 1-tap switch or Pull-Aside into any cast member */}
            {selected.cast && selected.cast.length > 1 && (
              <div className="z-10 flex shrink-0 items-center gap-2 overflow-x-auto border-b border-cream/[0.08] bg-ink/75 px-3 py-1.5 backdrop-blur-md sm:px-4 [scrollbar-width:none]">
                <span className="shrink-0 text-micro font-semibold text-cream/55">
                  {t('inbox.castSwitcherLabel')}
                </span>
                {selected.cast.map((member) => {
                  const isCurrent = member.id === selected.characterId
                  return (
                    <button
                      key={member.id}
                      type="button"
                      disabled={Boolean(switchingCharId)}
                      onClick={() => void onSwitchCastMember(member.id)}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-pill border py-0.5 pr-2.5 pl-1 text-micro font-semibold transition-colors ${
                        isCurrent
                          ? 'border-marquee bg-marquee text-ink'
                          : 'border-cream/15 bg-ink-soft/80 text-cream/80 hover:border-marquee hover:text-cream'
                      }`}
                    >
                      <span className="size-5 overflow-hidden rounded-pill bg-ink">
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
            )}

            {/* Message Stream */}
            <div
              ref={scrollContainerRef}
              onScroll={onMessagesScroll}
              className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4 sm:px-6 [scrollbar-width:thin]"
            >
              <div className="mx-auto flex w-full max-w-2xl flex-col gap-1.5 pb-4">
                <p className="mx-auto mb-3 rounded-pill border border-cream/15 bg-ink/75 px-3.5 py-1 text-center text-micro text-cream-dim backdrop-blur-md">
                  {isPullAside
                    ? t('inbox.pullAsideBanner', { name: selected.characterName })
                    : selected.isDirectChat
                      ? t('inbox.directChatBanner', {
                          name: selected.characterName,
                          title: selected.storyTitle,
                        })
                      : t('inbox.fromStory', {
                          title: selected.storyTitle,
                          ending: selected.endingTitle,
                        })}
                </p>

                <AnimatePresence initial={false}>
                  {displayMessages.map((msg, idx) => {
                    const isPlayer = msg.sender === 'player'
                    const prev = displayMessages[idx - 1]
                    const next = displayMessages[idx + 1]
                    const samePrev = prev?.sender === msg.sender
                    const sameNext = next?.sender === msg.sender
                    const isLatestPlayer = isPlayer && idx === displayMessages.length - 1
                    const isListening =
                      heard?.key === `msg:${msg.id}` && heard.status === 'speaking'
                    const menuOpen = activeBubbleMenu === msg.id
                    const moodKey =
                      latestMeta?.mood && KNOWN_MOODS.has(latestMeta.mood.toLowerCase())
                        ? `inbox.mood_${latestMeta.mood.toLowerCase()}`
                        : null

                    const radius = isPlayer
                      ? `${samePrev ? 'rounded-tr-sm' : 'rounded-tr-bubble'} ${sameNext ? 'rounded-br-sm' : 'rounded-br-tail'} rounded-l-bubble`
                      : `${samePrev ? 'rounded-tl-sm' : 'rounded-tl-bubble'} ${sameNext ? 'rounded-bl-sm' : 'rounded-bl-tail'} rounded-r-bubble`

                    return (
                      <motion.div
                        key={msg.id}
                        layout="position"
                        initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={
                          reducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 360, damping: 28 }
                        }
                        className={`group flex flex-col ${isPlayer ? 'items-end' : 'items-start'} ${samePrev ? 'mt-0.5' : 'mt-3'}`}
                      >
                        <div
                          className={`flex max-w-[85%] items-end gap-2 sm:max-w-[78%] ${isPlayer ? 'flex-row-reverse' : 'flex-row'}`}
                        >
                          {!isPlayer && (
                            <span
                              className={`size-8 shrink-0 overflow-hidden rounded-pill border border-cream/20 bg-ink-soft ${sameNext ? 'invisible' : ''}`}
                            >
                              <ActorAvatar
                                visual={selected.visual}
                                portrait={selected.portrait}
                                alt=""
                                pose="neutral"
                                className="size-full object-cover object-top"
                              />
                            </span>
                          )}

                          <div
                            className={`relative px-4 py-2.5 text-body leading-relaxed ${radius} ${
                              isPlayer
                                ? 'bg-marquee font-medium text-ink shadow-sm'
                                : showCharBackdrop
                                  ? 'border border-cream/15 bg-ink-soft/80 text-cream shadow-float backdrop-blur-md'
                                  : 'border border-cream/12 bg-ink-soft text-cream shadow-sm'
                            }`}
                          >
                            {isPlayer ? (
                              <RichRoleplayText
                                text={msg.body}
                                tone="player"
                                giftSentLabel={t('inbox.giftSentLabel')}
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveBubbleMenu((cur) => (cur === msg.id ? null : msg.id))
                                }
                                className="flex w-full cursor-pointer flex-col gap-2 text-left focus-visible:outline-none"
                              >
                                {isSoulRp ? (
                                  <RichRoleplayText
                                    text={msg.body}
                                    giftSentLabel={t('inbox.giftSentLabel')}
                                  />
                                ) : (
                                  <span className="whitespace-pre-wrap">
                                    {keepThaiWords(msg.body)}
                                  </span>
                                )}
                                {/* Inline Character Expression Photo Sticker (Khui AI style) on latest mood beat in Soul RP */}
                                {isSoulRp &&
                                  msg.id === displayMessages.at(-1)?.id &&
                                  latestMeta?.mood &&
                                  hasAsset(selected.portrait) && (
                                    <div className="mt-1 flex items-center gap-2.5 self-start rounded-card border border-cream/15 bg-ink/75 p-2 backdrop-blur-sm">
                                      <img
                                        src={assetUrl(selected.portrait, 256)}
                                        alt={selected.characterName}
                                        className="size-20 rounded-md object-cover object-top"
                                      />
                                      <div className="flex flex-col gap-1 pr-1.5">
                                        <span className="text-micro font-semibold text-marquee">
                                          {moodKey ? t(moodKey as never) : latestMeta.mood}
                                        </span>
                                        {(latestMeta.heart !== undefined ||
                                          latestMeta.trust !== undefined) && (
                                          <div className="flex items-center gap-2 font-mono text-micro tabular-nums">
                                            {latestMeta.heart !== undefined &&
                                              latestMeta.heart !== 0 && (
                                                <span className="inline-flex items-center gap-0.5 text-onair">
                                                  <IconHeart size={11} />
                                                  {latestMeta.heart > 0
                                                    ? `+${latestMeta.heart}`
                                                    : latestMeta.heart}
                                                </span>
                                              )}
                                            {latestMeta.trust !== undefined &&
                                              latestMeta.trust !== 0 && (
                                                <span className="inline-flex items-center gap-0.5 text-saved">
                                                  <IconFlame size={11} />
                                                  {latestMeta.trust > 0
                                                    ? `+${latestMeta.trust}`
                                                    : latestMeta.trust}
                                                </span>
                                              )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )}
                              </button>
                            )}

                            {/* Floating hover / tap action pill for character bubbles (Pin + Share Quote + Listen) */}
                            {!isPlayer && (
                              <div
                                className={`absolute -top-3.5 right-2 flex items-center gap-1 rounded-pill border border-cream/15 bg-ink px-1.5 py-0.5 shadow-float transition-opacity ${
                                  menuOpen || isListening || copiedQuoteId === msg.id
                                    ? 'opacity-100'
                                    : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void onAddMemory('pin', msg.body)
                                  }}
                                  aria-label={t('inbox.pinMessage')}
                                  className="cursor-pointer rounded-pill px-1.5 py-0.5 text-micro font-bold text-cream-dim hover:text-marquee"
                                >
                                  {t('inbox.pinnedBadge')}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void onShareQuote(msg.id, msg.body)
                                  }}
                                  aria-label={t('inbox.shareQuote')}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-pill px-1.5 py-0.5 text-micro font-bold text-cream-dim hover:text-marquee"
                                >
                                  <IconShare size={11} />
                                  <span>
                                    {copiedQuoteId === msg.id
                                      ? t('inbox.quoteCopied')
                                      : t('inbox.shareQuote')}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  aria-label={t('inbox.listen')}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    isListening
                                      ? stop()
                                      : listen(`msg:${msg.id}`, {
                                          locale,
                                          say: msg.body,
                                          who: {
                                            portrait: selected.portrait,
                                            ...(activeVoice ? { voice: activeVoice } : {}),
                                          },
                                        })
                                  }}
                                  className={`cursor-pointer rounded-pill p-1 ${
                                    isListening ? 'text-marquee' : 'text-cream-dim hover:text-cream'
                                  }`}
                                >
                                  <IconVolume size={13} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {!sameNext && (
                          <div
                            className={`mt-1 flex items-center gap-1 text-micro text-cream-dim/75 ${isPlayer ? 'pr-1' : 'pl-10'}`}
                          >
                            <span>{formatClock(msg.createdAt, i18n.language)}</span>
                            {isLatestPlayer && (
                              <span className="inline-flex items-center gap-0.5 text-marquee/80">
                                <IconCheck size={11} />
                                {optimisticText ? t('inbox.sending') : t('inbox.sentStatus')}
                              </span>
                            )}
                          </div>
                        )}
                      </motion.div>
                    )
                  })}
                </AnimatePresence>

                {/* Animated 60fps Typing Indicator (Hiyam frame 018 style) */}
                <AnimatePresence>
                  {sending && (
                    <motion.div
                      key="typing-indicator"
                      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      className="mt-3 flex items-end gap-2"
                    >
                      <span className="size-8 shrink-0 overflow-hidden rounded-pill border border-cream/15 bg-ink-soft">
                        <ActorAvatar
                          visual={selected.visual}
                          portrait={selected.portrait}
                          alt=""
                          pose="neutral"
                          className="size-full object-cover object-top"
                        />
                      </span>
                      <div className="flex items-center gap-1.5 rounded-bubble rounded-bl-tail border border-cream/15 bg-ink-soft/85 px-4 py-3 backdrop-blur-md">
                        {[0, 1, 2].map((dot) => (
                          <motion.span
                            key={dot}
                            animate={
                              reducedMotion ? undefined : { y: [0, -4, 0], opacity: [0.4, 1, 0.4] }
                            }
                            transition={{
                              repeat: Number.POSITIVE_INFINITY,
                              duration: 0.9,
                              delay: dot * 0.16,
                            }}
                            className="size-2 rounded-pill bg-cream-dim"
                          />
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Auto-Memory Toast Chip */}
                <AnimatePresence>
                  {autoMemoryToast && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="mx-auto mt-2 flex items-center gap-1.5 rounded-pill border border-marquee/40 bg-marquee/15 px-3 py-1 text-micro font-bold text-marquee backdrop-blur-md"
                    >
                      <IconSpark size={12} />
                      <span className="line-clamp-1">
                        {t('inbox.autoRemembered', { fact: autoMemoryToast })}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div ref={endRef} />
              </div>

              {/* Scroll-to-bottom floating pill */}
              <AnimatePresence>
                {showScrollDown && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    onClick={() => scrollToBottom()}
                    className="sticky bottom-3 mx-auto inline-flex cursor-pointer items-center gap-1 rounded-pill border border-marquee/60 bg-ink-soft/95 px-3 py-1.5 font-display text-micro font-bold text-marquee shadow-float backdrop-blur-md"
                  >
                    <IconArrowDown size={13} />
                    {t('inbox.scrollToBottom')}
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Composer with Hiyam Gift Drawer & YOUR MOVE cards */}
            <div className="relative z-10 shrink-0 border-t border-cream/10 bg-ink/85 px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-5">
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

                {/* Hiyam Gift / Comedy Bribe Drawer Popover */}
                <AnimatePresence>
                  {giftMenuOpen && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      className="rounded-card border border-marquee/35 bg-ink-soft/95 p-3 shadow-float backdrop-blur-md"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-caption font-bold text-marquee">
                          <IconGift size={14} />
                          {t('inbox.giftHeading')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setGiftMenuOpen(false)}
                          aria-label={t('common.close', { ns: 'common' })}
                          className="cursor-pointer rounded-pill p-1 text-cream-dim hover:text-cream"
                        >
                          <IconX size={14} />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {CHAT_GIFTS.map((gift) => {
                          const label = t(gift.key as never) as string
                          return (
                            <button
                              key={gift.id}
                              type="button"
                              disabled={sending}
                              onClick={() => {
                                setGiftMenuOpen(false)
                                void sendText(`[GIFT:${gift.assetId}|${label}] *${label}*`)
                              }}
                              className="group flex cursor-pointer flex-col items-center gap-1.5 rounded-md border border-cream/12 bg-ink/80 p-2 text-center transition-colors hover:border-marquee hover:bg-marquee/10 disabled:opacity-45"
                            >
                              {hasAsset(gift.assetId) && (
                                <img
                                  src={assetUrl(gift.assetId, 160)}
                                  alt={label}
                                  className="size-11 object-contain transition-transform group-hover:scale-110"
                                />
                              )}
                              <span className="line-clamp-2 text-micro leading-tight font-medium text-cream/85">
                                {label}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Hiyam YOUR MOVE Cards (Soul RP) or Compact Quick Replies (DM) */}
                {!draft.trim() && !sending && (
                  <div className="flex flex-col gap-1">
                    {isSoulRp && (
                      <span className="px-1 font-mono text-micro font-bold tracking-wider text-marquee/80 uppercase">
                        {t('inbox.yourMoveLabel')}
                      </span>
                    )}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                      {quickReplies.map((reply) => (
                        <button
                          key={reply}
                          type="button"
                          onClick={() => void sendText(reply)}
                          className={`shrink-0 cursor-pointer transition-colors ${
                            isSoulRp
                              ? 'rounded-card border border-cream/15 bg-ink-soft/85 px-3.5 py-1.5 text-caption font-medium text-cream backdrop-blur-sm hover:border-marquee hover:bg-marquee/15'
                              : 'rounded-pill border border-cream/15 bg-ink-soft px-3 py-1 text-caption text-cream-dim hover:border-marquee hover:text-cream'
                          }`}
                        >
                          {reply}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={onReplySubmit} className="flex items-end gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setGiftMenuOpen((v) => !v)}
                    aria-label={t('inbox.giftBtn')}
                    aria-pressed={giftMenuOpen}
                    title={t('inbox.giftBtn')}
                    className={`flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-pill border transition-colors ${
                      giftMenuOpen
                        ? 'border-marquee bg-marquee text-ink'
                        : 'border-cream/15 bg-ink-soft text-cream-dim hover:border-marquee hover:text-marquee'
                    }`}
                  >
                    <IconGift size={18} />
                  </button>
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={onComposerKeyDown}
                    placeholder={t('inbox.replyPlaceholder', { name: selected.characterName })}
                    maxLength={isSoulRp ? 1000 : 240}
                    disabled={sending}
                    className="min-h-11 max-h-30 flex-1 resize-none rounded-bubble border border-cream/15 bg-ink-soft/90 px-4 py-2.5 text-body text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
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

                {/* Row 2 Roleplay Power Toolbar (strictly shown ONLY in soul_rp rooms — keeps episode_dm clean!) */}
                {isSoulRp && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setDraft((d) => `${d}*  *`)}
                        className="cursor-pointer rounded-sm bg-ink-soft px-2 py-1 font-mono text-micro text-cream/80 ring-1 ring-cream/12 hover:text-marquee"
                      >
                        * *
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraft((d) => `${d}" "`)}
                        className="cursor-pointer rounded-sm bg-ink-soft px-2 py-1 font-mono text-micro text-cream/80 ring-1 ring-cream/12 hover:text-marquee"
                      >
                        " "
                      </button>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => void sendText('...', 'continue')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-ink-soft px-2.5 py-1 text-micro font-medium text-marquee ring-1 ring-marquee/35 hover:bg-marquee hover:text-ink disabled:opacity-40"
                      >
                        <IconSparkles size={11} />
                        {t('inbox.aiContinue')}
                      </button>
                      <button
                        type="button"
                        disabled={sending || selected.messages.length === 0}
                        onClick={() => {
                          const lastPlayer = [...selected.messages]
                            .reverse()
                            .find((m) => m.sender === 'player')
                          void sendText(lastPlayer?.body ?? '...', 'regenerate')
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-ink-soft px-2 py-1 text-micro text-cream/75 ring-1 ring-cream/12 hover:text-cream disabled:opacity-40"
                      >
                        <IconRefresh size={11} />
                        {t('inbox.regenerate')}
                      </button>
                    </div>

                    {/* 4-Tier Human-Friendly OpenRouter AI Model Picker */}
                    <div className="flex items-center gap-1">
                      {(['economy', 'balanced', 'deep', 'master'] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => pickModelTier(tier)}
                          className={`cursor-pointer rounded-pill px-2 py-0.5 text-micro font-medium tabular-nums transition-colors ${
                            modelTier === tier
                              ? 'bg-marquee text-ink'
                              : 'bg-ink-soft text-cream/65 ring-1 ring-cream/12 hover:text-cream'
                          }`}
                        >
                          {t(`inbox.tier_${tier}`)} · {CHAT_MODEL_TIERS[tier].coins}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-micro text-cream-dim/70">
                  <span>{t('inbox.fictionalNotice')}</span>
                  {quota && (
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-cream-dim">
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
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <Sticker id="sticker.sparkles" size="lg" />
            <h2 className="font-display text-heading font-black text-cream italic">
              {t('inbox.pickTitle')}
            </h2>
            <p className="max-w-md text-body text-cream-dim">{t('inbox.pickBody')}</p>
            <Button onClick={() => setAddModalOpen(true)} className="gap-2">
              <IconPlus size={16} />
              {t('inbox.pickCta')}
            </Button>
          </div>
        )}
      </main>

      {/* RIGHT INSPECTOR — Collapsible Desktop Drawer / Mobile Bottom Sheet */}
      {selected && showInspector && (
        <aside className="fixed inset-0 z-40 flex items-end justify-end bg-ink/70 backdrop-blur-xs xl:static xl:z-auto xl:w-80 xl:shrink-0 xl:bg-transparent xl:backdrop-blur-none">
          <div className="flex max-h-[85dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-card border-t-2 border-marquee/40 bg-ink-soft p-4 xl:h-full xl:max-h-none xl:rounded-none xl:border-t-0 xl:border-l xl:border-cream/10 [scrollbar-width:thin]">
            <div className="flex items-center justify-between xl:hidden">
              <strong className="font-display text-lead font-black text-cream">
                {keepThaiWords(selected.characterName)}
              </strong>
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                aria-label={t('common.close', { ns: 'common' })}
                className="flex size-8 cursor-pointer items-center justify-center rounded-pill border border-cream/20 text-cream-dim"
              >
                <IconX size={15} />
              </button>
            </div>

            <div className="relative isolate aspect-[3/4] max-h-64 w-full shrink-0 overflow-hidden rounded-card border border-marquee/45 bg-ink shadow-float">
              {(() => {
                const bg =
                  plateForStagePreset(selected.stagePreset) ??
                  (hasAsset(selected.backdrop) ? selected.backdrop : undefined)
                return bg ? (
                  <img
                    src={assetUrl(bg, 512)}
                    alt=""
                    className="absolute inset-0 -z-10 size-full object-cover brightness-75"
                  />
                ) : null
              })()}
              <ActorAvatar
                visual={selected.visual}
                portrait={selected.portrait}
                alt={selected.characterName}
                pose="neutral"
                className="mx-auto size-full object-cover object-top drop-shadow-md"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink via-ink/60 to-transparent"
              />
            </div>

            <div className="flex shrink-0 items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-display text-title font-black text-cream">
                  {keepThaiWords(selected.characterName)}
                </h3>
                <p className="truncate text-caption text-cream-dim">{selected.storyTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => togglePinThread(selected.story)}
                aria-label={t('inbox.pinThread')}
                aria-pressed={pinnedIds.includes(selected.story)}
                className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-pill border transition-colors ${
                  pinnedIds.includes(selected.story)
                    ? 'border-marquee bg-marquee/15 text-marquee'
                    : 'border-cream/15 text-cream-dim hover:border-marquee hover:text-cream'
                }`}
              >
                <IconPin size={13} />
              </button>
            </div>

            {/* Bond Level */}
            <div className="flex shrink-0 flex-col gap-1.5 rounded-card border border-cream/10 bg-ink p-3">
              <div className="flex items-center justify-between text-caption">
                <span className="font-display font-bold text-cream">{t('inbox.bondLabel')}</span>
                <span className="font-mono font-bold text-marquee">
                  Lv {bondLevel} · {t('inbox.msgsCount', { count: selected.messages.length })}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-pill bg-cream/10">
                <div
                  className="h-full rounded-pill bg-marquee transition-all"
                  style={{ width: `${Math.max(12, bondProgress)}%` }}
                />
              </div>
              <p className="text-micro text-cream-dim">
                {t('inbox.statusLabel', {
                  status: isSoulRp ? t('inbox.modeSoulRp') : selected.endingTitle,
                })}
              </p>
            </div>

            {/* Player Persona ("WHO ARE YOU IN THIS STORY?" — Hiyam frame 015) */}
            <div className="flex flex-col gap-2 rounded-lg border border-cream/10 bg-ink p-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-caption font-bold text-cream">
                  {t('inbox.personaHeading')}
                </span>
                {personaSaved && (
                  <span className="text-micro font-bold text-saved">{t('inbox.personaSaved')}</span>
                )}
              </div>
              <p className="text-micro text-cream-dim">{t('inbox.personaHint')}</p>
              <textarea
                rows={2}
                value={personaDraft}
                onChange={(e) => setPersonaDraft(e.target.value)}
                maxLength={240}
                placeholder={t('inbox.personaPlaceholder')}
                className="w-full resize-none rounded-md border border-cream/15 bg-ink-soft px-2.5 py-2 text-caption text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
              />
              <Button size="sm" variant="secondary" onClick={() => void onSavePersona()}>
                {t('inbox.memoryAdd')}
              </Button>
            </div>

            {/* Voice selector */}
            <button
              type="button"
              onClick={() => setVoiceModalOpen(true)}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-cream/15 bg-ink px-3 py-2.5 text-left transition-colors hover:border-marquee"
            >
              <span className="flex items-center gap-2 text-caption font-bold text-cream">
                <IconVolume size={15} className="text-marquee" />
                {activeVoice ? t('inbox.voiceCustom') : t('inbox.voiceTitle')}
              </span>
              <span className="text-micro font-bold text-marquee">{t('inbox.voiceChange')}</span>
            </button>

            {/* Rolling Story Summary */}
            {selected.summary && (
              <div className="flex flex-col gap-1 rounded-lg border border-cream/10 bg-ink p-3">
                <span className="font-display text-caption font-bold text-marquee">
                  {t('inbox.summaryHeading')}
                </span>
                <p className="text-micro leading-relaxed text-cream-dim">{selected.summary}</p>
              </div>
            )}

            {/* 4-Tier Memories & Pinned Notes */}
            <div className="flex flex-col gap-2 rounded-lg border border-cream/10 bg-ink p-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-caption font-bold text-cream">
                  {t('inbox.memoriesHeading')}
                </span>
                <span className="font-mono text-micro text-cream-dim">{memories.length}</span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void onAddMemory('memory', memoryDraft)
                }}
                className="flex flex-col gap-1.5"
              >
                <input
                  type="text"
                  value={memoryDraft}
                  onChange={(e) => setMemoryDraft(e.target.value)}
                  placeholder={t('inbox.memoryPlaceholder')}
                  maxLength={200}
                  className="min-h-9 w-full rounded-md border border-cream/15 bg-ink-soft px-2.5 text-caption text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={!memoryDraft.trim()}
                  className="w-full"
                >
                  {t('inbox.memoryAdd')}
                </Button>
              </form>
              {memories.length === 0 ? (
                <p className="text-micro text-cream-dim">{t('inbox.memoriesEmpty')}</p>
              ) : (
                <ul className="flex max-h-52 flex-col gap-1.5 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
                  {memories.map((mem) => (
                    <li
                      key={mem.id}
                      className="flex items-start justify-between gap-2 rounded-md border border-cream/10 bg-ink-soft px-2.5 py-2 text-micro text-cream"
                    >
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="mb-0.5 flex flex-wrap items-center gap-1">
                          {mem.kind === 'pin' && (
                            <span className="rounded bg-marquee/20 px-1 py-0.5 font-bold text-marquee">
                              {t('inbox.pinnedBadge')}
                            </span>
                          )}
                          {mem.kind === 'auto' && (
                            <span className="rounded bg-saved/20 px-1 py-0.5 font-bold text-saved">
                              {t('inbox.autoBadge')}
                            </span>
                          )}
                          {mem.visibility && (
                            <span className="rounded bg-cream/10 px-1 py-0.5 text-cream-dim">
                              {t(
                                mem.visibility === 'shared'
                                  ? 'inbox.sharedBadge'
                                  : 'inbox.privateBadge',
                              )}
                            </span>
                          )}
                        </span>
                        {mem.content}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteMemory(mem.id)}
                        aria-label={t('inbox.deleteChat')}
                        className="shrink-0 cursor-pointer text-cream-dim hover:text-onair"
                      >
                        <IconTrash size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-auto flex flex-col gap-2 pt-2">
              <Link
                href={`/inbox/${encodeURIComponent(selected.story)}/scene`}
                className={`${buttonClass('primary', 'sm')} w-full gap-1.5`}
              >
                <IconFilm size={15} />
                {t('inbox.enterSceneCta')}
              </Link>
              <Link
                href={`/stories/${encodeURIComponent(selected.story)}/play`}
                className={`${buttonClass('secondary', 'sm')} w-full`}
              >
                {t('inbox.playEpisodeCta')}
              </Link>
              <Link
                href={`/stories/${encodeURIComponent(selected.story)}`}
                className={`${buttonClass('ghost', 'sm')} w-full`}
              >
                {t('inbox.episodeDetails')}
              </Link>
            </div>
          </div>
        </aside>
      )}

      {/* Add-Friend / Browse Characters Modal */}
      {addModalOpen && (
        <AddCharacterModal
          catalog={catalog?.items ?? []}
          existingStoryIds={new Set(threads.map((th) => th.story))}
          onPick={(item) => void onStartDirectChat(item)}
          onClose={() => setAddModalOpen(false)}
        />
      )}

      {/* Voice Picker Modal */}
      {voiceModalOpen && selected && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[85dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-card border-2 border-marquee/60 bg-ink-soft p-5 shadow-offset-onair">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-title font-black text-cream">
                {t('inbox.voiceTitle')}
              </h2>
              <Button size="sm" variant="ghost" onClick={() => setVoiceModalOpen(false)}>
                ✕
              </Button>
            </div>
            <VoicePicker
              portrait={selected.portrait}
              value={activeVoice}
              locale={locale}
              sample={selected.messages[0]?.body ?? selected.characterName}
              onPick={(nextVoice) => {
                if (!nextVoice) return
                saveVoicePref(selected.story, nextVoice)
                setVoicePrefs((prev) => ({ ...prev, [selected.story]: nextVoice }))
              }}
              onClose={() => setVoiceModalOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function ThreadGroup({
  label,
  threads,
  activeStory,
  menuStoryId,
  onSelect,
  onToggleMenu,
  onReset,
  onDelete,
}: {
  label: string
  threads: CharacterThread[]
  activeStory: string | null
  menuStoryId: string | null
  onSelect: (storyId: string) => void
  onToggleMenu: (storyId: string) => void
  onReset: (storyId: string) => void
  onDelete: (storyId: string) => void
}) {
  const { t, i18n } = useTranslation('solo')
  return (
    <div className="flex flex-col gap-1">
      <span className="px-2.5 text-micro font-bold text-cream-dim">{label}</span>
      <ul className="flex flex-col gap-0.5">
        {threads.map((th) => {
          const active = th.story === activeStory
          const latest = th.messages.at(-1)?.body ?? th.storyTitle
          const menuOpen = menuStoryId === th.story
          return (
            <li key={th.story} className="relative">
              <div
                className={`group flex items-center gap-2.5 rounded-card px-2.5 py-2 transition-colors ${
                  active ? 'bg-marquee/15 ring-1 ring-marquee/50' : 'hover:bg-cream/5'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(th.story)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                >
                  <span className="size-11 shrink-0 overflow-hidden rounded-pill border border-cream/15 bg-ink">
                    <ActorAvatar
                      visual={th.visual}
                      portrait={th.portrait}
                      alt={th.characterName}
                      pose="neutral"
                      className="size-full object-cover object-top"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-1">
                      <span
                        className={`block truncate font-display text-small font-bold ${
                          active ? 'text-marquee' : 'text-cream'
                        }`}
                      >
                        {keepThaiWords(th.characterName)}
                      </span>
                      <span className="shrink-0 text-micro text-cream-dim/70">
                        {formatClock(th.updatedAt, i18n.language)}
                      </span>
                    </span>
                    <span className="block truncate text-caption text-cream-dim">{latest}</span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={t('inbox.chatActions')}
                  onClick={() => onToggleMenu(th.story)}
                  className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-pill text-cream-dim opacity-70 hover:bg-cream/10 hover:text-cream"
                >
                  <IconDots size={15} />
                </button>
              </div>
              {menuOpen && (
                <div className="absolute top-11 right-2 z-30 flex min-w-44 flex-col rounded-lg border border-cream/20 bg-ink p-1 shadow-offset-onair">
                  <button
                    type="button"
                    onClick={() => onReset(th.story)}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-caption text-cream hover:bg-cream/10"
                  >
                    <IconSpark size={14} className="text-marquee" />
                    {t('inbox.resetChat')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(th.story)}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-caption text-onair hover:bg-onair/15"
                  >
                    <IconTrash size={14} />
                    {t('inbox.deleteChat')}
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
  catalog,
  existingStoryIds,
  onPick,
  onClose,
}: {
  catalog: CatalogSummaryItem[]
  existingStoryIds: Set<string>
  onPick: (item: CatalogSummaryItem) => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('solo')
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? catalog.filter((item) =>
          [item.leadNameTh, item.leadNameEn, item.titleTh, item.titleEn].some((s) =>
            s.toLowerCase().includes(q),
          ),
        )
      : catalog
    return list.slice(0, 36)
  }, [catalog, query])

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[85dvh] w-full max-w-2xl flex-col gap-4 rounded-card border-2 border-marquee/60 bg-ink-soft p-5 shadow-offset-onair">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-title font-black text-cream">
              {t('inbox.addModalTitle')}
            </h2>
            <p className="text-caption text-cream-dim">{t('inbox.addModalSub')}</p>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose}>
            ✕
          </Button>
        </div>

        <div className="relative">
          <IconSearch
            size={16}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-cream-dim"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('inbox.addModalSearch')}
            className="min-h-11 w-full rounded-pill border border-cream/15 bg-ink pr-4 pl-10 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
          />
        </div>

        <ul className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 [scrollbar-width:thin]">
          {filtered.map((item) => {
            const name = pickLocale(i18n.language, item.leadNameTh, item.leadNameEn)
            const title = pickLocale(i18n.language, item.titleTh, item.titleEn)
            const already = existingStoryIds.has(item.id)
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onPick(item)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-cream/15 bg-ink p-2.5 text-left transition-colors hover:border-marquee"
                >
                  <span className="size-12 shrink-0 overflow-hidden rounded-pill border border-cream/15 bg-ink-soft">
                    <ActorAvatar
                      visual={item.actorPreview}
                      portrait={item.leadAssetId}
                      alt={name}
                      pose="neutral"
                      className="size-full object-cover object-top"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-small font-bold text-cream">
                      {keepThaiWords(name)}
                    </span>
                    <span className="block truncate text-caption text-cream-dim">{title}</span>
                  </span>
                  <span className="shrink-0 rounded-pill border border-marquee/60 px-2.5 py-1 font-display text-micro font-bold text-marquee">
                    {already ? t('inbox.openExisting') : t('inbox.startChatChip')}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
