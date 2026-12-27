import { STAGE_SOUNDS, STAGING_LIMITS, type StagedSound, type StageSoundId } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { playSound } from '../../sfx/sfx.ts'
import { Choice } from '../../ui/Choice.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { IconButton } from './LinesEditor.tsx'
import { ToggleRow } from './ToggleRow.tsx'

const GROUP_OF: Record<StageSoundId, 'phone' | 'home' | 'hit' | 'nature' | 'city' | 'show'> = {
  ring: 'phone',
  message: 'phone',
  shutter: 'phone',
  typing: 'phone',
  static: 'phone',
  knock: 'home',
  door: 'home',
  slam: 'home',
  steps: 'home',
  clock: 'home',
  bell: 'home',
  gong: 'show',
  glass: 'hit',
  crash: 'hit',
  punch: 'hit',
  sword: 'hit',
  magic: 'hit',
  boom: 'hit',
  thunder: 'nature',
  wind: 'nature',
  splash: 'nature',
  bubbles: 'nature',
  sizzle: 'nature',
  crickets: 'nature',
  train: 'city',
  horn: 'city',
  siren: 'city',
  whistle: 'city',
  coin: 'city',
  cash: 'city',
  correct: 'show',
  buzzer: 'show',
  drumroll: 'show',
  rimshot: 'show',
  scratch: 'show',
  trombone: 'show',
  fanfare: 'show',
  applause: 'show',
  paper: 'home',
  stamp: 'home',
  zip: 'home',
  plop: 'show',
  chime: 'show',
  gasp: 'show',
  rewind: 'show',
  fireworks: 'city',
  heartbeat: 'show',
  camera: 'phone',
  snore: 'home',
  cough: 'home',
  meow: 'nature',
  dog: 'nature',
  typewriter: 'phone',
  cheer: 'show',
}
const GROUPS = [...new Set(Object.values(GROUP_OF))]
const POWERS = ['soft', 'normal', 'strong'] as const

/** What is heard with the line. A tap plays a sound and adds it; the groups stay folded until they are needed. */
export function SoundsEditor({
  sounds,
  onChange,
}: {
  sounds: readonly StagedSound[]
  onChange: (sounds: StagedSound[] | undefined, field?: string) => void
}) {
  const { t } = useTranslation('studio')
  const ids = sounds.map(({ id }) => id)
  const set = (next: StagedSound[], field?: string) =>
    onChange(next.length > 0 ? next : undefined, field)
  const replace = (next: StagedSound, field?: string) =>
    set(
      sounds.map((other) => (other.id === next.id ? next : other)),
      field,
    )
  const toggle = (id: StageSoundId) => {
    if (ids.includes(id)) return set(sounds.filter((other) => other.id !== id))
    playSound({ id })
    set([...sounds, { id }])
  }
  return (
    <section aria-labelledby="line-sounds" className="flex flex-col gap-2">
      <h3 id="line-sounds" className="font-display text-caption font-bold text-cream-dim">
        {t('direct.sounds')}
      </h3>
      <p className="text-small text-cream-dim">{t('direct.soundsHint')}</p>
      <ul className="flex flex-col gap-2 empty:hidden">
        {sounds.map((sound) => {
          const { id, at = 0, power = 'normal' } = sound
          const percent = Math.round(at * 100)
          const name = t(`sound.${id}`)
          return (
            <li
              key={id}
              className="flex flex-col gap-2 rounded-md border-2 border-cream/15 bg-ink-soft p-2 pl-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-label font-black text-cream">{name}</span>
                <span className="flex">
                  <IconButton
                    label={t('direct.hearSound', { name })}
                    onClick={() => playSound({ id, power: sound.power })}
                  >
                    ▶
                  </IconButton>
                  <IconButton label={t('direct.remove', { name })} onClick={() => toggle(id)}>
                    ✕
                  </IconButton>
                </span>
              </div>
              <Slider
                label={t('direct.starts')}
                value={percent}
                step={5}
                text={percent === 0 ? t('direct.atStart') : t('direct.atPercent', { percent })}
                onChange={(next) => replace({ ...sound, at: next / 100 }, `sound-${id}`)}
              />
              <Choice
                label={t('direct.power')}
                value={power}
                options={POWERS.map((value) => ({ value, label: t(`power.${value}`) }))}
                onPick={(next) => {
                  const { power: _, ...rest } = sound
                  const louder = next === 'normal' ? rest : { ...rest, power: next }
                  playSound(louder)
                  replace(louder)
                }}
              />
            </li>
          )
        })}
      </ul>
      {GROUPS.map((group) => {
        const inGroup = STAGE_SOUNDS.filter((id) => GROUP_OF[id] === group)
        return (
          <details key={group} className="rounded-md bg-ink-soft/60 px-3 open:pb-3">
            <summary className="flex min-h-11 cursor-pointer items-center font-display text-label font-bold text-cream focus-visible:outline-3 focus-visible:outline-cream">
              {t(`soundGroup.${group}`)}
            </summary>
            <ToggleRow
              label={t(`soundGroup.${group}`)}
              isLabelHidden
              on={ids}
              isFull={sounds.length >= STAGING_LIMITS.sounds}
              options={inGroup.map((value) => ({ value, label: t(`sound.${value}`) }))}
              onToggle={toggle}
            />
          </details>
        )
      })}
    </section>
  )
}
