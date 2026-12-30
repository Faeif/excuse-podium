import { assetUrl } from '@ep/assets'
import {
  type ActorVisual,
  DEFAULT_ACTOR_VISUALS,
  CREATED_STORY_LIMITS as LIMITS,
  PIXEL_ARCHETYPES,
  PROP_SLOTS,
  STICKMAN_EYE_STYLES,
  STICKMAN_HAIR,
  STICKMAN_OUTFITS,
} from '@ep/contracts'
import { addCast, freeId, patchCast, removeCast } from '@ep/contracts/story-edit'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActorAvatar } from '../../stage/renderers/ActorAvatar.tsx'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { CastVoice } from './CastVoice.tsx'
import { Labelled } from './Labelled.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { isDrawn } from './library.ts'
import { SandboxCodeEditor } from './SandboxCodeEditor.tsx'
import { chosen, useStudioContext } from './studioContext.ts'

const BLOCKY_FACES = ['classic', 'smug', 'anime', 'visor', 'pixel', 'blank'] as const
const BLOCKY_HATS = ['none', 'tophat', 'cap', 'crown', 'helmet', 'horns', 'headphones'] as const

/** Who is in the story: any of the characters, under any name and visual style (Portrait / 2.5D / Pixel / 3D / Custom Rig). */
export function CastPanel() {
  const studio = useStudioContext()
  const { story, edit, goTo } = studio
  const { t } = useTranslation('studio')
  const [picking, setPicking] = useState<'new' | 'swap' | null>(null)
  const [uploading3d, setUploading3d] = useState(false)
  const [upload3dError, setUpload3dError] = useState<string | null>(null)
  const { member } = chosen(studio)
  const patch = (field: 'name' | 'about' | 'secret', value: string) =>
    edit(patchCast(member.id, { [field]: value }), `${member.id}-${field}`)
  const setVisual = (visual: ActorVisual | undefined) =>
    edit(patchCast(member.id, { visual }), `${member.id}-visual`)
  const visual = member.visual
  const currentKind: ActorVisual['kind'] = visual?.kind ?? 'portrait'
  const rigs = story.rigs ?? []

  return (
    <>
      <ul className="grid grid-cols-4 gap-2">
        {story.cast.map(({ id, name, portrait, visual: itemVisual }) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={id === member.id}
              onClick={() => goTo({ cast: id })}
              className="flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-ink bg-ink-soft hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
            >
              {itemVisual && itemVisual.kind !== 'portrait' ? (
                <div className="aspect-square w-full bg-ink">
                  <ActorAvatar
                    visual={itemVisual}
                    portrait={portrait}
                    alt={name}
                    className="size-full object-contain object-bottom"
                  />
                </div>
              ) : (
                isDrawn(portrait) && (
                  <img
                    src={assetUrl(portrait, 256)}
                    alt=""
                    className="aspect-square w-full bg-cream object-cover object-top"
                  />
                )
              )}
              <span className="w-full truncate p-1 font-display text-caption font-bold">
                {name || t('empty.name')}
              </span>
            </button>
          </li>
        ))}
        {story.cast.length < LIMITS.cast && (
          <li>
            <button
              type="button"
              onClick={() => setPicking('new')}
              className="size-full min-h-24 cursor-pointer rounded-md border-3 border-dashed border-cream/30 font-display text-label font-bold text-cream-dim hover:border-marquee hover:text-marquee focus-visible:outline-3 focus-visible:outline-cream"
            >
              {t('cast.add')}
            </button>
          </li>
        )}
      </ul>
      <Labelled label={t('cast.name')}>
        <Input
          value={member.name}
          maxLength={LIMITS.name}
          onChange={(event) => patch('name', event.target.value)}
        />
      </Labelled>

      {/* Studio Visual Style Selector */}
      <section className="flex flex-col gap-2.5 rounded-card border-2 border-cream/15 bg-ink-soft p-3">
        <div className="flex items-center justify-between gap-2">
          <strong className="font-display text-caption font-black text-marquee">
            {t('visual.heading')}
          </strong>
          {visual && visual.kind !== 'portrait' && (
            <div className="size-14 overflow-hidden rounded-md border border-cream/20 bg-ink">
              <ActorAvatar
                visual={visual}
                portrait={member.portrait}
                alt={member.name}
                className="size-full object-contain object-bottom"
              />
            </div>
          )}
        </div>
        <Choice
          label={t('visual.kind')}
          value={currentKind}
          options={[
            { value: 'portrait', label: t('visual.portrait') },
            { value: 'living-portrait', label: t('visual.livingPortrait') },
            { value: 'stickman-2d', label: t('visual.stickman') },
            { value: 'pixel-2d', label: t('visual.pixel') },
            { value: 'blocky-3d', label: t('visual.blocky') },
            { value: 'custom-2d', label: t('visual.custom') },
            { value: 'model-3d', label: t('visual.model3d') },
          ]}
          onPick={(kind) =>
            setVisual(kind === 'portrait' ? undefined : DEFAULT_ACTOR_VISUALS[kind](rigs[0]?.id))
          }
        />

        {visual?.kind === 'stickman-2d' && (
          <div className="grid grid-cols-2 gap-2">
            <Picker
              label={t('visual.outfit')}
              value={visual.outfit ?? 'none'}
              options={STICKMAN_OUTFITS.map((v) => ({ value: v, label: v }))}
              onPick={(outfit) => setVisual({ ...visual, outfit })}
            />
            <Picker
              label={t('visual.hair')}
              value={visual.hair ?? 'none'}
              options={STICKMAN_HAIR.map((v) => ({ value: v, label: v }))}
              onPick={(hair) => setVisual({ ...visual, hair })}
            />
            <Picker
              label={t('visual.eyes')}
              value={visual.eyeStyle ?? 'cartoon'}
              options={STICKMAN_EYE_STYLES.map((v) => ({ value: v, label: v }))}
              onPick={(eyeStyle) => setVisual({ ...visual, eyeStyle })}
            />
            <Picker
              label={t('visual.prop')}
              value={visual.prop}
              options={PROP_SLOTS.map((v) => ({ value: v, label: v }))}
              onPick={(prop) => setVisual({ ...visual, prop })}
            />
          </div>
        )}

        {visual?.kind === 'pixel-2d' && (
          <div className="grid grid-cols-2 gap-2">
            <Picker
              label={t('visual.archetype')}
              value={visual.archetype}
              options={PIXEL_ARCHETYPES.map((v) => ({ value: v, label: v }))}
              onPick={(archetype) => setVisual({ ...visual, archetype })}
            />
            <Picker
              label={t('visual.prop')}
              value={visual.prop}
              options={PROP_SLOTS.map((v) => ({ value: v, label: v }))}
              onPick={(prop) => setVisual({ ...visual, prop })}
            />
          </div>
        )}

        {visual?.kind === 'blocky-3d' && (
          <div className="grid grid-cols-2 gap-2">
            <Picker
              label={t('visual.face')}
              value={visual.face}
              options={BLOCKY_FACES.map((v) => ({ value: v, label: v }))}
              onPick={(face) => setVisual({ ...visual, face })}
            />
            <Picker
              label={t('visual.hat')}
              value={visual.hat}
              options={BLOCKY_HATS.map((v) => ({ value: v, label: v }))}
              onPick={(hat) => setVisual({ ...visual, hat })}
            />
          </div>
        )}

        {visual?.kind === 'custom-2d' &&
          (rigs.length > 0 ? (
            <Picker
              label={t('visual.rigId')}
              value={visual.rigId}
              options={rigs.map((r) => ({ value: r.id, label: `${r.name} (${r.id})` }))}
              onPick={(rigId) => setVisual({ ...visual, rigId })}
            />
          ) : (
            <p className="text-caption text-cream-dim">{t('visual.noRigs')}</p>
          ))}

        {visual?.kind === 'model-3d' && (
          <div className="flex flex-col gap-2">
            <Labelled label={t('visual.model3dAsset')}>
              <Input
                value={visual.assetId}
                maxLength={120}
                placeholder="cas.glb.a1b2c3..."
                onChange={(e) => setVisual({ ...visual, assetId: e.target.value })}
              />
            </Labelled>
            <label className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-pill border-2 border-dashed border-marquee/60 bg-ink px-3 py-1.5 font-display text-caption font-bold text-marquee hover:border-marquee">
              <input
                type="file"
                accept=".glb,.vrm,model/gltf-binary"
                disabled={uploading3d}
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setUploading3d(true)
                  setUpload3dError(null)
                  try {
                    const ext = file.name.toLowerCase().endsWith('.vrm') ? 'vrm' : 'glb'
                    const res = await fetch('/api/assets/upload', {
                      method: 'POST',
                      credentials: 'include',
                      headers: { 'X-Asset-Kind': ext },
                      body: await file.arrayBuffer(),
                    })
                    const json = (await res.json()) as {
                      assetId?: string
                      kind?: 'glb' | 'vrm'
                      message?: string
                    }
                    if (!res.ok || !json.assetId) {
                      setUpload3dError(json.message ?? `HTTP ${res.status}`)
                      return
                    }
                    setVisual({
                      ...visual,
                      assetId: json.assetId,
                      format: json.kind === 'vrm' ? 'vrm' : 'glb',
                    })
                  } catch {
                    setUpload3dError('Upload failed')
                  } finally {
                    setUploading3d(false)
                  }
                }}
              />
              {uploading3d ? t('visual.model3dUploading') : t('visual.model3dUpload')}
            </label>
            {upload3dError && (
              <p role="alert" className="text-caption text-onair">
                {upload3dError}
              </p>
            )}
          </div>
        )}
      </section>

      <CastVoice key={member.id} />
      <Labelled label={t('cast.about')}>
        <TextArea
          rows={3}
          value={member.about}
          maxLength={LIMITS.about}
          placeholder={t('cast.aboutHint')}
          onChange={(event) => patch('about', event.target.value.replaceAll('\n', ' '))}
        />
      </Labelled>
      <Labelled label={t('cast.secret')}>
        <TextArea
          rows={2}
          value={member.secret ?? ''}
          maxLength={LIMITS.about}
          placeholder={t('cast.secretHint')}
          onChange={(event) => patch('secret', event.target.value.replaceAll('\n', ' '))}
        />
      </Labelled>
      <footer className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => setPicking('swap')}>
          {t('cast.swap')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={story.cast.length === 1}
          onClick={() => edit(removeCast(member.id))}
        >
          {t('cast.remove')}
        </Button>
      </footer>
      <SandboxCodeEditor />
      {picking && (
        <LibraryPicker
          kind="character"
          value={picking === 'swap' ? member.portrait : undefined}
          onClose={() => setPicking(null)}
          onPick={(portrait, name) => {
            if (picking === 'swap') return edit(patchCast(member.id, { portrait }))
            const id = freeId(story, 'cast')
            edit(addCast(portrait, name))
            goTo({ cast: id })
          }}
        />
      )}
    </>
  )
}
