import {
  JUDGE_ARCHETYPES,
  JUDGE_MOODS,
  JUDGE_TASTES,
  type JudgeArchetype,
  type JudgeStyle,
  type JudgeTaste,
  tasteShares,
} from '@ep/contracts'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice.tsx'
import { Slider } from '../../ui/Slider.tsx'

const EVEN: JudgeTaste = { believable: 50, funny: 50, creative: 50, inCharacter: 50 }

function normalizeJudgeStyle(next: JudgeStyle): JudgeStyle {
  const { mood, taste, archetype, customRule } = next
  const trimmedRule = customRule?.trim()
  return {
    mood,
    ...(taste && { taste }),
    ...(archetype && archetype !== 'classic' && { archetype }),
    ...(trimmedRule ? { customRule: trimmedRule } : {}),
  }
}

/** How the judges think: their mood, weird archetype, custom quirk, and what they reward. */
export function JudgeEditor({
  judges,
  onChange,
}: {
  judges: JudgeStyle
  onChange: (judges: JudgeStyle) => void
}) {
  const { t } = useTranslation('entry')
  const ruleInputId = useId()
  const { mood, taste, archetype = 'classic', customRule = '' } = judges
  const shares = taste && tasteShares(taste)
  const commit = (patch: Partial<JudgeStyle>) =>
    onChange(normalizeJudgeStyle({ ...judges, ...patch }))
  const reward = (next: JudgeTaste) => {
    if (JUDGE_TASTES.some((name) => next[name] > 0)) commit({ taste: next })
  }
  return (
    <>
      <Choice
        label={t('scoring.mood.label')}
        options={JUDGE_MOODS.map((value) => ({ value, label: t(`scoring.mood.${value}`) }))}
        value={mood}
        onPick={(value) => commit({ mood: value })}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="font-display text-label font-bold text-cream">
          {t('scoring.archetype.label')}
        </legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {JUDGE_ARCHETYPES.map((value: JudgeArchetype) => {
            const active = archetype === value
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => commit({ archetype: value })}
                className={`min-h-12 cursor-pointer rounded-md border-2 px-3 py-2 text-left focus-visible:outline-3 focus-visible:outline-cream ${
                  active
                    ? 'border-ink bg-marquee text-ink shadow-offset-onair'
                    : 'border-cream/20 bg-ink text-cream hover:border-marquee'
                }`}
              >
                <span className="block font-display text-label font-black">
                  {t(`scoring.archetype.${value}`)}
                </span>
                <span className={`block text-micro ${active ? 'text-ink/80' : 'text-cream-dim'}`}>
                  {t(`scoring.archetype.${value}Hint`)}
                </span>
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={ruleInputId} className="font-display text-label font-bold text-cream">
          {t('scoring.customRule.label')}
        </label>
        <input
          id={ruleInputId}
          type="text"
          maxLength={120}
          value={customRule}
          placeholder={t('scoring.customRule.placeholder')}
          onChange={(event) => commit({ customRule: event.target.value })}
          className="min-h-11 w-full rounded-md border-2 border-cream/25 bg-ink px-3 py-2 font-body text-label text-cream placeholder:text-cream-dim focus-visible:outline-3 focus-visible:outline-cream"
        />
      </div>
      <Choice
        label={t('scoring.taste.label')}
        options={[
          { value: 'all', label: t('scoring.taste.all') },
          { value: 'own', label: t('scoring.taste.own') },
        ]}
        value={taste ? 'own' : 'all'}
        onPick={(value) => commit({ taste: value === 'own' ? (taste ?? EVEN) : undefined })}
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
