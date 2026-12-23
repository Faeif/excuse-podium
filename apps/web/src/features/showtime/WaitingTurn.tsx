import type { RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { PhonePoster } from '../../ui/PhonePoster.tsx'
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
    <div className="flex flex-col gap-4">
      <PhonePoster
        title={headline}
        art={
          <DefendantAvatar
            name={current.displayName}
            avatarId={current.avatarId}
            seat={current.seat}
            size="xl"
          />
        }
      >
        <p className="text-body font-bold">
          {t(snapshot.recordingWindow ? 'record.speakingNow' : 'record.verdictNow', {
            name: current.displayName,
          })}
        </p>
      </PhonePoster>
      {waiting && <SpeakerBrief snapshot={snapshot} seat={waiting.seat} />}
    </div>
  )
}
