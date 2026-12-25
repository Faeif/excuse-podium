import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { RoomSnapshot } from '@ep/contracts'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pill, Toast } from '../../ui/index.ts'

export interface HostLobbyViewProps {
  roomCode: string
  stageTitle: string
  snapshot: RoomSnapshot | null
  fakeMode: boolean
  onStartFake?: () => void
  /** Something to show the room before the first round begins. */
  onOpening?: (() => void) | undefined
  apiBaseUrl?: string
}

const AVATAR_POOL: readonly AssetId[] = [
  'avatar.m1-eng',
  'avatar.f1-creator',
  'avatar.x2-bot',
  'avatar.f2-cafe',
  'avatar.m2-street',
  'avatar.f3-scholar',
  'avatar.x1-cat',
  'avatar.f4-chaotic',
  'avatar.m3-sporty',
  'avatar.u1-highschool',
  'avatar.m4-biz',
  'avatar.u2-sleepy',
]

const PODIUM_STYLE = [
  {
    ring: 'border-logic bg-cream',
    block: 'bg-logic text-cream border-ink',
  },
  {
    ring: 'border-chaos bg-cream',
    block: 'bg-chaos text-cream border-ink',
  },
  {
    ring: 'border-drama bg-cream',
    block: 'bg-drama text-cream border-ink',
  },
] as const

function pickAvatarUrl(avatarId: string | undefined, fallbackIdx: number): string | null {
  const candidate = (avatarId ?? AVATAR_POOL[fallbackIdx % AVATAR_POOL.length]) as AssetId
  return hasAsset(candidate) ? assetUrl(candidate, 256) : null
}

