import {
  type Door,
  FINISH,
  ITEM_LIMITS,
  STAGE_SOUNDS,
  type StageSoundId,
  type TurnsOn,
} from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { Switch } from '../../ui/Switch.tsx'
import { kept } from './ItemFields.tsx'
import { ItemPicker, ownableIn } from './ItemPicker.tsx'
import { Labelled } from './Labelled.tsx'
import { NextPicker } from './OutcomeEditor.tsx'
import { useStudioContext } from './studioContext.ts'

const FIRST_CODE = '1234'
type Lock = 'open' | 'key' | 'code'
const lockOf = ({ with: key, code }: Door): Lock => {
  if (code !== undefined) return 'code'
  return key ? 'key' : 'open'
}

/** Where a door leads, and what it takes to get through. */
export function DoorEditor({
  scene,
  door,
  onChange,
}: {
  scene: string
  door: Door | undefined
  onChange: (door: Door | undefined, field: string) => void
}) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const keys = ownableIn(story)
  const setLock = (next: Lock) => {
    if (!door) return
    const { with: _, code: __, ...open } = door
    const key = keys.find(({ tool }) => tool?.kind === 'open') ?? keys[0]
    onChange(
      {
        ...open,
        ...(next === 'code' && { code: FIRST_CODE }),
        ...(next === 'key' && key && { with: key.id }),
      },
      'door-lock',
    )
  }
  return (
    <>
      <Switch
        isOn={door !== undefined}
        onChange={(isOn) => onChange(isOn ? { to: FINISH } : undefined, 'door')}
      >
        <strong className="block font-display text-label">{t('door.is')}</strong>
        <span className="text-small text-cream-dim">{t('door.hint')}</span>
      </Switch>
      {door && (
        <div className="flex flex-col gap-3 rounded-md border-2 border-dashed border-cream/20 p-3">
          <NextPicker
            scene={scene}
            value={door.to}
            onPick={(to) => onChange({ ...door, to }, 'door-to')}
          />
          <Choice
            label={t('door.lock')}
            value={lockOf(door)}
            options={(['open', 'key', 'code'] as const)
              .filter((lock) => lock !== 'key' || keys.length > 0)
              .map((value) => ({ value, label: t(`door.by.${value}`) }))}
            onPick={setLock}
          />
          {door.with && (
            <ItemPicker
              label={t('door.key')}
              none={t('door.by.open')}
              value={door.with}
              onPick={(key) => onChange(kept(door, { with: key }), 'door-with')}
            />
          )}
          {door.code !== undefined && (
            <Labelled label={t('hidden.code')}>
              <Input
                value={door.code}
                inputMode="numeric"
                maxLength={4}
                onChange={({ target }) => {
                  const code = target.value.replace(/\D/g, '')
                  if (code.length === 4) onChange({ ...door, code }, 'door-code')
                }}
              />
            </Labelled>
          )}
          {lockOf(door) !== 'open' && (
            <Labelled label={t('hidden.hint')}>
              <Input
                value={door.hint ?? ''}
                maxLength={ITEM_LIMITS.hint}
                placeholder={t('door.hintExample')}
                onChange={({ target }) =>
                  onChange(kept(door, { hint: target.value || undefined }), 'door-hint')
                }
              />
            </Labelled>
          )}
        </div>
      )}
    </>
  )
}

/** A thing with a switch: what it sounds like, and whether one can see by it. */
export function SwitchEditor({
  turnsOn,
  onChange,
}: {
  turnsOn: TurnsOn | undefined
  onChange: (turnsOn: TurnsOn | undefined, field: string) => void
}) {
  const { t } = useTranslation('studio')
  return (
    <>
      <Switch
        isOn={turnsOn !== undefined}
        onChange={(isOn) => onChange(isOn ? {} : undefined, 'switch')}
      >
        <strong className="block font-display text-label">{t('switch.is')}</strong>
        <span className="text-small text-cream-dim">{t('switch.hint')}</span>
      </Switch>
      {turnsOn && (
        <div className="flex flex-col gap-3 rounded-md border-2 border-dashed border-cream/20 p-3">
          <Switch
            isOn={turnsOn.lights === true}
            onChange={(isOn) =>
              onChange(kept(turnsOn, { lights: isOn || undefined }), 'switch-lights')
            }
          >
            {t('switch.lights')}
          </Switch>
          <Picker<StageSoundId | ''>
            label={t('switch.sound')}
            value={turnsOn.sound ?? ''}
            options={[
              { value: '', label: t('switch.silent') },
              ...STAGE_SOUNDS.map((value) => ({ value, label: t(`sound.${value}`) })),
            ]}
            onPick={(sound) =>
              onChange(kept(turnsOn, { sound: sound || undefined }), 'switch-sound')
            }
          />
        </div>
      )}
    </>
  )
}
