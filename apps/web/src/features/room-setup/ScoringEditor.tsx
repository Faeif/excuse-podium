import { type RoomScoring, STANDARD_SCORING } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice.tsx'
import { Slider } from '../../ui/Slider.tsx'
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
        <Choice
          label={t('scoring.presets')}
          options={PRESETS.map((preset) => ({
            value: preset.voteShare,
            label: t(`scoring.preset.${preset.id}`),
          }))}
          value={voteShare}
          onPick={(next) => onChange({ ...scoring, voteShare: next })}
        />
        <Slider
          label={t('scoring.share')}
          step={5}
          value={voteShare}
          text={split}
          onChange={(next) => onChange({ ...scoring, voteShare: next })}
        />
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
