import type { RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { gameDecks } from '../../content.ts'

/** Everything a speaker has to work into their excuse, readable before the clock starts. */
export function SpeakerBrief({ snapshot, seat }: { snapshot: RoomSnapshot; seat: number }) {
  const { t } = useTranslation('cards')
  const { points } = snapshot.rules
  const wordsOf = (kind: 'must' | 'banned') =>
    snapshot.sabotageCards
      .filter((card) => card.targetSeat === seat && card.kind === kind)
      .map((card) => card.word)
      .join(' · ')
  const must = wordsOf('must')
  const banned = wordsOf('banned')
  const picked = snapshot.challengeSelections.find((selection) => selection.seat === seat)
  const challenge = gameDecks[snapshot.locale].challenges.find(
    ({ id }) => id === picked?.challengeId,
  )
  if (!must && !banned && !challenge) return null

  return (
    <dl className="flex w-full flex-col gap-2 text-left">
      {must && (
        <div className="rounded-md border-2 border-saved bg-ink p-3">
          <dt className="text-label font-bold text-saved">
            {t('sabotage.mustPoints', { points: points.mustSay })}
          </dt>
          <dd className="text-lead font-bold text-cream">{must}</dd>
        </div>
      )}
      {banned && (
        <div className="rounded-md border-2 border-onair bg-ink p-3">
          <dt className="text-label font-bold text-onair">
            {t('sabotage.bannedPoints', { points: points.banned })}
          </dt>
          <dd className="text-lead font-bold text-cream">{banned}</dd>
        </div>
      )}
      {challenge && (
        <div className="rounded-md border-2 border-chaos bg-ink p-3">
          <dt className="text-label font-bold text-chaos">
            {t('prep.challenge', { title: challenge.title, points: points.challenge })}
          </dt>
          <dd className="text-body text-cream">{challenge.rule}</dd>
        </div>
      )}
    </dl>
  )
}
