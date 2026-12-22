import {
  ChallengeOptionsResponse,
  ChallengePickResponse,
  type ChallengeSelection,
  type Player,
  type RoomSnapshot,
} from '@ep/contracts'
import { motion as motionTokens } from '@ep/tokens'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { challengeDeck, situationText } from '../../content.ts'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { CountdownBox, DefendantAvatar, StageShell } from './BroadcastChrome.tsx'

const FAN_STYLE = [
  'bg-drama! border-ink! -rotate-6 translate-y-2',
  'bg-marquee! border-ink! z-10 shadow-stage',
  'bg-logic! border-ink! rotate-6 translate-y-2',
] as const

export function ChallengeStage({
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
  const selections = snapshot.challengeSelections
  const defendants = snapshot.players.filter(
    (player) => player.role === 'defendant' && player.connected,
  )
  const choicesCount = snapshot.rules.limits.challengeChoices
  const bonusPts = snapshot.rules.points.challenge

  return (
    <StageShell stageTitle={stageTitle} situation={situationText(snapshot)} showBackdrop>
      <section aria-label={t('challenge.title')} className="flex w-full flex-col gap-6">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left: Purist 5-05 fanned 3-card deck stack (face-down until confirmed — never leaks titles) */}
          <div className="flex justify-center lg:col-span-5">
            <ol
              aria-label={t('challenge.deck')}
              className="relative flex w-full max-w-md items-center justify-center py-8"
            >
              {challengeDeck.slice(0, choicesCount).map(({ id }, idx) => {
                const fan = FAN_STYLE[idx % FAN_STYLE.length] ?? FAN_STYLE[1]
                const isFront = idx === 1
                return (
                  <li
                    key={id}
                    className={`flex shrink-0 ${
                      isFront ? 'z-10 w-56' : idx === 0 ? '-mr-32 w-44' : '-ml-32 w-44'
                    }`}
                  >
                    <Card
                      variant="paper"
                      className={`flex aspect-[2/3] w-full flex-col items-center justify-center gap-4 rounded-lg border-4 p-6 text-center ${fan} ${
                        isFront ? 'text-ink' : 'text-cream'
                      }`}
                    >
                      {isFront && (
                        <>
                          <span className="font-display text-label font-black uppercase">
                            {t('challenge.cardBadge')}
                          </span>
                          <Sticker id="sticker.mic" size="lg" className="size-24!" />
                          <span className="font-display text-mega leading-none font-black italic">
                            ?
                          </span>
                        </>
                      )}
                      <span className="sr-only">{t('challenge.faceDown')}</span>
                    </Card>
                  </li>
                )
              })}
            </ol>
          </div>

          {/* Right: Purist 5-05 rules & live selection reveal */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <p className="font-display text-label font-bold text-marquee">
                  {t('challenge.eyebrow')}
                </p>
                <h1 className="font-display text-display leading-none font-black italic text-cream md:text-heading">
                  {t('challenge.title')}
                </h1>
              </div>
              <div className="flex items-center gap-3">
                <Pill tone="logic" className="px-4 py-1.5 text-label">
                  {selections.length}/{defendants.length}
                </Pill>
                {countdown !== null && (
                  <CountdownBox
                    seconds={countdown}
                    srLabel={t('challenge.seconds', { seconds: countdown })}
                  />
                )}
              </div>
            </header>

            <div className="grid grid-cols-3 gap-1.5 rounded-card border-2 border-cream/15 bg-ink-soft/90 p-1.5">
              <span className="flex items-center justify-center rounded-sm px-2 py-1.5 font-display text-caption font-bold text-cream-dim">
                {t('challenge.modeRandom')}
              </span>
              <span className="flex items-center justify-center rounded-sm bg-marquee px-2 py-1.5 font-display text-caption font-black text-ink">
                {t('challenge.modePick', { count: choicesCount })}
              </span>
              <span className="flex items-center justify-center rounded-sm px-2 py-1.5 font-display text-caption font-bold text-cream-dim">
                {t('challenge.modeVote')}
              </span>
            </div>

            {selections.length === 0 ? (
              <Card variant="stage" className="flex flex-col gap-4 p-6">
                <div className="grid gap-3 text-body">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-cream-dim">{t('challenge.bonusLabel')}</span>
                    <span className="font-display font-black text-saved">
                      {t('challenge.bonusValue', { points: bonusPts })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-cream-dim">{t('challenge.failLabel')}</span>
                    <span className="font-display font-bold text-cream">
                      {t('challenge.failValue')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-cream-dim">{t('challenge.judgeLabel')}</span>
                    <span className="font-display font-bold text-cream">
                      {t('challenge.judgeValue')}
                    </span>
                  </div>
                </div>
                <div className="border-t border-cream/15 pt-4 text-center">
                  <p className="font-display text-lead font-bold text-marquee">
                    {t('challenge.waiting')}
                  </p>
                  <p className="mt-1 text-small text-cream-dim">{t('challenge.waitingHint')}</p>
                </div>
              </Card>
            ) : (
              <div className="grid gap-3">
                {selections.map((selection) => (
                  <SelectedChallenge
                    key={selection.seat}
                    snapshot={snapshot}
                    selection={selection}
                  />
                ))}
              </div>
            )}

            {onNextFake && (
              <Button variant="primary" size="lg" className="w-full" onClick={onNextFake}>
                {t('challenge.nextStep')}
              </Button>
            )}
          </div>
        </div>
      </section>
    </StageShell>
  )
}

function SelectedChallenge({
  snapshot,
  selection,
}: {
  snapshot: RoomSnapshot
  selection: ChallengeSelection
}) {
  const { t } = useTranslation('cards')
  const reducedMotion = Boolean(useReducedMotion())
  const challenge = challengeDeck.find((item) => item.id === selection.challengeId)
  const player = snapshot.players.find((item) => item.seat === selection.seat)
  if (!challenge) return null
  return (
    <motion.div
      initial={{ opacity: 0, ...(reducedMotion ? {} : { rotateY: 90 }) }}
      animate={{ opacity: 1, ...(reducedMotion ? {} : { rotateY: 0 }) }}
      transition={{ duration: Number.parseFloat(motionTokens.normal) / 1000 }}
    >
      <Card variant="paper" className="flex flex-col gap-3 border-3 border-marquee p-5 text-ink">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {player && (
              <DefendantAvatar
                name={player.displayName}
                avatarId={player.avatarId}
                seat={player.seat}
                size="sm"
              />
            )}
            <span className="font-display text-lead font-black text-ink">
              {player?.displayName}
            </span>
          </div>
          <Pill tone={selection.autoPicked ? 'chaos' : 'saved'} className="-rotate-2">
            {selection.autoPicked ? t('challenge.autoPicked') : t('challenge.selected')}
          </Pill>
        </header>
        <h2 className="font-display text-heading font-black italic text-ink">{challenge.title}</h2>
        <p className="text-body text-muted-on-cream">{challenge.rule}</p>
      </Card>
    </motion.div>
  )
}

type ChallengePhoneState =
  | { status: 'loading' }
  | {
      status: 'ready'
      options: ChallengeOptionsResponse['options']
      selected: ChallengeSelection | null
    }
  | { status: 'failed' }

export function ChallengePhone({
  roomCode,
  snapshot,
  player,
  playerToken,
  clockOffsetMs,
  fakeMode,
}: {
  roomCode: string
  snapshot: RoomSnapshot
  player: Player
  playerToken: string | null
  clockOffsetMs: number
  fakeMode: boolean
}) {
  const { t } = useTranslation('cards')
  const [state, setState] = useState<ChallengePhoneState>({ status: 'loading' })
  const [pending, setPending] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const countdown = useServerCountdown(snapshot.phaseEndsAt, clockOffsetMs)
  const bonusPts = snapshot.rules.points.challenge
  const challengeSeconds = snapshot.rules.seconds.challengePick
  const selectedFromSnapshot =
    snapshot.challengeSelections.find((selection) => selection.seat === player.seat) ?? null
  const [pickError, setPickError] = useState(false)

  useEffect(() => {
    setPickError(false)
    if (fakeMode) {
      setState({
        status: 'ready',
        options: challengeDeck.slice(0, snapshot.rules.limits.challengeChoices),
        selected: null,
      })
      return
    }
    if (!playerToken) {
      setState({ status: 'failed' })
      return
    }
    const controller = new AbortController()
    void fetch(`/api/rooms/${roomCode}/challenge/options`, {
      headers: { authorization: `Bearer ${playerToken}` },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
    })
      .then(async (response) => {
        if (controller.signal.aborted) return
        if (!response.ok) throw new Error('challenge options failed')
        const result = ChallengeOptionsResponse.parse(await response.json())
        if (!controller.signal.aborted) {
          setState({ status: 'ready', options: result.options, selected: result.selected })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'failed' })
      })
    return () => controller.abort()
  }, [fakeMode, playerToken, roomCode, snapshot.rules.limits.challengeChoices])

  const effectiveSelected =
    (state.status === 'ready' ? state.selected : null) ?? selectedFromSnapshot

  const pick = async (challengeId: string) => {
    if (state.status !== 'ready' || effectiveSelected || pending || (!playerToken && !fakeMode))
      return
    setPending(true)
    setPickError(false)
    try {
      if (fakeMode) {
        setState({
          status: 'ready',
          options: state.options,
          selected: { seat: player.seat, challengeId, autoPicked: false },
        })
      } else {
        const response = await fetch(`/api/rooms/${roomCode}/challenge`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${playerToken}`,
            'content-type': 'application/json',
            'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
          },
          body: JSON.stringify({ challengeId }),
          signal: AbortSignal.timeout(5000),
        })
        if (response.status === 409) {
          // Deadline or auto-pick race: keep card deck visible while SSE delivers final pick
          setPickError(true)
          return
        }
        if (!response.ok) throw new Error('challenge pick failed')
        const result = ChallengePickResponse.parse(await response.json())
        setState({ status: 'ready', options: state.options, selected: result.selection })
      }
    } catch {
      setPickError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <section aria-label={t('challenge.title')} className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-title font-black text-marquee">
            {t('challenge.title')}
          </h1>
          <p className="text-small text-cream-dim">{t('challenge.subtitle')}</p>
        </div>
        {countdown !== null && (
          <Pill tone="logic">{t('challenge.seconds', { seconds: countdown })}</Pill>
        )}
      </header>
      {state.status === 'loading' && (
        <Card variant="stage">
          <Pill>{t('challenge.waiting')}</Pill>
        </Card>
      )}
      {state.status === 'failed' && (
        <Card variant="stage">
          <p role="alert">{t('challenge.error')}</p>
        </Card>
      )}
      {state.status === 'ready' &&
        (() => {
          const safeIdx = state.options.length > 0 ? activeIndex % state.options.length : 0
          const current = effectiveSelected
            ? (state.options.find((opt) => opt.id === effectiveSelected.challengeId) ??
              challengeDeck.find((opt) => opt.id === effectiveSelected.challengeId) ??
              state.options[0])
            : state.options[safeIdx]
          if (!current) return null
          const picked = effectiveSelected?.challengeId === current.id
          return (
            <div className="flex flex-col items-center gap-4">
              {/* Purist 7-12-card-pick featured yellow tilted card */}
              <div className="relative flex w-full justify-center py-2">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-6 top-4 bottom-4 -rotate-3 rounded-card border-3 border-ink bg-drama"
                />
                <Card
                  variant="paper"
                  className="relative z-10 flex min-h-72 w-full -rotate-1 flex-col items-center justify-between gap-4 rounded-card border-4 border-ink! bg-marquee! p-6 text-center text-ink shadow-stage"
                >
                  <span className="font-display text-caption font-black">
                    {t('challenge.cardProgress', {
                      index: safeIdx + 1,
                      total: state.options.length,
                    })}
                  </span>
                  <Sticker id="sticker.mic" size="lg" className="size-20!" />
                  <div className="flex flex-col gap-1.5">
                    <h2 className="font-display text-display leading-tight font-black text-ink">
                      {current.title}
                    </h2>
                    <p className="text-small font-semibold text-ink/85">{current.rule}</p>
                  </div>
                  <Pill tone="ink" className="px-4 py-1 text-caption">
                    {t('challenge.compactBonus', { points: bonusPts })}
                  </Pill>
                </Card>
              </div>

              {!effectiveSelected && state.options.length > 1 && (
                <div className="flex items-center justify-center gap-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setActiveIndex(
                        (idx) => (idx - 1 + state.options.length) % state.options.length,
                      )
                    }
                  >
                    {t('challenge.prevCard')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const pickRandom = Math.floor(Math.random() * state.options.length)
                      setActiveIndex(pickRandom)
                    }}
                  >
                    {t('challenge.randomPick')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setActiveIndex((idx) => (idx + 1) % state.options.length)}
                  >
                    {t('challenge.nextCard')}
                  </Button>
                </div>
              )}

              {pickError && !effectiveSelected && (
                <p role="alert" className="text-center text-small font-bold text-onair">
                  {t('challenge.error')}
                </p>
              )}

              <p className="text-center text-micro text-cream-dim">
                {t('challenge.autoPickHint', { seconds: challengeSeconds })}
              </p>

              <Button
                variant={picked ? 'saved' : 'primary'}
                size="lg"
                className="w-full"
                disabled={Boolean(effectiveSelected) || pending}
                aria-pressed={picked}
                onClick={() => void pick(current.id)}
              >
                {picked ? t('challenge.selected') : t('challenge.pick')}
              </Button>
            </div>
          )
        })()}
    </section>
  )
}
