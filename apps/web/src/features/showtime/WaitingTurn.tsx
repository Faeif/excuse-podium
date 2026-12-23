import type { RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Card } from '../../ui/Card.tsx'
import { DefendantAvatar } from './BroadcastChrome.tsx'
import { SpeakerBrief } from './SpeakerBrief.tsx'
import type { SpeakingOrder } from './speakingOrder.ts'

export function WaitingTurn({
  snapshot,
  order: { current, upcoming },
  playerId,
}: {
  snapshot: RoomSnapshot
  order: SpeakingOrder
  playerId: string
}) {
  const { t } = useTranslation('cards')
  const place = upcoming.findIndex(({ id }) => id === playerId)
  const waiting = upcoming[place]
  const headline =
    place === 0
      ? t('record.youAreNext')
      : place > 0
        ? t('record.yourTurnIn', { count: place })
        : t(current.id === playerId ? 'record.yourVerdict' : 'record.yourTurnDone')
  return (
    <Card variant="stage" className="flex flex-col items-center gap-4 text-center">
      <DefendantAvatar
        name={current.displayName}
        avatarId={current.avatarId}
        seat={current.seat}
        size="lg"
      />
      <p className="text-body text-cream-dim">
        {t(snapshot.recordingWindow ? 'record.speakingNow' : 'record.verdictNow', {
          name: current.displayName,
        })}
      </p>
      <h1 className="font-display text-title font-black text-balance text-marquee">{headline}</h1>
      {waiting && <SpeakerBrief snapshot={snapshot} seat={waiting.seat} />}
    </Card>
  )
}
