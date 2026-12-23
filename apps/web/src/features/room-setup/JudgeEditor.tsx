import {
  JUDGE_MOODS,
  JUDGE_TASTES,
  type JudgeStyle,
  type JudgeTaste,
  tasteShares,
} from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Choice } from './Choice.tsx'

const EVEN: JudgeTaste = { believable: 50, funny: 50, creative: 50, inCharacter: 50 }

/** How the judges think: their mood, and what they reward. */
export function JudgeEditor({
  judges,
  onChange,
}: {
  judges: JudgeStyle
  onChange: (judges: JudgeStyle) => void
}) {
  const { t } = useTranslation('entry')
  const { mood, taste } = judges
  const shares = taste && tasteShares(taste)
  const reward = (next: JudgeTaste) => {
    if (JUDGE_TASTES.some((name) => next[name] > 0)) onChange({ mood, taste: next })
  }
  return (
    <>
      <Choice
        label={t('scoring.mood.label')}
        options={JUDGE_MOODS.map((value) => ({ value, label: t(`scoring.mood.${value}`) }))}
        value={mood}
        onPick={(value) => onChange({ ...judges, mood: value })}
      />
      <Choice
        label={t('scoring.taste.label')}
        options={[
          { value: 'all', label: t('scoring.taste.all') },
          { value: 'own', label: t('scoring.taste.own') },
        ]}
        value={taste ? 'own' : 'all'}
        onPick={(value) => onChange(value === 'own' ? { mood, taste: taste ?? EVEN } : { mood })}
      />
      {taste &&
        shares &&
        JUDGE_TASTES.map((name) => (
          <label key={name} className="flex items-center gap-3 text-label font-bold">
            <span className="w-28 shrink-0">{t(`scoring.taste.${name}`)}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={10}
              value={taste[name]}
              aria-valuetext={`${shares[name]}%`}
              onChange={(event) => reward({ ...taste, [name]: Number(event.target.value) })}
              className="min-h-11 min-w-0 flex-1 accent-marquee"
            />
            <span aria-hidden="true" className="w-12 text-right tabular-nums">
              {shares[name]}%
            </span>
          </label>
        ))}
    </>
  )
}
