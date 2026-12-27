import {
  type CustomCardEntry,
  type CustomCardKind,
  CustomCardSingleResponse,
  CustomCardsResponse,
} from '@ep/contracts'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'

const POLL_MS = 4000

const SPARK_BURST = [
  { id: 'sp-1', x: -34, y: -18, tone: 'bg-marquee' },
  { id: 'sp-2', x: 36, y: -20, tone: 'bg-saved' },
  { id: 'sp-3', x: -24, y: 16, tone: 'bg-drama' },
  { id: 'sp-4', x: 28, y: 14, tone: 'bg-chaos' },
  { id: 'sp-5', x: 0, y: -24, tone: 'bg-cream' },
] as const

export function useRoomCustomCards({
  roomCode,
  enabled,
  playerToken,
  fakeMode,
}: {
  roomCode: string
  enabled: boolean
  playerToken?: string | null
  fakeMode: boolean
}) {
  const { t } = useTranslation('cards')
  const [cards, setCards] = useState<CustomCardEntry[]>(() =>
    fakeMode
      ? [
          {
            id: 'preview-custom-1',
            kind: 'must',
            word: t('sabotage.custom.sampleMust'),
            authorPlayerId: 'preview-jury-1',
            authorName: t('sabotage.custom.sampleAuthorA'),
            status: 'pending',
            createdAt: 1,
          },
          {
            id: 'preview-custom-2',
            kind: 'banned',
            word: t('sabotage.custom.sampleBanned'),
            authorPlayerId: 'preview-jury-2',
            authorName: t('sabotage.custom.sampleAuthorB'),
            status: 'pending',
            createdAt: 2,
          },
        ]
      : [],
  )

  const refresh = useCallback(async () => {
    if (!enabled || fakeMode) return
    try {
      const headers: Record<string, string> = {}
      if (playerToken) headers.authorization = `Bearer ${playerToken}`
      const res = await fetch(`/api/rooms/${roomCode}/cards/custom`, {
        headers,
        credentials: playerToken ? 'omit' : 'include',
        signal: AbortSignal.timeout(4000),
      })
      if (!res.ok) return
      const parsed = CustomCardsResponse.safeParse(await res.json())
      if (parsed.success) setCards(parsed.data.cards)
    } catch {
      // Transient polling errors are ignored; next tick retries cleanly.
    }
  }, [enabled, fakeMode, playerToken, roomCode])

  useEffect(() => {
    if (!enabled || fakeMode) return
    void refresh()
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, POLL_MS)
    const onVisible = () => {
      if (!document.hidden) void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled, fakeMode, refresh])

  return { cards, setCards, refresh }
}

