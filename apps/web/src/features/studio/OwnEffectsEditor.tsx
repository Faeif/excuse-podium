import {
  type NewEffect,
  OWN_EFFECT_LIMITS,
  type OwnEffect,
  STAGING_LIMITS,
  type Staging,
} from '@ep/contracts'
import { freeId, patchEffect, removeEffect } from '@ep/contracts/story-edit'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Slider } from '../../ui/Slider.tsx'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { addEffect, ownIn, removeKeptEffect } from '../library/libraryApi.ts'
import { Fold } from '../story-chat/Fold.tsx'
import { IconButton } from './LinesEditor.tsx'
import { OwnList } from './OwnList.tsx'
import { STARTER_EFFECT } from './starterEffect.ts'
import { useStudioContext } from './studioContext.ts'
import { ToggleRow } from './ToggleRow.tsx'

type Playing = NonNullable<Staging['own']>

interface OwnEffectsEditorProps {
  playing: Playing
  onChange: (own: Playing | undefined, field?: string) => void
}

/** Effects made for this story alone: written by the AI or by hand, and turned with their knobs. */
export function OwnEffectsEditor({ playing, onChange }: OwnEffectsEditorProps) {
  const { t } = useTranslation('studio')
  const { story, edit, goTo, library } = useStudioContext()
  const effects = story.effects ?? []
  const kept = ownIn(library.state).effects
  const isFull = effects.length >= OWN_EFFECT_LIMITS.effects
  const ids = playing.map(({ id }) => id)
  const toggle = (id: string) => {
    const next = ids.includes(id) ? playing.filter((own) => own.id !== id) : [...playing, { id }]
    onChange(next.length > 0 ? next : undefined)
  }
  const add = ({ name, code, knobs }: NewEffect) => {
    const effect = { id: freeId(story, 'effect'), name, code, knobs }
    edit((now) => ({ ...now, effects: [...(now.effects ?? []), effect] }))
  }
  const forget = async (id: string) => {
    await removeKeptEffect(id).catch(() => null)
    await library.refresh()
  }
  return (
    <section aria-labelledby="own-effects" className="flex flex-col gap-2">
      <h3 id="own-effects" className="font-display text-caption font-bold text-cream-dim">
        {t('ownEffect.title')}
      </h3>
      {effects.length === 0 && <p className="text-small text-cream-dim">{t('ownEffect.none')}</p>}
      {effects.length > 0 && (
        <ToggleRow
          label={t('ownEffect.plays')}
          on={ids}
          isFull={playing.length >= STAGING_LIMITS.own}
          options={effects.map(({ id, name }) => ({ value: id, label: name }))}
          onToggle={toggle}
        />
      )}
      <ul className="flex flex-col gap-2">
        {effects.map((effect) => (
          <EffectCard
            key={effect.id}
            effect={effect}
            at={playing.find(({ id }) => id === effect.id)?.at ?? 0}
            isPlaying={ids.includes(effect.id)}
            onStart={(at) =>
              onChange(
                playing.map((own) => (own.id === effect.id ? { id: own.id, at } : own)),
                `own-${effect.id}`,
              )
            }
          />
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => goTo({ tab: 'chat' })}>
          {t('ownEffect.askAi')}
        </Button>
        {!isFull && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => add({ ...STARTER_EFFECT, name: t('ownEffect.newName') })}
          >
            {t('ownEffect.write')}
          </Button>
        )}
      </div>
      {kept.length > 0 && (
        <OwnList
          label={t('ownEffect.kept')}
          items={kept}
          isFull={isFull}
          onPick={add}
          onRemove={(id) => void forget(id)}
        />
      )}
    </section>
  )
}

interface EffectCardProps {
  effect: OwnEffect
  at: number
  isPlaying: boolean
  onStart: (at: number) => void
}

