import { thingDefaults } from '@ep/assets'
import {
  type CreatedScene,
  canExamine,
  FINISH,
  type Hidden,
  ITEM_LIMITS,
  type StoryThing,
  THING_ACTS,
  THING_LIMITS,
  type ThingAct,
} from '@ep/contracts'
import { freeId, putThing, removeThing } from '@ep/contracts/story-edit'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ItemPicture } from '../../stage/ThingPicture.tsx'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { ItemFieldsForm, kept } from './ItemFields.tsx'
import { ItemPicker, ownableIn } from './ItemPicker.tsx'
import { Labelled } from './Labelled.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { useStudioContext } from './studioContext.ts'
import { DoorEditor, SwitchEditor } from './ThingJobs.tsx'

/** New things land on the floor, each a little beside the last. */
const landing = (count: number) => ({ x: 30 + ((count * 13) % 45), y: 84 })

/** Everything that lies in the scene, and what players find out about it. */
export function ThingsEditor({ scene }: { scene: CreatedScene }) {
  const { story, edit, goTo, spot } = useStudioContext()
  const { t } = useTranslation('studio')
  const [isPicking, setPicking] = useState(false)
  const { things = [] } = scene
  const chosen = things.find(({ id }) => id === spot.thing)
  const add = (asset: string, name: string) => {
    const id = freeId(story, 'thing')
    const { leads, ...job } = thingDefaults(asset)
    const place = { id, name, asset, ...landing(things.length), ...job }
    edit(putThing(scene.id, leads ? { ...place, door: { to: FINISH } } : place))
    goTo({ thing: id })
  }
  return (
    <section aria-label={t('thing.heading')} className="flex flex-col gap-3">
      <div>
        <h3 className="font-display text-label font-bold">{t('thing.heading')}</h3>
        <p className="text-small text-cream-dim">{t('thing.hint')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {things.map((thing) => (
          <button
            key={thing.id}
            type="button"
            aria-pressed={thing.id === chosen?.id}
            onClick={() => goTo({ thing: thing.id === chosen?.id ? '' : thing.id })}
            className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-md border-2 border-cream/20 bg-ink px-2 py-1 font-display text-caption font-bold hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
          >
            <ItemPicture asset={thing.asset} className="h-8 w-10 shrink-0" />
            <span className="truncate">{thing.name || t('empty.name')}</span>
            {(thing.note || thing.phone || thing.hidden) && (
              <span role="img" aria-label={t('thing.canRead')}>
                🔍
              </span>
            )}
          </button>
        ))}
        <Button
          size="sm"
          variant="secondary"
          disabled={things.length >= THING_LIMITS.inScene}
          onClick={() => setPicking(true)}
        >
          {t('thing.add')}
        </Button>
      </div>
      {chosen && <ThingForm key={chosen.id} scene={scene.id} thing={chosen} />}
      {isPicking && <LibraryPicker kind="thing" onPick={add} onClose={() => setPicking(false)} />}
    </section>
  )
}

type Change = { [Key in keyof StoryThing]?: StoryThing[Key] | undefined }

function ThingForm({ scene, thing }: { scene: string; thing: StoryThing }) {
  const { story, edit, goTo } = useStudioContext()
  const { t } = useTranslation('studio')
  const set = (change: Change, field: string) =>
    edit(putThing(scene, kept(thing, change)), `${thing.id}-${field}`)
  return (
    <div className="flex flex-col gap-3 rounded-md border-2 border-cream/15 p-3">
      <ItemFieldsForm item={thing} onChange={set} />
      <HiddenEditor hidden={thing.hidden} onChange={(hidden, field) => set({ hidden }, field)} />
      <DoorEditor
        scene={scene}
        door={thing.door}
        onChange={(door, field) => set({ door }, field)}
      />
      <SwitchEditor
        turnsOn={thing.turnsOn}
        onChange={(turnsOn, field) => set({ turnsOn }, field)}
      />
      {story.helper && canExamine(thing) && (
        <Labelled label={t('thing.tip')}>
          <Input
            value={thing.tip ?? ''}
            maxLength={ITEM_LIMITS.hint}
            placeholder={t('thing.tipExample')}
            onChange={({ target }) => set({ tip: target.value || undefined }, 'tip')}
          />
        </Labelled>
      )}
      <Slider
        label={t('thing.size')}
        value={Math.round(thing.size)}
        min={THING_LIMITS.minSize}
        max={THING_LIMITS.maxSize}
        onChange={(size) => set({ size }, 'size')}
      />
      <Slider
        label={t('thing.turn')}
        value={Math.round(thing.turn ?? 0)}
        min={-180}
        max={180}
        text={`${Math.round(thing.turn ?? 0)}°`}
        onChange={(turn) => set({ turn: turn || undefined }, 'turn')}
      />
      {canExamine(thing) && (
        <Choice<ThingAct | ''>
          label={t('thing.act')}
          value={thing.act ?? ''}
          options={[
            { value: '', label: t('thing.anyAct') },
            ...THING_ACTS.map((value) => ({ value, label: t(`act.${value}`) })),
          ]}
          onPick={(act) => set({ act: act || undefined }, 'act')}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          aria-pressed={thing.flip === true}
          onClick={() => set({ flip: thing.flip ? undefined : true }, 'flip')}
        >
          {t('thing.flip')}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          aria-pressed={!thing.flat}
          onClick={() => set({ flat: thing.flat ? undefined : true }, 'flat')}
        >
          {t(thing.flat ? 'thing.noShadow' : 'thing.shadow')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            edit(removeThing(thing.id))
            goTo({ thing: '' })
          }}
        >
          {t('thing.remove')}
        </Button>
      </div>
    </div>
  )
}

type Lock = 'look' | 'tool' | 'code'
const lockOf = ({ with: tool, code }: Hidden): Lock => {
  if (code !== undefined) return 'code'
  return tool ? 'tool' : 'look'
}
const FIRST_CODE = '1234'

/** Something inside or on it that only comes out with a second look, a tool or a code. */
function HiddenEditor({
  hidden,
  onChange,
}: {
  hidden: Hidden | undefined
  onChange: (hidden: Hidden | undefined, field: string) => void
}) {
  const { story, goTo } = useStudioContext()
  const { t } = useTranslation('studio')
  if (!story.items?.length) {
    return (
      <Button size="sm" variant="ghost" onClick={() => goTo({ tab: 'items' })}>
        {t('hidden.needsItem')}
      </Button>
    )
  }
  const keys = ownableIn(story)
  const lock = hidden && lockOf(hidden)
  const setLock = (next: Lock) => {
    if (!hidden) return
    const { with: _, code: __, ...rest } = hidden
    const key = keys.find(({ tool }) => tool) ?? keys[0]
    onChange(
      {
        ...rest,
        ...(next === 'code' && { code: FIRST_CODE }),
        ...(next === 'tool' && key && { with: key.id }),
      },
      'lock',
    )
  }
  return (
    <div className="flex flex-col gap-3 rounded-md border-2 border-dashed border-cream/20 p-3">
      <ItemPicker
        only="items"
        label={t('hidden.gives')}
        none={t('hidden.nothing')}
        value={hidden?.gives}
        onPick={(gives) => onChange(gives ? { ...hidden, gives } : undefined, 'gives')}
      />
      {hidden && (
        <>
          <Choice
            label={t('hidden.lock')}
            value={lock ?? 'look'}
            options={(['look', 'tool', 'code'] as const).map((value) => ({
              value,
              label: t(`hidden.by.${value}`),
            }))}
            onPick={setLock}
          />
          {lock === 'tool' && (
            <ItemPicker
              label={t('hidden.with')}
              none={t('hidden.by.look')}
              value={hidden.with}
              onPick={(key) => onChange(kept(hidden, { with: key }), 'with')}
            />
          )}
          {lock === 'code' && (
            <CodeField
              code={hidden.code ?? ''}
              onChange={(code) => onChange({ ...hidden, code }, 'code')}
            />
          )}
          <Labelled label={t('hidden.hint')}>
            <Input
              value={hidden.hint ?? ''}
              maxLength={ITEM_LIMITS.hint}
              placeholder={t('hidden.hintExample')}
              onChange={({ target }) =>
                onChange(kept(hidden, { hint: target.value || undefined }), 'hint')
              }
            />
          </Labelled>
        </>
      )}
    </div>
  )
}

/** Only four digits are a code, so anything shorter waits here until it is finished. */
function CodeField({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  const { t } = useTranslation('studio')
  const [typed, setTyped] = useState(code)
  return (
    <Labelled label={t('hidden.code')}>
      <Input
        inputMode="numeric"
        value={typed}
        maxLength={4}
        onBlur={() => setTyped(code)}
        onChange={({ target }) => {
          const next = target.value.replaceAll(/\D/g, '')
          setTyped(next)
          if (next.length === 4) onChange(next)
        }}
      />
    </Labelled>
  )
}
