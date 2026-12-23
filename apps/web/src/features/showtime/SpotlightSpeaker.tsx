import type { RoomSnapshot } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Pill } from '../../ui/Pill.tsx'
import {
  DefendantAvatar,
  defendantAvatarUrl,
  SabotagePlayingCard,
  seatTheme,
} from './BroadcastChrome.tsx'
import type { SpeakingOrder } from './speakingOrder.ts'

const IDLE_LEVELS = [18, 30, 46, 30, 18]
/** Draws each mic reading as a small peak, so eight readings fill the stage. */
const PEAK_SHAPE = [0.45, 0.8, 1, 0.7, 0.4]

export function SpotlightSpeaker({
  snapshot,
  order: { current, upcoming },
}: {
  snapshot: RoomSnapshot
  order: SpeakingOrder
}) {
  const { t } = useTranslation('cards')
  const reducedMotion = useReducedMotion()
  const theme = seatTheme(current.seat)
  const portrait = defendantAvatarUrl(current.avatarId, current.seat, 1024)
  const levels = snapshot.recordingSeats.find(({ seat }) => seat === current.seat)?.levels ?? []
  const bars = (levels.length > 0 ? levels : IDLE_LEVELS).flatMap((level) =>
    PEAK_SHAPE.map((part) => Math.max(6, level * part)),
  )
  const cards = snapshot.sabotageCards.filter((card) => card.targetSeat === current.seat)
  const nameOf = (id: string) => snapshot.players.find((p) => p.id === id)?.displayName ?? ''

  return (
    <div className="grid items-end gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <motion.div
        key={current.id}
        initial={reducedMotion ? false : { x: -80, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 22 }}
        className={`relative h-64 overflow-hidden rounded-card border-3 bg-ink-soft md:h-[min(24rem,42dvh)] ${theme.frame}`}
      >
        {portrait && <img src={portrait} alt="" className="size-full object-cover object-top" />}
        <h3 className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-ink to-transparent px-5 pt-12 pb-4 font-display text-heading font-black text-cream">
          {current.displayName}
        </h3>
      </motion.div>

      <div className="flex min-w-0 flex-col gap-5">
        <div
          role="img"
          aria-label={t('record.waveform')}
          className="flex h-28 items-center gap-1.5 md:h-[min(9rem,12dvh)]"
        >
          {bars.map((height, slot) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: each bar is a fixed slot in the meter
              key={slot}
              className="flex-1 rounded-pill bg-onair transition-[height] duration-fast motion-reduce:transition-none"
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
        {cards.length > 0 && (
          <div className="grid grid-cols-2 gap-4">
            {cards.map((card, index) => (
              <SabotagePlayingCard
                key={card.id}
                card={card}
                points={
                  card.kind === 'must'
                    ? snapshot.rules.points.mustSay
                    : snapshot.rules.points.banned
                }
                thrownBy={nameOf(card.thrownByPlayerId)}
                tilt={index % 2 === 0 ? 'left' : 'right'}
              />
            ))}
          </div>
        )}
        {upcoming.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <Pill tone="ink" className="text-label">
              {t('record.upNext')}
            </Pill>
            {upcoming.map((player) => (
              <span key={player.id} className="flex items-center gap-2 font-bold text-cream">
                <DefendantAvatar
                  name={player.displayName}
                  avatarId={player.avatarId}
                  seat={player.seat}
                  size="sm"
                />
                {player.displayName}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