function EffectCard({ effect, at, isPlaying, onStart }: EffectCardProps) {
  const { t } = useTranslation('studio')
  const { edit, brokenEffects, library } = useStudioContext()
  const [isOpen, setOpen] = useState(false)
  const { id, name, knobs } = effect
  const why = brokenEffects[id]
  const turn = (knob: string, value: number) =>
    edit(
      patchEffect(id, { knobs: knobs.map((one) => (one.id === knob ? { ...one, value } : one)) }),
      `effect-${id}-${knob}`,
    )
  return (
    <li className="flex flex-col gap-2 rounded-md border-2 border-cream/15 bg-ink-soft p-2 pl-3">
      <div className="flex items-center gap-2">
        <Input
          aria-label={t('ownEffect.name')}
          value={name}
          maxLength={40}
          onChange={({ target }) =>
            target.value.trim() &&
            edit(patchEffect(id, { name: target.value }), `effect-${id}-name`)
          }
        />
        <IconButton label={t('ownEffect.remove', { name })} onClick={() => edit(removeEffect(id))}>
          ✕
        </IconButton>
      </div>
      {why && isPlaying && (
        <p role="alert" className="text-small text-marquee">
          {t('ownEffect.broken')} <span lang="en">{why}</span>
        </p>
      )}
      {isPlaying && (
        <Slider
          label={t('direct.starts')}
          value={Math.round(at * 100)}
          step={5}
          text={t('direct.atPercent', { percent: Math.round(at * 100) })}
          onChange={(next) => onStart(next / 100)}
        />
      )}
      {isPlaying &&
        knobs.map(({ id: knob, label, min, max, value }) => (
          <Slider
            key={knob}
            label={label}
            value={value}
            min={min}
            max={max}
            step={stepOf(max - min)}
            onChange={(next) => turn(knob, Math.min(max, Math.max(min, next)))}
          />
        ))}
      {library.state !== 'signed-out' && (
        <KeepButton key={JSON.stringify(effect)} effect={effect} />
      )}
      <Fold title={t('ownEffect.code')} isOpen={isOpen} onToggle={() => setOpen(!isOpen)}>
        <CodeEditor key={effect.code} effect={effect} />
      </Fold>
    </li>
  )
}

/** Fine enough for a share between 0 and 1, and whole numbers for everything larger. */
const stepOf = (range: number) => (range > 10 ? 1 : range > 1 ? 0.1 : 0.05)

/** Half-written code would only stop the effect, so it is used when its writer says so. */
function CodeEditor({ effect }: { effect: OwnEffect }) {
  const { t } = useTranslation('studio')
  const { edit, spot, goTo } = useStudioContext()
  const [code, setCode] = useState(effect.code)
  const use = () => {
    edit(patchEffect(effect.id, { code }))
    goTo({ replay: spot.replay + 1 })
  }
  return (
    <div className="flex flex-col gap-2">
      <TextArea
        aria-label={t('ownEffect.code')}
        value={code}
        rows={12}
        maxLength={OWN_EFFECT_LIMITS.code}
        spellCheck={false}
        autoCapitalize="off"
        className="font-mono text-small"
        onChange={({ target }) => setCode(target.value)}
      />
      <p className="text-small text-cream-dim">{t('ownEffect.codeHint')}</p>
      <Button
        size="sm"
        variant="secondary"
        disabled={!code.trim() || code === effect.code}
        onClick={use}
        className="self-start"
      >
        {t('ownEffect.use')}
      </Button>
    </div>
  )
}

/** For other stories. A changed effect can be kept again, next to the one from before. */
function KeepButton({ effect: { id: _, ...effect } }: { effect: OwnEffect }) {
  const { t } = useTranslation('studio')
  const { library } = useStudioContext()
  const [state, setState] = useState<'no' | 'saving' | 'kept' | 'full' | 'failed'>('no')
  const key = useRef(crypto.randomUUID())
  const keep = async () => {
    setState('saving')
    try {
      await addEffect(effect, key.current)
      setState('kept')
      await library.refresh()
    } catch (error) {
      setState(error instanceof SaveRejected && error.status === 409 ? 'full' : 'failed')
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="ghost"
        disabled={state === 'saving' || state === 'kept'}
        onClick={() => void keep()}
      >
        {t(state === 'kept' ? 'ownEffect.isKept' : 'ownEffect.keep')}
      </Button>
      {(state === 'full' || state === 'failed') && (
        <p role="alert" className="text-caption text-marquee">
          {t(`ownEffect.keep_${state}`)}
        </p>
      )}
    </div>
  )
}
