import { classifyRoundEnding, type RoomSnapshot, type TurnResponse } from '@ep/contracts'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { defendantAvatarUrl } from '../showtime/BroadcastChrome.tsx'
import type { RoundAward } from './awards.ts'
import { ChampionBackdrop } from './ChampionBackdrop.tsx'
import { ChampionConfetti } from './ChampionConfetti.tsx'
import type { RankedSpeaker } from './rankSpeakers.ts'
import { ScoreBadge } from './ScoreBadge.tsx'

const ENDING_TONE = {
  good: 'saved',
  bad: 'chaos',
  secret_chaos: 'marquee',
} as const

const ENDING_STICKER = {
  good: 'sticker.crown',
  bad: 'sticker.cross',
  secret_chaos: 'sticker.fire',
} as const

export function EndingCard({
  snapshot,
  stageTitle,
  champion,
  quote,
  awards,
  turnResultsBySeat,
  onClose,
}: {
  snapshot: RoomSnapshot
  stageTitle: string
  champion: RankedSpeaker
  quote?: string
  awards: readonly RoundAward[]
  turnResultsBySeat: Readonly<Record<number, TurnResponse>>
  onClose?: () => void
}) {
  const { t } = useTranslation('host')
  const [copied, setCopied] = useState(false)

  const turns = Object.values(turnResultsBySeat)
  const totalBannedHits = turns.reduce((sum, turn) => sum + turn.hitBannedWords.length, 0)
  const totalMustHits = snapshot.sabotageCards.filter((card) => card.kind === 'must').length
  const ending = classifyRoundEnding({
    championScore: champion.score?.totalScore ?? 0,
    believabilityPole: snapshot.believabilityPole,
    totalBannedHits,
    totalMustHits,
  })
  const avatar = defendantAvatarUrl(champion.player.avatarId, champion.player.seat, 1024)
  const endingLabel = t(`endingCard.ending.${ending.kind}`)

  const handleCopy = async () => {
    const summary = t('endingCard.shareSummary', {
      code: snapshot.code,
      ending: endingLabel,
      name: champion.player.displayName,
      score: champion.score?.totalScore ?? 0,
    })
    try {
      await navigator.clipboard.writeText(summary)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const dialog = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('endingCard.openCta')}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-ink/90 p-4"
    >
      <article
        data-testid="ending-card-poster"
        className="relative flex aspect-[9/16] h-[min(42rem,calc(100dvh-6rem))] w-auto max-w-full flex-col justify-between overflow-hidden rounded-lg border-4 border-ink bg-marquee p-5 text-ink shadow-offset-onair"
      >
        <ChampionBackdrop focus="center" />
        <ChampionConfetti compact />
        <header className="relative z-10 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-caption font-black tracking-wide uppercase">
              {t('endingCard.eyebrow')}
            </span>
            <Pill tone="ink">{t('endingCard.roomLabel', { code: snapshot.code })}</Pill>
          </div>
          <p className="font-display text-label font-bold">{stageTitle}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Pill tone={ENDING_TONE[ending.kind]}>{endingLabel}</Pill>
            <Pill tone="cream">
              {t('endingCard.progress', {
                unlocked: ending.unlockedCount,
                total: ending.totalEndings,
              })}
            </Pill>
          </div>
        </header>

        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-2 py-2 text-center">
          <Sticker id={ENDING_STICKER[ending.kind]} size="md" />
          {avatar && (
            <img
              src={avatar}
              alt={champion.player.displayName}
              className="max-h-40 w-auto object-contain drop-shadow-md"
            />
          )}
          <h2 className="font-display text-display leading-none font-black break-words">
            {champion.player.displayName}
          </h2>
          <p className="font-display text-label font-bold uppercase">
            {champion.score?.titles[0] ?? t('results.championTitle')}
          </p>
          {quote && (
            <blockquote className="w-full rounded-card border-3 border-ink bg-paper px-3 py-2 font-display text-small font-bold">
              <p className="line-clamp-3">“{quote}”</p>
            </blockquote>
          )}
        </div>

        <footer className="relative z-10 flex flex-col gap-3">
          <ScoreBadge
            score={champion.score?.totalScore ?? 0}
            label={t('endingCard.scoreLabel')}
            compact
          />
          {awards.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {awards.slice(0, 3).map((award) => (
                <Pill key={award.kind} tone="ink">
                  {t(`results.awards.${award.kind}`)} · {award.playerName}
                </Pill>
              ))}
            </div>
          )}
        </footer>
      </article>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button variant="primary" size="md" onClick={() => void handleCopy()}>
          {copied ? t('endingCard.copied') : t('endingCard.copyCta')}
        </Button>
        {onClose && (
          <Button variant="secondary" size="md" onClick={onClose}>
            {t('endingCard.closeCta')}
          </Button>
        )}
      </div>
    </div>
  )

  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body)
}
