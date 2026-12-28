import type { RoomSnapshot, TurnResponse } from '@ep/contracts'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { defendantAvatarUrl } from '../showtime/BroadcastChrome.tsx'
import type { RoundAward } from './awards.ts'
import { ChampionBackdrop } from './ChampionBackdrop.tsx'
import { ChampionConfetti } from './ChampionConfetti.tsx'
import type { RankedSpeaker } from './rankSpeakers.ts'
import { renderMemeCardBlob } from './renderMemeCard.ts'
import { ScoreBadge } from './ScoreBadge.tsx'

const ENDING = {
  saved: { tone: 'saved', sticker: 'sticker.crown' },
  cap: { tone: 'chaos', sticker: 'sticker.cross' },
  chaos: { tone: 'marquee', sticker: 'sticker.fire' },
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
  onClose: () => void
}) {
  const { t } = useTranslation('host')
  const [copied, setCopied] = useState(false)
  const [pngState, setPngState] = useState<'idle' | 'saving' | 'saved'>('idle')

  const turn = turnResultsBySeat[champion.player.seat]
  const stamp = turn?.stamp
  const judgeRoast = turn?.replies[0]?.line
  const avatar = defendantAvatarUrl(champion.player.avatarId, champion.player.seat, 1024)
  const endingLabel = stamp ? t(`endingCard.ending.${stamp}`) : t('results.championTitle')
  const championTitle = champion.score?.titles[0] ?? t('results.championTitle')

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

  const handleDownloadPng = async () => {
    if (pngState === 'saving') return
    setPngState('saving')
    try {
      const blob = await renderMemeCardBlob({
        eyebrow: t('endingCard.eyebrow'),
        roomLabel: t('endingCard.roomLabel', { code: snapshot.code }),
        stageTitle,
        endingLabel,
        stamp,
        championName: champion.player.displayName,
        championTitle,
        avatarUrl: avatar ?? undefined,
        quote,
        judgeRoastLabel: t('endingCard.judgeRoastLabel'),
        judgeRoast,
        scoreLabel: t('endingCard.scoreLabel'),
        score: champion.score?.totalScore ?? 0,
        awards: awards
          .slice(0, 3)
          .map((award) => `${t(`results.awards.${award.kind}`)} · ${award.playerName}`),
      })
      if (!blob) {
        setPngState('idle')
        return
      }
      const filename = `excuse-podium-${snapshot.code.toLowerCase()}.png`
      const file = new File([blob], filename, { type: 'image/png' })
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: stageTitle })
          setPngState('saved')
          setTimeout(() => setPngState('idle'), 2000)
          return
        } catch {
          // User dismissed share sheet; fall through to direct PNG download.
        }
      }
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = filename
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
      setPngState('saved')
      setTimeout(() => setPngState('idle'), 2000)
    } catch {
      setPngState('idle')
    }
  }

  return createPortal(
    <Modal open title={t('endingCard.openCta')} onClose={onClose}>
      <article
        data-testid="ending-card-poster"
        className="relative flex aspect-[9/16] mx-auto h-[min(42rem,calc(100dvh-16rem))] w-auto max-w-full flex-col justify-between overflow-hidden rounded-lg border-4 border-ink bg-marquee p-5 text-ink shadow-offset-onair"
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
            {stamp && <Pill tone={ENDING[stamp].tone}>{endingLabel}</Pill>}
          </div>
        </header>

        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-2 py-2 text-center">
          {stamp && <Sticker id={ENDING[stamp].sticker} size="md" />}
          {avatar && (
            <img
              src={avatar}
              alt={champion.player.displayName}
              className="max-h-36 w-auto object-contain drop-shadow-md"
            />
          )}
          <h2 className="font-display text-display leading-none font-black break-words">
            {champion.player.displayName}
          </h2>
          <p className="font-display text-label font-bold uppercase">{championTitle}</p>
          {quote && (
            <blockquote className="w-full rounded-card border-3 border-ink bg-paper px-3 py-2 font-display text-small font-bold">
              <p className="line-clamp-3">“{quote}”</p>
            </blockquote>
          )}
          {judgeRoast && (
            <p className="w-full rounded-md bg-ink px-3 py-2 text-left font-body text-caption font-bold text-cream">
              <span className="block text-micro text-marquee">
                {t('endingCard.judgeRoastLabel')}
              </span>
              <span className="line-clamp-2">{judgeRoast}</span>
            </p>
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

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button
          variant="primary"
          disabled={pngState === 'saving'}
          onClick={() => void handleDownloadPng()}
        >
          {t(
            pngState === 'saving'
              ? 'endingCard.savingPng'
              : pngState === 'saved'
                ? 'endingCard.savedPng'
                : 'endingCard.downloadPng',
          )}
        </Button>
        <Button variant="secondary" onClick={() => void handleCopy()}>
          {t(copied ? 'endingCard.copied' : 'endingCard.copyCta')}
        </Button>
      </div>
    </Modal>,
    document.body,
  )
}
