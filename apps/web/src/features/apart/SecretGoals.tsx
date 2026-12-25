import { isGoalMet, type RoomSnapshot, type SecretGoal, secretGoalOf } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Sticker } from '../../ui/Sticker.tsx'

function useGoalText() {
  const { t } = useTranslation('lobby')
  return (goal: SecretGoal) =>
    t(`goal.${goal.kind}`, { name: goal.kind === 'close' ? '' : goal.target.displayName })
}

/** Face down until tapped, because the person next to you may be the one it is about. */
export function GoalCard({ snapshot, playerId }: { snapshot: RoomSnapshot; playerId: string }) {
  const { t } = useTranslation('lobby')
  const textOf = useGoalText()
  const [isShown, setShown] = useState(false)
  const goal = secretGoalOf(snapshot, playerId)
  if (!goal) return null
  return (
    <button
      type="button"
      data-goal
      aria-expanded={isShown}
      onClick={() => setShown(!isShown)}
      className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-card border-2 px-4 py-2 text-left focus-visible:outline-3 focus-visible:outline-cream ${isShown ? 'border-ink bg-cream text-ink' : 'border-drama bg-ink text-cream'}`}
    >
      <Sticker id="sticker.lock" size="sm" />
      <span className="min-w-0 flex-1">
        <span
          className={`block font-display text-caption font-bold ${isShown ? 'text-muted-on-cream' : 'text-drama'}`}
        >
          {t('goal.title')}
        </span>
        <span className="block text-label font-bold">
          {isShown ? textOf(goal) : t('goal.peek')}
        </span>
      </span>
    </button>
  )
}

/** What everybody was really after, once it no longer matters. */
export function GoalReveal({ snapshot }: { snapshot: RoomSnapshot }) {
  const { t } = useTranslation('lobby')
  const textOf = useGoalText()
  const goals = snapshot.players.flatMap((player) => {
    const goal = secretGoalOf(snapshot, player.id)
    return goal ? [{ player, goal, isMet: isGoalMet(snapshot, player.id, goal) }] : []
  })
  if (goals.length === 0) return null
  return (
    <section
      aria-label={t('goal.reveal')}
      className="rounded-card border-2 border-drama bg-ink/85 p-4 text-cream"
    >
      <h2 className="font-display text-lead font-black text-drama">{t('goal.reveal')}</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {goals.map(({ player, goal, isMet }) => (
          <li key={player.id} className="flex items-baseline gap-2 text-label">
            <span className="font-display font-bold">{player.displayName}</span>
            <span className="min-w-0 flex-1 text-cream-dim">{textOf(goal)}</span>
            <span
              className={`shrink-0 font-display font-bold ${isMet ? 'text-saved' : 'text-cream-dim'}`}
            >
              {t(isMet ? 'goal.met' : 'goal.missed')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
