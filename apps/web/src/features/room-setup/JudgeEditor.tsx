import {
  JUDGE_MOODS,
  JUDGE_TASTES,
  type JudgeStyle,
  type JudgeTaste,
  tasteShares,
} from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice.tsx'
import { Slider } from '../../ui/Slider.tsx'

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
          <Slider
            key={name}
            label={t(`scoring.taste.${name}`)}
            step={10}
            value={taste[name]}
            text={`${shares[name]}%`}
            onChange={(next) => reward({ ...taste, [name]: next })}
          />
        ))}
    </>
  )
}