/** Host moderation queue shown on the TV Sabotage stage when players suggest custom words. */
export function CustomCardQueue({
  roomCode,
  canModerate,
  fakeMode,
}: {
  roomCode: string
  canModerate: boolean
  fakeMode: boolean
}) {
  const { t } = useTranslation('cards')
  const reduceMotion = useReducedMotion()
  const { cards, setCards } = useRoomCustomCards({
    roomCode,
    enabled: canModerate,
    fakeMode,
  })
  const [busyId, setBusyId] = useState<string | null>(null)
  const [lastDecision, setLastDecision] = useState<'approved' | 'rejected'>('approved')

  const pending = cards.filter((card) => card.status === 'pending')
  const approvedCount = cards.filter((card) => card.status === 'approved').length

  if (!canModerate || (pending.length === 0 && approvedCount === 0)) return null

  const onModerate = async (cardId: string, decision: 'approved' | 'rejected') => {
    if (busyId) return
    setBusyId(cardId)
    setLastDecision(decision)
    if (fakeMode) {
      setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, status: decision } : c)))
      setBusyId(null)
      return
    }
    try {
      const res = await fetch(`/api/rooms/${roomCode}/cards/custom/${cardId}/moderate`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision }),
        signal: AbortSignal.timeout(4000),
      })
      if (!res.ok) return
      const parsed = CustomCardSingleResponse.safeParse(await res.json())
      if (parsed.success) {
        setCards((prev) => prev.map((c) => (c.id === cardId ? parsed.data.card : c)))
      }
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card
      variant="stage"
      data-testid="custom-card-queue"
      className="flex flex-col gap-3 rounded-card border-2 border-marquee/70 bg-ink-soft/95 p-4 shadow-stage"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Sticker id="sticker.sparkles" size="sm" />
          <h2 className="font-display text-lead font-bold text-marquee">
            {t('sabotage.custom.queueTitle')}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pending.length > 0 && (
            <Pill tone="marquee" className="gap-1.5">
              <span className="relative flex size-2" aria-hidden="true">
                <span className="absolute inline-flex size-full animate-ping rounded-pill bg-ink/70 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2 rounded-pill bg-ink" />
              </span>
              <span>{t('sabotage.custom.pendingCount', { count: pending.length })}</span>
            </Pill>
          )}
          {approvedCount > 0 && (
            <motion.div
              key={approvedCount}
              initial={reduceMotion ? false : { scale: 1.2 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 460, damping: 22 }}
            >
              <Pill tone="saved">
                {t('sabotage.custom.approvedCount', { count: approvedCount })}
              </Pill>
            </motion.div>
          )}
        </div>
      </div>

      {pending.length === 0 ? (
        <motion.p
          initial={reduceMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="font-body text-small font-medium text-cream-dim"
        >
          {t('sabotage.custom.emptyQueue')}
        </motion.p>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          <AnimatePresence mode="popLayout" initial={false}>
            {pending.slice(0, 4).map((card) => {
              const isMust = card.kind === 'must'
              return (
                <motion.li
                  key={card.id}
                  layout={!reduceMotion}
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.94, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={
                    reduceMotion
                      ? { opacity: 0 }
                      : {
                          opacity: 0,
                          scale: 0.92,
                          x: lastDecision === 'approved' ? 28 : -24,
                        }
                  }
                  transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                  className={`flex items-center justify-between gap-3 rounded-md border-2 border-cream/20 border-l-4 bg-ink/90 px-3.5 py-2.5 transition-colors duration-fast hover:border-marquee/60 ${
                    isMust ? 'border-l-saved' : 'border-l-onair'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={isMust ? 'saved' : 'onair'}>{t(`sabotage.${card.kind}`)}</Pill>
                      <span className="truncate font-body text-lead font-bold text-cream">
                        {card.word}
                      </span>
                    </div>
                    <p className="mt-0.5 font-body text-caption text-cream-dim">
                      {t('sabotage.custom.byAuthor', { name: card.authorName })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      variant="saved"
                      size="sm"
                      disabled={busyId === card.id}
                      onClick={() => void onModerate(card.id, 'approved')}
                    >
                      {t('sabotage.custom.approve')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === card.id}
                      onClick={() => void onModerate(card.id, 'rejected')}
                    >
                      {t('sabotage.custom.reject')}
                    </Button>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
    </Card>
  )
}

type SubmitFeedback = { id: number; tone: 'ok' | 'err'; text: string } | null

/** Phone composer letting jurors/speakers propose custom sabotage words for host approval. */
export function CustomCardComposer({
  roomCode,
  kind,
  maxChars,
  playerToken,
  fakeMode,
  authorPlayerId,
  authorName,
  cards,
  onCreated,
}: {
  roomCode: string
  kind: CustomCardKind
  maxChars: number
  playerToken: string | null
  fakeMode: boolean
  authorPlayerId: string
  authorName: string
  cards: readonly CustomCardEntry[]
  onCreated: (card: CustomCardEntry) => void
}) {
  const { t } = useTranslation('cards')
  const reduceMotion = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<SubmitFeedback>(null)

  const ownLatest = [...cards].reverse().find((c) => c.authorPlayerId === authorPlayerId)
  const isMust = kind === 'must'
  const charCount = [...draft.trim()].length
  const fillPct = Math.min(100, Math.round((charCount / Math.max(1, maxChars)) * 100))

  const onSubmit = async () => {
    const trimmed = draft.trim()
    if (!trimmed || busy || (!playerToken && !fakeMode)) return
    setBusy(true)
    setFeedback(null)
    const feedbackId = Date.now()
    if (fakeMode) {
      const fakeCard: CustomCardEntry = {
        id: `fake-custom-${feedbackId}`,
        kind,
        word: trimmed,
        authorPlayerId,
        authorName,
        status: 'approved',
        createdAt: feedbackId,
      }
      onCreated(fakeCard)
      setDraft('')
      setFeedback({ id: feedbackId, tone: 'ok', text: t('sabotage.custom.approvedNotice') })
      setBusy(false)
      return
    }
    try {
      const res = await fetch(`/api/rooms/${roomCode}/cards/custom`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${playerToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ kind, word: trimmed }),
        signal: AbortSignal.timeout(5000),
      })
      if (res.status === 422) {
        setFeedback({ id: feedbackId, tone: 'err', text: t('sabotage.custom.unsafeError') })
        return
      }
      if (res.status === 429) {
        setFeedback({ id: feedbackId, tone: 'err', text: t('sabotage.custom.rateLimitError') })
        return
      }
      if (res.status === 409) {
        setFeedback({ id: feedbackId, tone: 'err', text: t('sabotage.custom.quotaError') })
        return
      }
      if (!res.ok) {
        setFeedback({ id: feedbackId, tone: 'err', text: t('sabotage.custom.genericError') })
        return
      }
      const parsed = CustomCardSingleResponse.safeParse(await res.json())
      if (parsed.success) {
        onCreated(parsed.data.card)
        setDraft('')
        setFeedback({ id: feedbackId, tone: 'ok', text: t('sabotage.custom.pendingNotice') })
      }
    } catch {
      setFeedback({ id: feedbackId, tone: 'err', text: t('sabotage.custom.genericError') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2" data-testid="custom-card-composer">
      <AnimatePresence mode="wait" initial={false}>
        {!open ? (
          <motion.div
            key="composer-banner"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.09, ease: 'easeOut' }}
          >
            <Button
              type="button"
              variant="secondary"
              size="tile"
              aria-expanded={false}
              className="group relative w-full justify-between gap-3 overflow-hidden rounded-card border-3! border-ink! bg-cream! px-4 py-3 text-left text-ink! shadow-offset-marquee hover:bg-cream-warm!"
              onClick={() => setOpen(true)}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -left-2 h-5 w-3 -translate-y-1/2 rounded-r-pill border-y-2 border-r-2 border-ink bg-ink"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -right-2 h-5 w-3 -translate-y-1/2 rounded-l-pill border-y-2 border-l-2 border-ink bg-ink"
              />
              <span className="flex min-w-0 items-center gap-2.5 pl-1">
                <span className="inline-flex shrink-0 transition-transform duration-fast group-hover:rotate-12 group-hover:scale-110 motion-reduce:transition-none">
                  <Sticker id="sticker.sparkles" size="sm" />
                </span>
                <span className="flex min-w-0 flex-col items-start gap-0.5">
                  <span className="font-display text-lead leading-tight font-extrabold text-ink">
                    {t('sabotage.custom.openCta')}
                  </span>
                  <span className="font-body text-caption leading-snug font-semibold text-muted-on-cream">
                    {t('sabotage.custom.openHint')}
                  </span>
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center rounded-pill border-2 border-ink bg-marquee px-3 py-1 font-display text-caption font-extrabold text-ink shadow-offset-onair transition-transform duration-fast group-hover:scale-105 motion-reduce:transition-none">
                {t('sabotage.custom.openBadge')}
              </span>
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key="composer-open"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: -4 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: { type: 'spring', stiffness: 520, damping: 32 },
            }}
            exit={
              reduceMotion
                ? { opacity: 0, transition: { duration: 0.05 } }
                : { opacity: 0, scale: 0.98, y: -4, transition: { duration: 0.08, ease: 'easeIn' } }
            }
            className={`relative overflow-hidden rounded-card border-3 border-ink bg-cream text-ink ${
              isMust ? 'shadow-offset-marquee' : 'shadow-offset-onair'
            }`}
          >
            {/* Playing-card header strip matching SabotagePlayingCard on TV */}
            <div
              className={`flex items-center justify-between gap-2 border-b-3 border-ink px-4 py-2 transition-colors duration-fast ${
                isMust ? 'bg-saved text-ink' : 'bg-onair text-cream'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <Sticker
                  id={isMust ? 'sticker.sparkles' : 'sticker.cross'}
                  size="sm"
                  className="shrink-0"
                />
                <span className="truncate font-display text-lead font-extrabold">
                  {t('sabotage.custom.openCta')}
                </span>
                <motion.span
                  key={kind}
                  initial={reduceMotion ? false : { scale: 0.8 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                  className="inline-flex shrink-0 items-center rounded-pill border-2 border-ink bg-cream px-2.5 py-0.5 font-body text-caption font-extrabold text-ink"
                >
                  {t(`sabotage.${kind}`)}
                </motion.span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={true}
                aria-label={t('sabotage.custom.closeCta')}
                className={`shrink-0 px-2.5 ${
                  isMust ? 'text-ink/80 hover:text-ink' : 'text-cream/90 hover:text-cream'
                }`}
                onClick={() => setOpen(false)}
              >
                {t('sabotage.custom.closeCta')}
              </Button>
            </div>

            {/* Ticket-stub body */}
            <div className="relative flex flex-col gap-3 px-4 py-3.5">
              <div className="flex flex-col gap-1.5">
                <input
                  type="text"
                  value={draft}
                  maxLength={maxChars}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void onSubmit()
                    }
                  }}
                  placeholder={t('sabotage.custom.placeholder')}
                  aria-label={t('sabotage.custom.openCta')}
                  className="min-h-11 w-full rounded-md border-2 border-ink/25 bg-paper px-3.5 font-body text-body font-semibold text-ink placeholder:font-normal placeholder:text-muted-on-cream transition-colors duration-fast focus:border-ink focus:outline-none"
                />
                <div
                  aria-hidden="true"
                  className="h-1.5 w-full overflow-hidden rounded-pill bg-ink/10"
                >
                  <div
                    style={{ width: `${fillPct}%` }}
                    className={`h-full rounded-pill transition-[width] duration-fast ${
                      isMust ? 'bg-saved' : 'bg-onair'
                    }`}
                  />
                </div>
              </div>

              <div className="relative flex items-center" aria-hidden="true">
                <span className="absolute -left-6 h-5 w-3 rounded-r-pill border-y-2 border-r-2 border-ink bg-ink" />
                <span className="w-full border-t-2 border-dashed border-ink/25" />
                <span className="absolute -right-6 h-5 w-3 rounded-l-pill border-y-2 border-l-2 border-ink bg-ink" />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="font-body text-caption font-bold text-muted-on-cream tabular-nums">
                  {charCount}/{maxChars}
                </span>
                <Button
                  type="button"
                  variant={isMust ? 'primary' : 'danger'}
                  size="sm"
                  disabled={busy || charCount === 0}
                  onClick={() => void onSubmit()}
                >
                  {busy ? t('sabotage.custom.submitting') : t('sabotage.custom.submitCta')}
                </Button>
              </div>

              <AnimatePresence mode="wait">
                {feedback && (
                  <motion.div
                    key={feedback.id}
                    role={feedback.tone === 'err' ? 'alert' : 'status'}
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.92, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                    className={`relative flex items-center gap-2 rounded-md border-2 border-ink px-3 py-2 font-body text-small font-bold ${
                      feedback.tone === 'err' ? 'bg-onair text-cream' : 'bg-saved text-ink'
                    }`}
                  >
                    {feedback.tone === 'ok' && !reduceMotion && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-6"
                      >
                        {SPARK_BURST.map((dot) => (
                          <motion.span
                            key={dot.id}
                            initial={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                            animate={{ opacity: 0, scale: 0.2, x: dot.x, y: dot.y }}
                            transition={{ duration: 0.55, ease: 'easeOut' }}
                            className={`absolute size-2 rounded-pill ${dot.tone}`}
                          />
                        ))}
                      </span>
                    )}
                    <Sticker
                      id={feedback.tone === 'ok' ? 'sticker.sparkles' : 'sticker.cross'}
                      size="sm"
                      className="shrink-0"
                    />
                    <span>{feedback.text}</span>
                  </motion.div>
                )}
                {!feedback && ownLatest && (
                  <p
                    role="status"
                    className="font-body text-small font-semibold text-muted-on-cream"
                  >
                    {ownLatest.word} ·{' '}
                    {t(
                      ownLatest.status === 'approved'
                        ? 'sabotage.custom.approvedNotice'
                        : ownLatest.status === 'rejected'
                          ? 'sabotage.custom.rejectedNotice'
                          : 'sabotage.custom.pendingNotice',
                    )}
                  </p>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
