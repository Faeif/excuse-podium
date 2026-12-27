import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { SabotageCardEntry } from '@ep/contracts'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Card } from '../../ui/Card.tsx'
import { LanguageSwitcher } from '../../ui/LanguageSwitcher.tsx'
import { Pill } from '../../ui/Pill.tsx'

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

export const SEAT_THEMES = [
  {
    frame: 'border-logic!',
    ring: 'border-logic! bg-cream!',
    sub: 'text-logic',
    meterTone: 'logic' as const,
  },
  {
    frame: 'border-chaos!',
    ring: 'border-chaos! bg-cream!',
    sub: 'text-chaos',
    meterTone: 'chaos' as const,
  },
  {
    frame: 'border-drama!',
    ring: 'border-drama! bg-cream!',
    sub: 'text-drama',
    meterTone: 'drama' as const,
  },
] as const

export function seatTheme(seat: number) {
  return SEAT_THEMES[(Math.max(1, seat) - 1) % SEAT_THEMES.length] ?? SEAT_THEMES[0]
}

export function defendantAvatarUrl(
  avatarId: string | undefined,
  seat: number,
  width: 256 | 1024 = 256,
): string | null {
  const candidate = (avatarId ??
    AVATAR_POOL[(Math.max(1, seat) - 1) % AVATAR_POOL.length]) as AssetId
  return hasAsset(candidate) ? assetUrl(candidate, width) : null
}

export function formatBroadcastClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(safe / 60)
  const rem = String(safe % 60).padStart(2, '0')
  return `${mins}:${rem}`
}

export function SituationCard({
  text,
  twist,
  compact = false,
}: {
  text: string
  twist?: string
  compact?: boolean
}) {
  const { t } = useTranslation('cards')
  return (
    <Card
      variant="paper"
      className={`flex w-full flex-col gap-1 rounded-card border-3 border-ink bg-cream text-ink shadow-offset-marquee ${compact ? 'px-4 py-3' : 'px-6 py-3'}`}
    >
      <p className="font-display text-caption font-bold text-muted-on-cream">
        {t('chrome.situationLabel')}
      </p>
      <p
        className={`break-words font-display leading-snug font-black ${compact ? 'text-body' : 'text-title'}`}
      >
        {keepThaiWords(text)}
      </p>
      {twist && (
        <p className="break-words font-display text-body leading-snug font-bold text-onair">
          {t('twist.line', { text: keepThaiWords(twist) })}
        </p>
      )}
    </Card>
  )
}

export function StageShell({
  stageTitle,
  situation,
  twist,
  showBackdrop = false,
  backdrop = 'backdrop.game-show-stage',
  footer,
  children,
}: {
  stageTitle?: string
  situation?: string
  twist?: string
  showBackdrop?: boolean
  backdrop?: string
  footer?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation('cards')
  const bgUrl = showBackdrop && hasAsset(backdrop) ? assetUrl(backdrop, 1536) : null

  return (
    <div className="relative flex w-full flex-1 flex-col justify-between overflow-hidden bg-ink text-cream">
      {bgUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-50"
          style={{ backgroundImage: `url(${bgUrl})` }}
        />
      )}
      {bgUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/75 via-ink/55 to-ink/90"
        />
      )}

      <header className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-8 pt-6">
        <div className="flex items-center gap-3.5">
          <div className="-rotate-3 font-display leading-none font-black italic">
            <span
              className="block text-title text-marquee"
              style={{ textShadow: '3px 3px 0 var(--color-onair)' }}
            >
              EXCUSE
            </span>
            <span className="-mt-1 block text-title text-cream">PODIUM</span>
          </div>
          <p className="max-w-36 text-caption leading-tight text-cream-dim">
            {t('chrome.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <LanguageSwitcher compact />
          {stageTitle && (
            <Pill tone="ink" className="border-cream/60 bg-ink/80 px-4 py-1.5 text-label">
              {stageTitle}
            </Pill>
          )}
          <Pill tone="onair" className="rounded-card px-4 py-1.5 text-label tracking-wide">
            <span aria-hidden="true">●</span>
            <span>{t('chrome.onAir')}</span>
          </Pill>
        </div>
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 px-8 py-3">
        {situation && <SituationCard text={situation} twist={twist} />}
        {children}
      </div>

      {footer && (
        <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-8 pb-5 pt-1">
          {footer}
        </footer>
      )}
    </div>
  )
}

export function CountdownBox({ seconds, srLabel }: { seconds: number; srLabel: string }) {
  const { t } = useTranslation('cards')
  return (
    <div className="flex shrink-0 items-baseline gap-1.5 rounded-card border-2 border-cream/80 bg-ink/90 px-5 py-2 shadow-stage">
      <span className="sr-only">{srLabel}</span>
      <span
        aria-hidden="true"
        className="font-display text-display leading-none font-black tabular-nums text-cream"
      >
        {formatBroadcastClock(seconds)}
      </span>
      <span aria-hidden="true" className="font-display text-small font-bold text-cream-dim">
        {t('chrome.secondsUnit')}
      </span>
    </div>
  )
}

export function SabotagePlayingCard({
  card,
  points,
  thrownBy,
  tilt = 'none',
}: {
  card: SabotageCardEntry
  points: number
  thrownBy?: string
  tilt?: 'left' | 'right' | 'none'
}) {
  const { t } = useTranslation('cards')
  const isMust = card.kind === 'must'
  const tiltClass = tilt === 'left' ? '-rotate-2' : tilt === 'right' ? 'rotate-2' : ''
  const borderClass = isMust ? 'border-saved!' : 'border-onair!'
  const headerClass = isMust ? 'bg-saved text-ink' : 'bg-onair text-cream'

  return (
    <Card
      variant="paper"
      className={`flex min-h-44 w-full flex-col justify-between overflow-hidden rounded-card border-3 bg-cream! p-0! text-ink shadow-stage ${borderClass} ${tiltClass}`}
    >
      <div className={`px-3.5 py-2 font-display text-caption font-black ${headerClass}`}>
        {isMust ? t('sabotage.mustPoints', { points }) : t('sabotage.bannedPoints', { points })}
      </div>

      <div className="flex flex-1 items-center justify-center px-3 py-5 text-center sm:py-6">
        <p className="break-words font-display text-title leading-snug font-black italic text-ink sm:text-heading">
          “{card.word}”
        </p>
      </div>

      <div className="border-t-2 border-dashed border-muted-on-cream/40 px-3.5 py-2.5 font-body text-caption font-semibold text-muted-on-cream">
        {thrownBy ? t('sabotage.thrownBy', { name: thrownBy }) : ''}
      </div>
    </Card>
  )
}

const AVATAR_SIZE = { sm: 'size-12', md: 'size-14', lg: 'size-16', xl: 'size-40' } as const

export function DefendantAvatar({
  name,
  avatarId,
  seat,
  size = 'md',
}: {
  name: string
  avatarId?: string
  seat: number
  size?: keyof typeof AVATAR_SIZE
}) {
  const theme = seatTheme(seat)
  const url = defendantAvatarUrl(avatarId, seat, size === 'xl' ? 1024 : 256)

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-pill border-3 ${AVATAR_SIZE[size]} ${theme.ring}`}
    >
      {url ? (
        <img
          src={url}
          alt={name}
          loading="eager"
          decoding="sync"
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="font-display text-label font-black text-ink">{name.slice(0, 2)}</span>
      )}
    </div>
  )
}
