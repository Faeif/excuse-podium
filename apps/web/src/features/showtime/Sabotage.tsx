import { type Player, type RoomSnapshot, SabotageThrowResponse } from '@ep/contracts'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { gameDeck } from '../../content.ts'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Meter } from '../../ui/Meter.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import {
  CountdownBox,
  DefendantAvatar,
  SabotagePlayingCard,
  StageShell,
  seatTheme,
} from './BroadcastChrome.tsx'

export function SabotageStage({
  snapshot,
  stageTitle,
  clockOffsetMs = 0,
  onNextFake,
}: {
  snapshot: RoomSnapshot
  stageTitle?: string
  clockOffsetMs?: number
  onNextFake?: () => void
}) {
  const { t } = useTranslation('cards')
  const countdown = useServerCountdown(snapshot.phaseEndsAt, clockOffsetMs)
  const defendants = snapshot.players
    .filter((player) => (player.role === 'defendant' || player.role === 'bot') && player.connected)
    .sort((a, b) => a.seat - b.seat)
  const limit = snapshot.rules.limits.sabotagePerDefendant
  const mustPts = snapshot.rules.points.mustSay
  const bannedPts = snapshot.rules.points.banned
  const getPlayerName = (id: string) =>
    snapshot.players.find((player) => player.id === id)?.displayName ?? ''
  const gridCols = defendants.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'

  return (
    <StageShell
      stageTitle={stageTitle}
      footer={
        <>
          <Card
            variant="paper"
            className="flex items-center gap-3 rounded-pill border-3 border-ink bg-cream px-5 py-2 text-ink shadow-offset-marquee"
          >
            <span className="font-display text-small font-bold">
              {t('sabotage.footerReady', { limit })}
            </span>
          </Card>
          <div className="flex items-center gap-3">
            <Pill tone="marquee">
              {t('sabotage.footerCount', { count: snapshot.sabotageCards.length })}
            </Pill>
            {onNextFake && (
              <Button variant="primary" size="md" onClick={onNextFake}>
                {t('sabotage.nextStep')}
              </Button>
            )}
          </div>
        </>
      }
    >
      <section aria-label={t('sabotage.title')} className="flex w-full flex-col gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <p className="font-display text-label font-bold text-marquee">
              {t('sabotage.eyebrow')}
            </p>
            <h1 className="font-display text-display leading-none font-black italic text-cream md:text-heading">
              {t('sabotage.headline')}
              <span className="sr-only"> — {t('sabotage.title')}</span>
            </h1>
          </div>
          {countdown !== null && (
            <CountdownBox seconds={countdown} srLabel={t('prep.seconds', { seconds: countdown })} />
          )}
        </header>

        <div className={`grid grid-cols-1 gap-5 ${gridCols}`}>
          {defendants.map((defendant) => {
            const theme = seatTheme(defendant.seat)
            const cards = snapshot.sabotageCards.filter(
              (card) => card.targetSeat === defendant.seat,
            )
            const slots = Array.from({ length: limit }, (_, idx) => ({
              slotKey: `${defendant.seat}-slot-${idx}`,
              card: cards[idx] ?? null,
              tilt: idx % 2 === 0 ? ('left' as const) : ('right' as const),
            }))
            return (
              <Card
                key={defendant.id}
                variant="stage"
                className={`flex flex-col gap-5 rounded-card border-2 bg-ink-soft/75 p-5 shadow-none ${theme.frame}`}
              >
                <div className="flex items-center gap-3.5">
                  <DefendantAvatar
                    name={defendant.displayName}
                    avatarId={defendant.avatarId}
                    seat={defendant.seat}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-title leading-tight font-black text-cream">
                      {defendant.displayName}
                    </h2>
                    <p className={`font-display text-small font-bold ${theme.sub}`}>
                      {t('sabotage.seatLabel', {
                        seat: String(defendant.seat).padStart(2, '0'),
                        count: cards.length,
                        limit,
                      })}
                      {cards.length >= limit ? ` · ${t('sabotage.seatFull')}` : ''}
                    </p>
                  </div>
                </div>

                <Meter
                  label={t('sabotage.count', { count: cards.length, limit })}
                  value={cards.length}
                  max={limit}
                  tone={theme.meterTone}
                  showValue={false}
                />

                <div className="grid grid-cols-2 gap-3.5">
                  {slots.map(({ slotKey, card, tilt }) =>
                    card ? (
                      <SabotagePlayingCard
                        key={card.id}
                        card={card}
                        points={card.kind === 'must' ? mustPts : bannedPts}
                        thrownBy={getPlayerName(card.thrownByPlayerId)}
                        tilt={tilt}
                      />
                    ) : (
                      <div
                        key={slotKey}
                        className="flex min-h-60 items-center justify-center rounded-card border-2 border-dashed border-cream/30 bg-ink/50 px-3 text-center font-display text-small font-bold text-cream-dim"
                      >
                        {t('sabotage.emptySlot')}
                      </div>
                    ),
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      </section>
    </StageShell>
  )
}

type ThrowState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'sent'; notice: string }
  | { status: 'failed' }

export function SabotagePhone({
  roomCode,
  snapshot,
  player,
  playerToken,
  fakeMode,
}: {
  roomCode: string
  snapshot: RoomSnapshot
  player: Player
  playerToken: string | null
  fakeMode: boolean
}) {
  const { t } = useTranslation('cards')
  const [kind, setKind] = useState<'must' | 'banned'>('must')
  const [word, setWord] = useState(gameDeck.sabotage.must[0] ?? '')
  const [state, setState] = useState<ThrowState>({ status: 'idle' })
  const [sentCardIds, setSentCardIds] = useState<string[]>([])
  const retry = useRef<{ body: string; key: string } | null>(null)
  const ownCardIds = new Set(
    snapshot.sabotageCards
      .filter((card) => card.thrownByPlayerId === player.id)
      .map((card) => card.id),
  )
  for (const id of sentCardIds) ownCardIds.add(id)
  const ownCount = ownCardIds.size
  const perDefLimit = snapshot.rules.limits.sabotagePerDefendant
  const perJurorLimit = snapshot.rules.limits.sabotagePerJuror
  const targetPlayers = snapshot.players
    .filter(
      (candidate) =>
        (candidate.role === 'defendant' || candidate.role === 'bot') && candidate.connected,
    )
    .sort((a, b) => a.seat - b.seat)
  const targetCounts = new Map(
    targetPlayers.map((candidate) => [
      candidate.seat,
      snapshot.sabotageCards.filter((card) => card.targetSeat === candidate.seat).length,
    ]),
  )
  const connectedDefendants = targetPlayers.filter((p) => p.role === 'defendant')
  const [targetSeat, setTargetSeat] = useState(
    () =>
      connectedDefendants.find((p) => (targetCounts.get(p.seat) ?? 0) < perDefLimit)?.seat ??
      connectedDefendants[0]?.seat ??
      1,
  )
  const effectiveTargetSeat = connectedDefendants.some((p) => p.seat === targetSeat)
    ? targetSeat
    : (connectedDefendants.find((p) => (targetCounts.get(p.seat) ?? 0) < perDefLimit)?.seat ??
      connectedDefendants[0]?.seat ??
      null)
  const currentWordList = kind === 'must' ? gameDeck.sabotage.must : gameDeck.sabotage.banned
  const selectedWord = currentWordList.includes(word) ? word : (currentWordList[0] ?? '')

  const onThrow = async (selected: string) => {
    if (
      state.status === 'pending' ||
      effectiveTargetSeat === null ||
      ownCount >= perJurorLimit ||
      (!playerToken && !fakeMode)
    )
      return
    setState({ status: 'pending' })
    if (fakeMode) {
      setSentCardIds((prev) => [...prev, `fake-${prev.length + 1}`])
      setState({ status: 'sent', notice: t('sabotage.sent') })
      return
    }
    try {
      const body = JSON.stringify({ kind, word: selected, targetSeat: effectiveTargetSeat })
      if (retry.current?.body !== body) {
        retry.current = { body, key: crypto.randomUUID().replaceAll('-', '') }
      }
      const response = await fetch(`/api/rooms/${roomCode}/sabotage`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${playerToken}`,
          'content-type': 'application/json',
          'x-idempotency-key': retry.current.key,
        },
        body,
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw new Error('sabotage request failed')
      const result = SabotageThrowResponse.parse(await response.json())
      retry.current = null
      setSentCardIds((prev) => (prev.includes(result.card.id) ? prev : [...prev, result.card.id]))
      const target = result.snapshot.players.find(
        (candidate) => candidate.seat === result.card.targetSeat,
      )
      setState({
        status: 'sent',
        notice:
          result.reassigned && target
            ? t('sabotage.reassigned', { name: target.displayName })
            : t('sabotage.sent'),
      })
    } catch {
      setState({ status: 'failed' })
    }
  }

  const mustPts = snapshot.rules.points.mustSay
  const bannedPts = snapshot.rules.points.banned
  const mustPreview = kind === 'must' ? selectedWord : (gameDeck.sabotage.must[0] ?? selectedWord)
  const bannedPreview =
    kind === 'banned' ? selectedWord : (gameDeck.sabotage.banned[0] ?? selectedWord)

  return (
    <div className="flex flex-col gap-4 py-1">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-title leading-tight font-black text-marquee">
            {t('sabotage.title')}
          </h1>
          <p className="font-body text-caption text-cream-dim">
            {t('sabotage.count', { count: ownCount, limit: perJurorLimit })}
          </p>
        </div>
        <Pill tone="onair">● {t('chrome.onAir')}</Pill>
      </header>

      {/* Step 1: Two side-by-side tilted cards matching Purist 7-03-card-throw */}
      <div className="flex flex-col gap-2">
        <span className="font-display text-label font-extrabold text-cream">
          {t('sabotage.stepPickCard')}
        </span>
        <div className="grid grid-cols-2 gap-3">
          {(['must', 'banned'] as const).map((choice) => {
            const active = kind === choice
            const isMust = choice === 'must'
            const previewWord = isMust ? mustPreview : bannedPreview
            return (
              <button
                key={choice}
                type="button"
                aria-pressed={active}
                onClick={() => setKind(choice)}
                className={`flex min-h-36 cursor-pointer flex-col items-start justify-between gap-2.5 rounded-card border-3 p-3.5 text-left transition-transform duration-fast motion-reduce:transition-none ${
                  active
                    ? isMust
                      ? '-rotate-2 border-ink bg-marquee text-ink shadow-offset-onair'
                      : 'rotate-2 border-ink bg-onair text-cream shadow-offset-marquee'
                    : 'border-cream/20 bg-ink-soft text-cream hover:border-marquee'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <Sticker id={isMust ? 'sticker.fire' : 'sticker.cross'} size="md" />
                  <Pill tone={isMust ? 'saved' : 'onair'} className="px-2 py-0.5 text-micro">
                    {isMust ? `+${mustPts}` : `${bannedPts}`}
                  </Pill>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-caption font-bold opacity-85">
                    {t(`sabotage.${choice}`)}
                  </span>
                  <span className="line-clamp-2 font-display text-body leading-snug font-black">
                    {previewWord}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <WordPicker
        label={t('sabotage.selectWord')}
        options={currentWordList}
        value={selectedWord}
        onChange={setWord}
      />

      {/* Step 2: Avatar target cards matching Purist 7-03-card-throw */}
      <div className="flex flex-col gap-2">
        <span className="font-display text-label font-extrabold text-cream">
          {t('sabotage.stepPickTarget')}
        </span>
        <div
          className={`grid gap-2.5 ${targetPlayers.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}
        >
          {targetPlayers.map((defendant) => {
            const count = targetCounts.get(defendant.seat) ?? 0
            const isBot = defendant.role === 'bot'
            const selected = !isBot && effectiveTargetSeat === defendant.seat
            const full = count >= perDefLimit || isBot
            return (
              <button
                key={defendant.id}
                type="button"
                disabled={isBot}
                aria-pressed={selected}
                onClick={() => setTargetSeat(defendant.seat)}
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-card border-3 p-3 text-center transition-colors disabled:cursor-not-allowed ${
                  selected
                    ? 'border-ink bg-cream text-ink shadow-stage'
                    : full
                      ? 'border-cream/15 bg-ink-soft/60 text-cream-dim opacity-70'
                      : 'border-cream/20 bg-ink-soft text-cream hover:border-marquee'
                }`}
              >
                <DefendantAvatar
                  name={defendant.displayName}
                  avatarId={defendant.avatarId}
                  seat={defendant.seat}
                  size="sm"
                />
                <span className="max-w-full truncate font-display text-label font-black">
                  {defendant.displayName}
                </span>
                <span
                  className={`font-display text-micro font-bold ${
                    count >= perDefLimit
                      ? 'text-onair'
                      : selected
                        ? 'text-muted-on-cream'
                        : 'text-cream-dim'
                  }`}
                >
                  {t('sabotage.hitCount', { count, limit: perDefLimit })}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {state.status === 'failed' && (
        <p role="alert" className="text-center text-small font-bold text-onair">
          {t('sabotage.error')}
        </p>
      )}
      {state.status === 'sent' && (
        <p role="status" className="text-center text-small font-bold text-saved">
          {state.notice}
        </p>
      )}

      <Button
        size="lg"
        className="w-full"
        disabled={
          state.status === 'pending' || ownCount >= perJurorLimit || effectiveTargetSeat === null
        }
        onClick={() => void onThrow(selectedWord)}
      >
        {t('sabotage.throw')}
      </Button>
      <p className="text-center text-micro text-cream-dim">
        {t('sabotage.safeLimitHint', { limit: perDefLimit })}
      </p>
    </div>
  )
}

function WordPicker({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly string[]
  value: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const labelId = useId()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative flex flex-col gap-1.5">
      <span id={labelId} className="font-display text-small font-bold text-cream-dim">
        {label}
      </span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-12 w-full cursor-pointer items-center justify-between rounded-card border-2 bg-ink-soft px-4 text-left transition-colors focus:border-marquee focus:outline-none ${
          open ? 'border-marquee' : 'border-cream/25 hover:border-cream/45'
        }`}
      >
        <span className="truncate pr-3 font-body text-body leading-normal font-semibold text-cream">
          {value}
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 text-cream-dim transition-transform duration-fast motion-reduce:transition-none ${
            open ? 'rotate-180 text-marquee' : ''
          }`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 left-0 top-full z-30 mt-2 overflow-hidden rounded-card border-2 border-marquee bg-ink-soft shadow-float">
          <div
            role="listbox"
            aria-labelledby={labelId}
            className="flex max-h-56 flex-col gap-0.5 overflow-y-auto p-1.5 [color-scheme:dark]"
          >
            {options.map((choice) => {
              const active = choice === value
              return (
                <button
                  key={choice}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(choice)
                    setOpen(false)
                  }}
                  className={`flex min-h-10 w-full shrink-0 cursor-pointer items-center justify-between rounded-md px-3 py-2 text-left font-body text-body leading-normal transition-colors ${
                    active
                      ? 'bg-marquee font-black text-ink'
                      : 'font-semibold text-cream hover:bg-cream/10'
                  }`}
                >
                  <span className="truncate pr-2">{choice}</span>
                  {active && (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="shrink-0"
                    >
                      <path d="m5 12 5 5L20 7" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
