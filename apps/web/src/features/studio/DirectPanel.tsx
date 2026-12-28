import {
  STAGE_CUTS,
  STAGE_MOODS,
  STAGE_MUSIC,
  STAGE_SHOTS,
  STAGING_LIMITS,
  type StageCut,
  type StagedEffect,
  type StageMood,
  type StageMusic,
  type StageShot,
  Staging,
} from '@ep/contracts'
import { stageLine } from '@ep/contracts/story-edit'
import { useTranslation } from 'react-i18next'
import { useEffectStrength } from '../../stage/effects/useEffectSettings.ts'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { ClipPicker } from './ClipPicker.tsx'
import { EffectsEditor } from './EffectsEditor.tsx'
import { Labelled } from './Labelled.tsx'
import { MovesEditor } from './MovesEditor.tsx'
import { OwnEffectsEditor } from './OwnEffectsEditor.tsx'
import { ShowPicker } from './ShowPicker.tsx'
import { SoundsEditor } from './SoundsEditor.tsx'
import { StandEditor } from './StandEditor.tsx'
import { DIRECT_PARTS, useStudioContext } from './studioContext.ts'
import { ToggleRow } from './ToggleRow.tsx'
import { useDirectedLine } from './useDirectedLine.ts'
import { VoiceEditor } from './VoiceEditor.tsx'

/** Stands for "nothing chosen here", which a row of options cannot show otherwise. */
const BY_ITSELF = ''

type Change = { [Key in keyof Staging]: Staging[Key] | undefined }

/** Everything the stage does while one line is said. What is not chosen here, the stage chooses. */
export function DirectPanel() {
  const { edit, goTo, spot } = useStudioContext()
  const { t } = useTranslation('studio')
  const part = spot.directing
  const { part: owner, id, at, line, direction } = useDirectedLine()
  const strength = useEffectStrength()
  if (!line || !part) return null
  const stage = line.stage ?? {}
  const set = (change: Change, field?: string) => {
    const kept = Object.entries({ ...stage, ...change }).filter(([, value]) => value !== undefined)
    edit(
      stageLine(owner, id, at, Staging.parse(Object.fromEntries(kept))),
      field && `${id}-${at}-stage-${field}`,
    )
  }
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-small text-cream-dim">
          {t('direct.line', { number: at + 1 })}{' '}
          <span className="text-cream">{line.say || t('empty.line')}</span>
        </p>
        <Button
          size="sm"
          variant="secondary"
          className="shrink-0"
          onClick={() => goTo({ directing: null })}
        >
          {t('direct.done')}
        </Button>
      </div>
      {strength === 0 && (
        <p role="note" className="rounded-md bg-ink-soft p-3 text-small text-cream">
          {t('direct.off')}
        </p>
      )}
      <Choice
        label={t('direct.what')}
        value={part}
        options={DIRECT_PARTS.map((value) => ({ value, label: t(`direct.part.${value}`) }))}
        onPick={(directing) => goTo({ directing })}
      />
      {part === 'voice' && <VoiceEditor stage={stage} onChange={(voice) => set({ voice })} />}
      {part === 'effects' && (
        <>
          <EffectsEditor
            effects={direction.effects}
            isChosen={stage.effects !== undefined}
            onChange={(effects: StagedEffect[] | undefined, field) => set({ effects }, field)}
          />
          <OwnEffectsEditor
            playing={stage.own ?? []}
            onChange={(own, field) => set({ own }, field)}
          />
        </>
      )}
      {part === 'stand' && (
        <StandEditor stand={stage.stand ?? []} onChange={(stand) => set({ stand })} />
      )}
      {part === 'moves' && <MovesEditor />}
      {part === 'camera' && (
        <CameraEditor stage={stage} shots={direction.shots ?? []} cut={direction.cut} set={set} />
      )}
      {part === 'air' && <AirEditor stage={stage} set={set} />}
      <Button
        size="sm"
        variant="ghost"
        disabled={!line.stage}
        onClick={() => edit(stageLine(owner, id, at, undefined))}
      >
        {t('direct.giveBack')}
      </Button>
    </>
  )
}

interface PartProps {
  stage: Staging
  set: (change: Change, field?: string) => void
}

function CameraEditor({
  stage,
  shots,
  cut,
  set,
}: PartProps & { shots: readonly StageShot[]; cut: StageCut | undefined }) {
  const { t } = useTranslation('studio')
  const toggle = (shot: StageShot) => {
    const next = shots.includes(shot) ? shots.filter((other) => other !== shot) : [...shots, shot]
    set({ shots: next.length > 0 ? next : undefined })
  }
  return (
    <>
      <ToggleRow
        label={t('direct.shots')}
        hint={t('direct.shotsHint')}
        on={shots}
        isFull={shots.length >= STAGING_LIMITS.shots}
        isOrdered
        options={STAGE_SHOTS.map((value) => ({ value, label: t(`shot.${value}`) }))}
        onToggle={toggle}
      />
      <Choice
        label={t('direct.cut')}
        value={cut ?? 'none'}
        options={STAGE_CUTS.map((value) => ({ value, label: t(`cut.${value}`) }))}
        onPick={(next) => set({ cut: next })}
      />
      <ShowPicker value={stage.show} onPick={(show) => set({ show })} />
      <ClipPicker value={stage.clip} onPick={(clip) => set({ clip })} />
      <Labelled label={t('direct.card')}>
        <Input
          value={stage.card ?? ''}
          maxLength={STAGING_LIMITS.card}
          placeholder={t('direct.cardHint')}
          onChange={({ target }) =>
            set({ card: target.value.trim() ? target.value : undefined }, 'card')
          }
        />
      </Labelled>
    </>
  )
}

function AirEditor({ stage, set }: PartProps) {
  const { t } = useTranslation('studio')
  const seconds = (stage.ms ?? 0) / 1000
  return (
    <>
      <Choice<StageMood | ''>
        label={t('direct.mood')}
        value={stage.mood ?? BY_ITSELF}
        options={[
          { value: BY_ITSELF, label: t('direct.asBefore') },
          ...STAGE_MOODS.map((value) => ({ value, label: t(`mood.${value}`) })),
        ]}
        onPick={(next) => set({ mood: next || undefined })}
      />
      <Choice<StageMusic | ''>
        label={t('direct.music')}
        value={stage.music ?? BY_ITSELF}
        options={[
          { value: BY_ITSELF, label: t('direct.asBefore') },
          ...STAGE_MUSIC.map((value) => ({ value, label: t(`music.${value}`) })),
        ]}
        onPick={(next) => set({ music: next || undefined })}
      />
      <p className="text-small text-cream-dim">{t('direct.stays')}</p>
      <SoundsEditor
        sounds={stage.sounds ?? []}
        onChange={(sounds, field) => set({ sounds }, field)}
      />
      <Slider
        label={t('direct.hold')}
        value={seconds}
        max={STAGING_LIMITS.maxMs / 1000}
        step={0.5}
        text={seconds === 0 ? t('direct.asLong') : t('direct.seconds', { seconds })}
        onChange={(next) => set({ ms: next === 0 ? undefined : next * 1000 }, 'ms')}
      />
    </>
  )
}
