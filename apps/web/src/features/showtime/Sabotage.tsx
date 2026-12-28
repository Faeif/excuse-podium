import {
  type Player,
  type RoomSnapshot,
  SabotageThrowResponse,
  TwistPickResponse,
} from '@ep/contracts'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { gameDecks, situationText, stageTwistsFor } from '../../content.ts'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Meter } from '../../ui/Meter.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import {
  CustomCardComposer,
  CustomCardQueue,
  useRoomCustomCards,
} from '../party-extras/CustomCardModeration.tsx'
import {
  CountdownBox,
  DefendantAvatar,
  SabotagePlayingCard,
  StageShell,
  seatTheme,
} from './BroadcastChrome.tsx'

/** Without an audience, the speakers throw cards at each other. */
function speakersThrow(snapshot: RoomSnapshot): boolean {
  return !snapshot.players.some((player) => player.role === 'jury' && player.connected)
}

export function canThrowSabotage(snapshot: RoomSnapshot, player: Player): boolean {
  if (player.role !== 'defendant') return player.role === 'jury'
  return (
    speakersThrow(snapshot) &&
    snapshot.players.some(({ id, role, connected }) => {
      return role === 'defendant' && connected && id !== player.id
    })
  )
}

export function SabotageStage({
  snapshot,
  stageTitle,
  clockOffsetMs = 0,
  canModerate = false,
  fakeMode = false,
  onNextFake,
}: {
  snapshot: RoomSnapshot
  stageTitle?: string
  clockOffsetMs?: number
  canModerate?: boolean
  fakeMode?: boolean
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
      situation={situationText(snapshot)}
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
              {t(speakersThrow(snapshot) ? 'sabotage.eyebrowSpeakers' : 'sabotage.eyebrow')}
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

        <CustomCardQueue roomCode={snapshot.code} canModerate={canModerate} fakeMode={fakeMode} />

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
                    <h2 className="truncate font-display text-heading font-semibold text-cream">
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
                        className="flex min-h-44 items-center justify-center rounded-card border-2 border-dashed border-cream/30 bg-ink/50 px-3 text-center font-body text-lead font-bold text-cream"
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

/** One table never throws the same word twice, until the deck runs out. */
function wordsLeft(
  kind: 'must' | 'banned',
  room: RoomSnapshot,
  approvedCustomWords: readonly string[] = [],
): readonly string[] {
  const baseWords = gameDecks[room.locale].sabotage[kind]
  const words = [...new Set([...approvedCustomWords, ...baseWords])]
  const unused = words.filter((word) => !room.sabotageCards.some((card) => card.word === word))
  return unused.length > 0 ? unused : words
}

function freshWord(
  kind: 'must' | 'banned',
  room: RoomSnapshot,
  approvedCustomWords: readonly string[] = [],
): string {
  const pool = wordsLeft(kind, room, approvedCustomWords)
  return pool[Math.floor(Math.random() * pool.length)] ?? ''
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
  const [word, setWord] = useState(() => freshWord('must', snapshot))
  const [state, setState] = useState<ThrowState>({ status: 'idle' })
  const [sentCardIds, setSentCardIds] = useState<string[]>([])
  const { cards: customCards, setCards: setCustomCards } = useRoomCustomCards({
    roomCode,
    enabled: Boolean(playerToken) || fakeMode,
    playerToken,
    fakeMode,
  })
  const approvedMust = customCards
    .filter((c) => c.status === 'approved' && c.kind === 'must')
    .map((c) => c.word)
  const approvedBanned = customCards
    .filter((c) => c.status === 'approved' && c.kind === 'banned')
    .map((c) => c.word)
  const approvedForKind = kind === 'must' ? approvedMust : approvedBanned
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
        (candidate.role === 'defendant' || candidate.role === 'bot') &&
        candidate.connected &&
        candidate.id !== player.id,
    )
    .sort((a, b) => a.seat - b.seat)
  const targetCounts = new Map(
    targetPlayers.map((candidate) => [
      candidate.seat,
      snapshot.sabotageCards.filter((card) => card.targetSeat === candidate.seat).length,
    ]),
  )
  const connectedDefendants = targetPlayers.filter((p) => p.role === 'defendant')
  const [targetSeat, setTargetSeat] = useState<number | null>(null)
  const openTargets = connectedDefendants.filter(
    (p) => (targetCounts.get(p.seat) ?? 0) < perDefLimit,
  )
  const effectiveTargetSeat =
    openTargets.find((p) => p.seat === targetSeat)?.seat ??
    openTargets[0]?.seat ??
    connectedDefendants[0]?.seat ??
    null
  const currentWordList = wordsLeft(kind, snapshot, approvedForKind)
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
      setWord(freshWord(kind, result.snapshot))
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
  const mustPreview = kind === 'must' ? selectedWord : wordsLeft('must', snapshot, approvedMust)[0]
  const bannedPreview =
    kind === 'banned' ? selectedWord : wordsLeft('banned', snapshot, approvedBanned)[0]

  return (
    <div className="flex flex-col gap-4 py-1">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-display text-heading font-semibold text-marquee">
          {t('sabotage.title')}
        </h1>
        <Pill tone="ink">
          <span className="font-body text-body font-bold text-marquee">
            {t('sabotage.count', { count: ownCount, limit: perJurorLimit })}
          </span>
        </Pill>
      </header>

      <div className="flex flex-col gap-2">
        <div className="relative flex items-center justify-between gap-2">
          <h2 className="font-body text-lead font-bold text-cream">{t('sabotage.stepPickCard')}</h2>
          <WordPicker
            label={t('sabotage.selectWord')}
            options={currentWordList}
            value={selectedWord}
            onChange={setWord}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {(['must', 'banned'] as const).map((choice) => {
            const active = kind === choice
            const isMust = choice === 'must'
            const previewWord = isMust ? mustPreview : bannedPreview
            return (
              <Button
                key={choice}
                aria-pressed={active}
                onClick={() => {
                  if (active) return
                  setKind(choice)
                  setWord(freshWord(choice, snapshot))
                }}
                variant={active ? (isMust ? 'primary' : 'danger') : 'secondary'}
                size="tile"
                className="relative min-w-0 flex-col overflow-hidden aria-pressed:text-ink"
              >
                <span className="flex w-full items-center justify-between gap-1 px-1 pt-1">
                  <span className="font-body text-lead font-bold">{t(`sabotage.${choice}`)}</span>
                  <Pill
                    tone={isMust ? 'saved' : active ? 'cream' : 'onair'}
                    className="border-0! px-2! py-0!"
                  >
                    <span className="font-body text-lead font-bold text-ink tabular-nums">
                      {isMust ? `+${mustPts}` : bannedPts}
                    </span>
                  </Pill>
                </span>
                <span className="relative grid place-items-center py-1">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-pill bg-current opacity-10"
                  />
                  <Sticker
                    id={isMust ? 'sticker.fire' : 'sticker.cross'}
                    size="lg"
                    className="relative"
                  />
                </span>
                <span className="relative flex w-full items-center" aria-hidden="true">
                  <span className="absolute -left-2 h-5 w-2 rounded-r-pill bg-ink" />
                  <span className="mx-2 w-full border-t-2 border-dashed border-current opacity-30" />
                  <span className="absolute -right-2 h-5 w-2 rounded-l-pill bg-ink" />
                </span>
                <span className="flex w-full flex-1 items-center justify-center py-1 text-center font-body text-title leading-snug font-bold wrap-anywhere">
                  {previewWord}
                </span>
              </Button>
            )
          })}
        </div>
        <CustomCardComposer
          roomCode={roomCode}
          kind={kind}
          maxChars={snapshot.rules.limits.createCardMaxChars}
          playerToken={playerToken}
          fakeMode={fakeMode}
          authorPlayerId={player.id}
          authorName={player.displayName}
          cards={customCards}
          onCreated={(card) => {
            setCustomCards((prev) => [...prev, card])
            if (card.status === 'approved' && card.kind === kind) {
              setWord(card.word)
            }
          }}
        />
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="font-body text-lead font-bold text-cream">{t('sabotage.stepPickTarget')}</h2>
        <div className={`grid gap-2.5 ${targetPlayers.length < 3 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {targetPlayers.map((defendant) => {
            const count = targetCounts.get(defendant.seat) ?? 0
            const isBot = defendant.role === 'bot'
            const selected = !isBot && effectiveTargetSeat === defendant.seat
            return (
              <Button
                key={defendant.id}
                disabled={isBot}
                aria-pressed={selected}
                onClick={() => setTargetSeat(defendant.seat)}
                variant={selected ? 'secondary' : 'ghost'}
                size="tile"
                className={
                  selected ? 'min-w-0 flex-col border-marquee! bg-marquee/10!' : 'min-w-0 flex-col'
                }
              >
                <span className="relative">
                  <DefendantAvatar
                    name={defendant.displayName}
                    avatarId={defendant.avatarId}
                    seat={defendant.seat}
                    size="md"
                  />
                  {selected && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="absolute -right-1 bottom-0 size-6 rounded-pill border-2 border-ink bg-marquee text-ink"
                    >
                      <path
                        d="m6 12 4 4 8-8"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                      />
                    </svg>
                  )}
                </span>
                <span className="max-w-full flex-1 wrap-anywhere font-body text-lead font-bold">
                  {defendant.displayName}
                </span>
                <span
                  className={`font-body text-label font-semibold ${
                    count >= perDefLimit
                      ? 'text-onair'
                      : selected
                        ? 'text-marquee'
                        : 'text-cream-dim'
                  }`}
                >
                  {t('sabotage.hitCount', { count, limit: perDefLimit })}
                </span>
              </Button>
            )
          })}
        </div>
      </div>

      {state.status === 'failed' && (
        <p role="alert" className="text-center font-body text-body font-bold text-onair">
          {t('sabotage.error')}
        </p>
      )}
      {state.status === 'sent' && (
        <p role="status" className="text-center font-body text-body font-bold text-saved">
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
        <span className="font-body text-title font-bold">{t('sabotage.throw')}</span>
      </Button>
      {targetPlayers.length > 1 && (
        <p className="text-center font-body text-label text-cream-dim">
          {t('sabotage.safeLimitHint', { limit: perDefLimit })}
        </p>
      )}
      {snapshot.rules.flow.includes('TWIST') && snapshot.rules.limits.twistsPerRound > 0 && (
        <EvidenceTwistPicker
          roomCode={roomCode}
          snapshot={snapshot}
          playerToken={playerToken}
          fakeMode={fakeMode}
        />
      )}
    </div>
  )
}

function EvidenceTwistPicker({
  roomCode,
  snapshot,
  playerToken,
  fakeMode,
}: {
  roomCode: string
  snapshot: RoomSnapshot
  playerToken: string | null
  fakeMode: boolean
}) {
  const { t } = useTranslation('cards')
  const twists = stageTwistsFor(snapshot)
  const [pickedId, setPickedId] = useState<string | undefined>(snapshot.twistId)
  const [status, setStatus] = useState<'idle' | 'pending' | 'done' | 'error'>('idle')
  const activeTwistId = pickedId ?? snapshot.twistId

  if (twists.length === 0) return null

  const pickTwist = async (twistId: string) => {
    if (status === 'pending' || (!playerToken && !fakeMode)) return
    setStatus('pending')
    if (fakeMode) {
      setPickedId(twistId)
      setStatus('done')
      return
    }
    try {
      const response = await fetch(`/api/rooms/${roomCode}/twist-pick`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${playerToken}`,
          'content-type': 'application/json',
          'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
        },
        body: JSON.stringify({ twistId }),
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw new Error('twist-pick failed')
      const result = TwistPickResponse.parse(await response.json())
      setPickedId(result.twistId)
      setStatus('done')
    } catch {
      setStatus('error')
    }
  }

  return (
    <section
      aria-label={t('twist.weaponTitle')}
      className={`mt-2 flex flex-col gap-2.5 rounded-card border-2 p-3.5 ${
        snapshot.rules.format === 'courtroom-duel'
          ? 'border-marquee bg-ink-soft shadow-offset-marquee'
          : 'border-cream/20 bg-ink-soft/80'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-label font-black text-marquee">
          {t('twist.weaponTitle')}
        </h2>
        {status === 'done' && <Pill tone="saved">{t('twist.weaponPicked')}</Pill>}
      </div>
      <p className="text-small text-cream-dim">{t('twist.weaponHint')}</p>
      <div className="flex flex-col gap-2">
        {twists.slice(0, 3).map((item) => {
          const active = activeTwistId === item.id
          return (
            <button
              key={item.id}
              type="button"
              disabled={status === 'pending'}
              aria-pressed={active}
              onClick={() => void pickTwist(item.id)}
              className={`min-h-12 cursor-pointer rounded-md border-2 px-3 py-2 text-left font-body text-small font-bold focus-visible:outline-3 focus-visible:outline-cream ${
                active
                  ? 'border-ink bg-marquee text-ink'
                  : 'border-cream/20 bg-ink text-cream hover:border-marquee'
              }`}
            >
              {item.text}
            </button>
          )
        })}
      </div>
      {status === 'error' && (
        <p role="alert" className="text-small font-bold text-onair">
          {t('twist.weaponError')}
        </p>
      )}
    </section>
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
    <div ref={rootRef}>
      <Button
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        onClick={() => setOpen((prev) => !prev)}
        variant={open ? 'primary' : 'secondary'}
        size="sm"
        className={
          open
            ? 'px-3.5!'
            : 'border-2! border-marquee! bg-marquee/15! px-3.5! text-marquee! shadow-offset-marquee hover:bg-marquee/25!'
        }
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0"
        >
          <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
          <path d="M21 3v5h-5" />
          <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
          <path d="M3 21v-5h5" />
        </svg>
        <span id={labelId} className="font-display text-small font-extrabold">
          {label}
          <span className="sr-only"> {value}</span>
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-fast motion-reduce:transition-none ${
            open ? 'rotate-180' : ''
          }`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </Button>

      {open && (
        <div className="absolute right-0 left-0 top-full z-30 mt-2 overflow-hidden rounded-card border-3 border-ink bg-cream text-ink shadow-offset-marquee">
          <div
            role="listbox"
            aria-labelledby={labelId}
            className="flex max-h-60 flex-col gap-1 overflow-y-auto p-2"
          >
            {options.map((choice) => {
              const active = choice === value
              return (
                <Button
                  key={choice}
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(choice)
                    setOpen(false)
                  }}
                  variant={active ? 'primary' : 'ghost'}
                  size="sm"
                  className={
                    active
                      ? 'w-full shrink-0 text-left'
                      : 'w-full shrink-0 text-left text-ink! hover:bg-cream-warm! hover:text-ink!'
                  }
                >
                  <span
                    className={`flex-1 wrap-anywhere pr-2 font-body text-lead ${
                      active ? 'font-extrabold' : 'font-semibold'
                    }`}
                  >
                    {choice}
                  </span>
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
                </Button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
