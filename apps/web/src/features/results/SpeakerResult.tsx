import type { Player, RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Card } from '../../ui/Card.tsx'
import { DefendantAvatar } from '../showtime/BroadcastChrome.tsx'
import { rankSpeakers } from './rankSpeakers.ts'

export function SpeakerResult({ snapshot, player }: { snapshot: RoomSnapshot; player: Player }) {
  const { t } = useTranslation('host')
  const ranked = rankSpeakers(snapshot)
  const place = ranked.findIndex((entry) => entry.player.id === player.id)
  const score = ranked[place]?.score
  return (
    <Card variant="stage" className="flex flex-col items-center gap-4 text-center">
      <DefendantAvatar
        name={player.displayName}
        avatarId={player.avatarId}
        seat={player.seat}
        size="lg"
      />
      {score ? (
        <>
          <h1 className="font-display text-title font-black text-marquee">
            {place === 0 ? t('results.championTag') : t('results.rankLabel', { rank: place + 1 })}
          </h1>
          <p className="font-display text-hero font-black tabular-nums text-cream">
            {t('results.scorePoints', { score: score.totalScore })}
          </p>
          <p className="text-body text-cream-dim">
            {t('results.aiSplit', { ai: score.aiScore, crowd: score.crowdScore })}
          </p>
        </>
      ) : (
        <h1 className="font-display text-title font-black text-balance text-marquee">
          {t('results.notScored')}
        </h1>
      )}
      <p className="text-body text-cream-dim">{t('results.waitForHost')}</p>
    </Card>
  )
}
