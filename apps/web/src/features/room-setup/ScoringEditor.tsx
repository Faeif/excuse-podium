import { type RoomScoring, STANDARD_SCORING } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Choice } from './Choice.tsx'
import { JudgeEditor } from './JudgeEditor.tsx'

const PRESETS = [
  { id: 'judges', voteShare: STANDARD_SCORING.voteShare },
  { id: 'even', voteShare: 50 },
  { id: 'room', voteShare: 80 },
  { id: 'votes', voteShare: 100 },
] as const

const ROWS = [
  { field: 'banned', values: ['light', 'normal', 'heavy'] },
  { field: 'typing', values: ['less', 'equal'] },
  { field: 'challenge', values: ['normal', 'double'] },
  { field: 'tie', values: ['never', 'close', 'often'] },
] as const satisfies readonly { field: keyof RoomScoring; values: readonly string[] }[]

const pick =
  'min-h-11 cursor-pointer rounded-sm px-3 font-display text-label font-bold text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:bg-marquee aria-pressed:text-ink'

/** Who decides the winner. One tap picks a style; the rest is there for those who want it. */
export function ScoringEditor({
  scoring,
  onChange,
}: {
  scoring: RoomScoring
  onChange: (scoring: RoomScoring) => void
}) {
  const { t } = useTranslation('entry')
  const { voteShare } = scoring
  const split = t('scoring.split', { judges: 100 - voteShare, votes: voteShare })
  return (
    <details className="border-b-2 border-cream/10 px-4 py-3 text-cream">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 font-bold">
        {t('scoring.title')}
        <span className="text-small font-normal text-cream-dim">{split}</span>
      </summary>
      <div className="mt-2 flex flex-col gap-4">
        <fieldset>
          <legend className="sr-only">{t('scoring.presets')}</legend>
          <div className="grid grid-cols-2 gap-1 rounded-md bg-ink p-1">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={preset.voteShare === voteShare}
                onClick={() => onChange({ ...scoring, voteShare: preset.voteShare })}
                className={pick}
              >
                {t(`scoring.preset.${preset.id}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1 font-display text-label font-bold">
          {t('scoring.share')}
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={voteShare}
            aria-valuetext={split}
            onChange={(event) => onChange({ ...scoring, voteShare: Number(event.target.value) })}
            className="min-h-11 w-full accent-marquee"
          />
          <span aria-hidden="true" className="flex justify-between text-small text-cream-dim">
            <span>{t('scoring.judges', { share: 100 - voteShare })}</span>
            <span>{t('scoring.votes', { share: voteShare })}</span>
          </span>
        </label>
        <p className="text-small text-cream-dim">{t('scoring.noVotes')}</p>
        <JudgeEditor
          judges={scoring.judges ?? { mood: 'normal' }}
          onChange={(judges) => onChange({ ...scoring, judges })}
        />
        {ROWS.map(({ field, values }) => (
          <Choice
            key={field}
            label={t(`scoring.${field}.label`)}
            options={values.map((value) => ({
              value,
              label: t(`scoring.${field}.${value}` as never),
            }))}
            value={scoring[field]}
            onPick={(value) => onChange({ ...scoring, [field]: value })}
          />
        ))}
      </div>
    </details>
  )
}