export function HostLobbyView({
  roomCode,
  stageTitle,
  snapshot,
  fakeMode,
  onStartFake,
  onOpening,
  apiBaseUrl = '',
}: HostLobbyViewProps) {
  const { t } = useTranslation('lobby')
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const hostLabel = typeof window !== 'undefined' ? window.location.host : 'excuse-podium'
  const joinUrl = `${origin}/j/${roomCode}`
  const stageBgUrl = hasAsset('backdrop.game-show-stage')
    ? assetUrl('backdrop.game-show-stage', 1536)
    : null

  useEffect(() => {
    let cancelled = false
    void QRCode.toDataURL(joinUrl, { margin: 1, width: 320, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [joinUrl])

  const players = snapshot?.players ?? []
  const defendants = players
    .filter((p) => p.role === 'defendant' || p.role === 'bot')
    .sort((a, b) => a.seat - b.seat)
  const canStart = fakeMode || defendants.some((p) => p.role === 'defendant' && p.connected)
  const jury = players.filter((p) => p.role === 'jury').sort((a, b) => a.seat - b.seat)
  const maxDefendants = snapshot?.rules.defendantsPerRound ?? 3
  const sabotageLimit = snapshot?.rules.limits.sabotagePerJuror ?? 2
  const defendantSlots = Array.from({ length: maxDefendants }, (_, idx) => {
    const seat = idx + 1
    return { seat, player: defendants.find((p) => p.seat === seat) ?? null }
  })

  const handleCopy = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return
    try {
      await navigator.clipboard.writeText(joinUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore clipboard permission errors
    }
  }

  const handleStart = async () => {
    if (fakeMode) {
      onStartFake?.()
      return
    }
    if (onOpening) return onOpening()
    setStarting(true)
    setStartError(null)
    try {
      const base = apiBaseUrl.replace(/\/$/, '')
      const res = await fetch(`${base}/api/rooms/${encodeURIComponent(roomCode)}/phase`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'content-type': 'application/json',
          'x-idempotency-key': `start-${roomCode}-seq-${snapshot?.seq ?? 1}`,
        },
        body: JSON.stringify({ kind: 'advance' }),
      })
      if (!res.ok) {
        setStartError(t('host.startFailed'))
      }
    } catch {
      setStartError(t('host.startFailed'))
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="relative flex flex-1 flex-col justify-between overflow-hidden bg-ink text-cream">
      {stageBgUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-55"
          style={{ backgroundImage: `url(${stageBgUrl})` }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/45 to-ink/85"
      />

      {/* Top broadcast bar matching Purist 5-02-lobby */}
      <header className="relative z-10 flex flex-wrap items-start justify-between gap-4 px-8 pt-6">
        <div className="flex items-center gap-3.5">
          <div className="-rotate-3 font-display leading-none font-black italic">
            <span
              className="block text-heading text-marquee"
              style={{ textShadow: '3px 3px 0 var(--color-onair)' }}
            >
              EXCUSE
            </span>
            <span className="-mt-1.5 block text-heading text-cream">PODIUM</span>
          </div>
          <p className="max-w-36 text-caption leading-tight text-cream-dim">{t('host.subtitle')}</p>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center rounded-pill border-2 border-cream/60 bg-ink/80 px-4 py-1.5 font-display text-label font-bold text-cream">
              {stageTitle}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-card bg-onair px-4 py-1.5 font-display text-label font-black tracking-wide text-cream">
              <span>●</span>
              <span>{t('host.onAir')}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-pill border border-cream/35 bg-ink/80 px-3.5 py-1 font-display text-caption font-bold text-cream-dim transition-colors hover:border-marquee hover:text-cream"
          >
            {copied ? t('host.copiedLink') : t('host.copyLink')}
          </button>
        </div>
      </header>

      {/* Center 2-column Purist stage layout */}
      <section className="relative z-10 mx-auto my-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-8 py-4 lg:grid-cols-12">
        {/* Left: Large Tilted Cream QR Poster Card matching Purist 5-02-lobby */}
        <div className="flex justify-center lg:col-span-5">
          <div className="-rotate-1 flex w-full max-w-md flex-col items-center gap-4 rounded-card border-4 border-ink bg-cream px-7 py-7 text-center text-ink shadow-offset-marquee">
            <p className="font-display text-title font-black italic text-ink">
              {t('host.scanToJoin')}
            </p>

            <div className="flex aspect-square w-72 max-w-full items-center justify-center rounded-card border-3 border-ink bg-paper p-2.5">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={t('host.qrAlt', { code: roomCode })}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="font-display text-display font-black text-ink">{roomCode}</span>
              )}
            </div>

            <div className="flex flex-col items-center gap-1 pt-1">
              <span className="font-body text-small font-medium text-muted-on-cream">
                {hostLabel} · {t('host.roomCodeLabel')}
              </span>
              <span
                data-testid="lobby-room-code"
                className="font-display text-hero leading-none font-black tracking-wider tabular-nums text-ink"
              >
                {roomCode}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Massive Hero Headline + 3 Tall Podiums + Centered Jury Strip */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="flex flex-col gap-2">
            <p className="font-display text-lead font-bold text-marquee">{t('host.eyebrow')}</p>
            <h1 className="font-display text-hero leading-none font-black italic text-cream lg:text-mega">
              <span className="block">{t('host.headlineTop')}</span>
              <span className="block">{t('host.headlineBottom')}</span>
            </h1>
            <p className="mt-2 text-body text-cream-dim">
              {t('host.headlineSub', { max: maxDefendants })}
            </p>
            {snapshot && (
              <p className="font-display text-label font-bold text-marquee">
                {t('host.scoring', {
                  judges: Math.round(snapshot.rules.scoring.aiWeight * 100),
                  votes: Math.round(snapshot.rules.scoring.crowdWeight * 100),
                })}
              </p>
            )}
          </div>

          {/* 3 Stepped Defendant Podiums matching Purist 5-02-lobby (flat-bottom stage podiums, avatar perched on top) */}
          <div className="grid grid-cols-1 items-end gap-4 pt-6 sm:grid-cols-3">
            {defendantSlots.map(({ seat, player }) => {
              const style = PODIUM_STYLE[(seat - 1) % PODIUM_STYLE.length] ?? PODIUM_STYLE[0]
              const avatarUrl = player ? pickAvatarUrl(player.avatarId, seat - 1) : null
              const heightClass = seat === 2 ? 'min-h-32' : 'min-h-24'
              return (
                <div
                  key={`def-seat-${seat}`}
                  data-testid={player ? `lobby-player-${player.id}` : `lobby-slot-${seat}`}
                  className="relative flex flex-col items-center pt-20"
                >
                  {/* Circular Avatar perched above podium (80% above, 20% overlapping top edge) */}
                  <div
                    className={[
                      'absolute top-0 z-10 flex h-24 w-24 items-center justify-center overflow-hidden rounded-pill border-4',
                      player ? style.ring : 'border-cream/40 border-dashed bg-ink/80',
                    ].join(' ')}
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={player?.displayName ?? ''}
                        loading="eager"
                        decoding="sync"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-display font-black text-cream-dim">?</span>
                    )}
                  </div>

                  {/* Flat-bottom Stage Podium Block */}
                  <div
                    className={[
                      'flex w-full flex-col items-center justify-center gap-0.5 rounded-t-sm rounded-b-none border-2 px-4 pt-6 pb-4 text-center',
                      heightClass,
                      player
                        ? style.block
                        : 'border-cream/35 border-dashed bg-ink-soft/80 text-cream-dim',
                    ].join(' ')}
                  >
                    <span className="max-w-full truncate font-display text-title leading-tight font-black">
                      {player ? player.displayName : t('host.emptySlot')}
                    </span>
                    <span className="font-display text-small font-bold opacity-90">
                      {t('host.defendantSeatLabel', { seat })}
                    </span>
                    {player && !player.connected && (
                      <Pill tone="onair">{t('host.offlineBadge')}</Pill>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Jury Avatar Strip aligned under podiums */}
          <div className="flex flex-wrap items-center justify-start gap-3 pt-1">
            {jury.length > 0 ? (
              <>
                <div className="flex -space-x-2">
                  {jury.slice(0, 6).map((p, idx) => {
                    const url = pickAvatarUrl(p.avatarId, idx + 3)
                    return (
                      <div
                        key={p.id}
                        data-testid={`lobby-player-${p.id}`}
                        title={p.displayName}
                        className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-pill border-2 border-cream bg-cream"
                      >
                        {url ? (
                          <img
                            src={url}
                            alt={p.displayName}
                            loading="eager"
                            decoding="sync"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="font-display text-caption font-bold text-ink">
                            {p.displayName.slice(0, 2)}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
                <span className="font-display text-lead font-bold text-cream">
                  {t('host.juryWaiting', { count: jury.length })}
                </span>
              </>
            ) : (
              <p className="text-small text-cream-dim">{t('host.noJuryYet')}</p>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Yellow Marquee Ticker Bar matching Purist 5-02-lobby */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 bg-marquee px-8 py-3.5 text-ink">
        <p className="font-display text-lead font-black">
          {t(snapshot?.story ? 'host.tickerStory' : 'host.tickerText', {
            stage: stageTitle,
            limit: sabotageLimit,
          })}
        </p>
        <button
          type="button"
          disabled={starting || !canStart}
          onClick={() => void handleStart()}
          data-testid="lobby-start-btn"
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill bg-ink px-7 py-2.5 font-display text-lead font-black text-marquee transition-transform hover:-translate-y-0.5 active:translate-y-press disabled:opacity-50"
        >
          {starting
            ? t('host.startingGame')
            : t(canStart ? 'host.startGame' : 'host.needDefendant')}
        </button>
      </footer>

      <Toast message={startError} tone="error" onDismiss={() => setStartError(null)} />
    </div>
  )
}
