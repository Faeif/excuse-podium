import {
  type CreatedScene,
  FINISH,
  CREATED_STORY_LIMITS as LIMITS,
  STAGE_3D_PRESETS,
  type StageVisual,
} from '@ep/contracts'
import {
  addSceneAfter,
  copyScene,
  freeId,
  patchScene,
  removeScene,
  setAsks,
  setDark,
} from '@ep/contracts/story-edit'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { Switch } from '../../ui/Switch.tsx'
import { AskEditor } from './AskEditor.tsx'
import { DealsEditor } from './DealsEditor.tsx'
import { Labelled } from './Labelled.tsx'
import { LinesEditor } from './LinesEditor.tsx'
import { NextPicker } from './OutcomeEditor.tsx'
import { chosen, useStudioContext } from './studioContext.ts'
import { ThingsEditor } from './ThingsEditor.tsx'
import { WalkEditor } from './WalkEditor.tsx'

const STAGE_LIGHTING = ['day', 'sunset', 'noir', 'neon', 'horror'] as const
const STAGE_CAMERAS = ['wide', 'dramatic-low', 'over-shoulder', 'orbit-slow'] as const
type AfterKind = CreatedScene['after']['kind']

/** One scene: where it is, what is said, its 2.5D/3D/Stage-2D world, and what challenge follows. */
export function ScenePanel() {
  const studio = useStudioContext()
  const { story, edit, goTo } = studio
  const { t } = useTranslation('studio')
  const { scene, line } = chosen(studio)
  const { id, after } = scene
  const stageVisual = scene.stageVisual
  const stageKind: StageVisual['kind'] = stageVisual?.kind ?? 'backdrop'
  const codeIds = [
    ...(story.rigs ?? []).map((r) => ({ value: r.id, label: `Rig: ${r.name} (${r.id})` })),
    ...(story.effects ?? []).map((e) => ({ value: e.id, label: `Effect: ${e.name} (${e.id})` })),
  ]
  const minigames = (story.widgets ?? []).filter((w) => w.kind === 'minigame')

  const addScene = () => {
    const next = freeId(story, 'scene')
    edit(addSceneAfter(id, next, ''))
    goTo({ scene: next, line: 0 })
  }
  const addCopy = () => {
    const next = freeId(story, 'scene')
    edit(copyScene(id, next))
    goTo({ scene: next, line: 0 })
  }

  const setStageKind = (kind: StageVisual['kind']) => {
    if (kind === 'backdrop') {
      edit(patchScene(id, { stageVisual: undefined }))
      return
    }
    if (kind === 'stage-3d') {
      edit(
        patchScene(id, {
          stageVisual: {
            kind: 'stage-3d',
            preset: 'donut-street',
            lighting: 'day',
            camera: 'wide',
            fog: 0.2,
          },
        }),
      )
      return
    }
    edit(
      patchScene(id, {
        stageVisual: { kind: 'stage-2d', effectId: codeIds[0]?.value ?? 'rig-1' },
      }),
    )
  }

  const switchAfterKind = (kind: AfterKind) => {
    if (kind === after.kind) return
    if (kind === 'go') {
      edit(setAsks(id, false, t('scene.defaultPrompt')))
      return
    }
    if (kind === 'ask') {
      edit(setAsks(id, true, t('scene.defaultPrompt')))
      return
    }
    if (kind === 'input') {
      edit(
        patchScene(id, {
          after: {
            kind: 'input',
            prompt: t('scene.defaultPrompt'),
            caseSensitive: false,
            accepted: ['1234'],
            maxTries: 3,
            correct: { next: FINISH },
            wrong: { next: FINISH },
          },
        }),
      )
      return
    }
    if (kind === 'slider') {
      edit(
        patchScene(id, {
          after: {
            kind: 'slider',
            prompt: t('scene.defaultPrompt'),
            min: 0,
            max: 100,
            step: 5,
            unit: '%',
            ranges: [
              { min: 0, max: 49, outcome: { next: FINISH } },
              { min: 50, max: 100, outcome: { next: FINISH } },
            ],
          },
        }),
      )
      return
    }
    if (kind === 'evidence') {
      const firstItem = story.items?.[0]?.id ?? 'clue-1'
      edit(
        patchScene(id, {
          after: {
            kind: 'evidence',
            prompt: t('scene.defaultPrompt'),
            matches: [{ itemId: firstItem, outcome: { next: FINISH } }],
            wrong: { next: FINISH },
          },
        }),
      )
      return
    }
    edit(
      patchScene(id, {
        after: {
          kind: 'minigame',
          prompt: t('scene.defaultPrompt'),
          widgetId: minigames[0]?.id ?? 'widget-1',
          timerSec: 15,
          outcomes: { win: { next: FINISH }, lose: { next: FINISH } },
        },
      }),
    )
  }

  return (
    <>
      <Labelled label={t('scene.name')}>
        <Input
          value={scene.name}
          maxLength={LIMITS.sceneName}
          placeholder={t('scene.nameHint')}
          onChange={(event) => edit(patchScene(id, { name: event.target.value }), `${id}-name`)}
        />
      </Labelled>

      {/* Studio World Stage Picker */}
      <section className="flex flex-col gap-2.5 rounded-card border-2 border-cream/15 bg-ink-soft p-3">
        <strong className="font-display text-caption font-black text-marquee">
          {t('world.heading')}
        </strong>
        <Choice
          label={t('world.kind')}
          value={stageKind}
          options={[
            { value: 'backdrop', label: t('world.backdrop') },
            { value: 'stage-3d', label: t('world.stage3d') },
            { value: 'stage-2d', label: t('world.stage2d') },
          ]}
          onPick={setStageKind}
        />
        {stageVisual?.kind === 'stage-3d' && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Picker
              label={t('world.preset')}
              value={stageVisual.preset}
              options={STAGE_3D_PRESETS.map((v) => ({ value: v, label: v }))}
              onPick={(preset) => edit(patchScene(id, { stageVisual: { ...stageVisual, preset } }))}
            />
            <Picker
              label={t('world.lighting')}
              value={stageVisual.lighting}
              options={STAGE_LIGHTING.map((v) => ({ value: v, label: v }))}
              onPick={(lighting) =>
                edit(patchScene(id, { stageVisual: { ...stageVisual, lighting } }))
              }
            />
            <Picker
              label={t('world.camera')}
              value={stageVisual.camera}
              options={STAGE_CAMERAS.map((v) => ({ value: v, label: v }))}
              onPick={(camera) => edit(patchScene(id, { stageVisual: { ...stageVisual, camera } }))}
            />
          </div>
        )}
        {stageVisual?.kind === 'stage-2d' &&
          (codeIds.length > 0 ? (
            <Picker
              label={t('world.effectId')}
              value={stageVisual.effectId}
              options={codeIds}
              onPick={(effectId) =>
                edit(patchScene(id, { stageVisual: { kind: 'stage-2d', effectId } }))
              }
            />
          ) : (
            <Input
              value={stageVisual.effectId}
              maxLength={40}
              onChange={(e) =>
                edit(
                  patchScene(id, { stageVisual: { kind: 'stage-2d', effectId: e.target.value } }),
                )
              }
            />
          ))}
      </section>

      <LinesEditor
        lines={scene.lines}
        field={id}
        min={1}
        current={line}
        onFocus={(index) => goTo({ line: index })}
        onDirect={(index) => goTo({ line: index, directing: 'effects' })}
        onChange={(lines, field) => edit(patchScene(id, { lines }), field)}
      />
      <ThingsEditor scene={scene} />
      <Switch isOn={scene.dark === true} onChange={(isOn) => edit(setDark(id, isOn))}>
        <strong className="block font-display text-label">{t('scene.dark')}</strong>
        <span className="text-small text-cream-dim">{t('scene.darkHint')}</span>
      </Switch>

      {/* Open Challenge Switcher (All 6 interaction modes) */}
      <Picker
        label={t('challenge.kind')}
        value={after.kind}
        options={[
          { value: 'go', label: t('challenge.go') },
          { value: 'ask', label: t('challenge.ask') },
          { value: 'input', label: t('challenge.input') },
          { value: 'slider', label: t('challenge.slider') },
          { value: 'evidence', label: t('challenge.evidence') },
          { value: 'minigame', label: t('challenge.minigame') },
        ]}
        onPick={switchAfterKind}
      />

      {after.kind === 'go' && (
        <NextPicker
          scene={id}
          value={after.next}
          onPick={(next) => edit(patchScene(id, { after: { kind: 'go', next } }))}
        />
      )}
      {after.kind === 'ask' && (
        <>
          <AskEditor scene={id} ask={after} />
          <DealsEditor scene={scene} />
          <WalkEditor scene={scene} />
        </>
      )}
      {after.kind === 'input' && (
        <div className="flex flex-col gap-2.5 rounded-card border-2 border-marquee/40 bg-ink-soft p-3">
          <Labelled label={t('challenge.prompt')}>
            <Input
              value={after.prompt}
              maxLength={LIMITS.say}
              onChange={(e) =>
                edit(patchScene(id, { after: { ...after, prompt: e.target.value } }), `${id}-ip`)
              }
            />
          </Labelled>
          <Labelled label={t('challenge.accepted')}>
            <Input
              value={after.accepted.join(', ')}
              onChange={(e) => {
                const list = e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .slice(0, 12)
                if (list.length > 0) {
                  edit(patchScene(id, { after: { ...after, accepted: list } }), `${id}-ia`)
                }
              }}
            />
          </Labelled>
          <Labelled label={t('challenge.hint')}>
            <Input
              value={after.hint ?? ''}
              maxLength={120}
              onChange={(e) =>
                edit(
                  patchScene(id, {
                    after: { ...after, hint: e.target.value || undefined },
                  }),
                  `${id}-ih`,
                )
              }
            />
          </Labelled>
          <div className="grid grid-cols-2 gap-2">
            <Labelled label={t('challenge.onWin')}>
              <NextPicker
                scene={id}
                value={after.correct.next}
                onPick={(next) =>
                  edit(patchScene(id, { after: { ...after, correct: { ...after.correct, next } } }))
                }
              />
            </Labelled>
            <Labelled label={t('challenge.onLose')}>
              <NextPicker
                scene={id}
                value={after.wrong.next}
                onPick={(next) =>
                  edit(patchScene(id, { after: { ...after, wrong: { ...after.wrong, next } } }))
                }
              />
            </Labelled>
          </div>
        </div>
      )}
      {after.kind === 'slider' && (
        <div className="flex flex-col gap-2.5 rounded-card border-2 border-marquee/40 bg-ink-soft p-3">
          <Labelled label={t('challenge.prompt')}>
            <Input
              value={after.prompt}
              maxLength={LIMITS.say}
              onChange={(e) =>
                edit(patchScene(id, { after: { ...after, prompt: e.target.value } }), `${id}-sp`)
              }
            />
          </Labelled>
          <div className="grid grid-cols-3 gap-2">
            <Labelled label={t('challenge.min')}>
              <Input
                type="number"
                value={String(after.min)}
                onChange={(e) =>
                  edit(patchScene(id, { after: { ...after, min: Number(e.target.value) || 0 } }))
                }
              />
            </Labelled>
            <Labelled label={t('challenge.max')}>
              <Input
                type="number"
                value={String(after.max)}
                onChange={(e) =>
                  edit(patchScene(id, { after: { ...after, max: Number(e.target.value) || 100 } }))
                }
              />
            </Labelled>
            <Labelled label={t('challenge.unit')}>
              <Input
                value={after.unit ?? ''}
                maxLength={16}
                onChange={(e) =>
                  edit(patchScene(id, { after: { ...after, unit: e.target.value || undefined } }))
                }
              />
            </Labelled>
          </div>
        </div>
      )}
      {after.kind === 'minigame' && (
        <div className="flex flex-col gap-2.5 rounded-card border-2 border-marquee/40 bg-ink-soft p-3">
          <Labelled label={t('challenge.prompt')}>
            <Input
              value={after.prompt}
              maxLength={LIMITS.say}
              onChange={(e) =>
                edit(patchScene(id, { after: { ...after, prompt: e.target.value } }), `${id}-mp`)
              }
            />
          </Labelled>
          {minigames.length > 0 ? (
            <Picker
              label={t('challenge.widget')}
              value={after.widgetId}
              options={minigames.map((w) => ({ value: w.id, label: `${w.name} (${w.id})` }))}
              onPick={(widgetId) => edit(patchScene(id, { after: { ...after, widgetId } }))}
            />
          ) : (
            <Labelled label={t('challenge.widget')}>
              <Input
                value={after.widgetId}
                maxLength={40}
                onChange={(e) =>
                  edit(patchScene(id, { after: { ...after, widgetId: e.target.value } }))
                }
              />
            </Labelled>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Labelled label={t('challenge.onWin')}>
              <NextPicker
                scene={id}
                value={after.outcomes.win.next}
                onPick={(next) =>
                  edit(
                    patchScene(id, {
                      after: {
                        ...after,
                        outcomes: { ...after.outcomes, win: { ...after.outcomes.win, next } },
                      },
                    }),
                  )
                }
              />
            </Labelled>
            <Labelled label={t('challenge.onLose')}>
              <NextPicker
                scene={id}
                value={after.outcomes.lose.next}
                onPick={(next) =>
                  edit(
                    patchScene(id, {
                      after: {
                        ...after,
                        outcomes: { ...after.outcomes, lose: { ...after.outcomes.lose, next } },
                      },
                    }),
                  )
                }
              />
            </Labelled>
          </div>
        </div>
      )}
      {after.kind === 'evidence' && (
        <div className="flex flex-col gap-2 rounded-card border-2 border-marquee/40 bg-ink-soft p-3 text-small text-cream-dim">
          <Labelled label={t('challenge.prompt')}>
            <Input
              value={after.prompt}
              maxLength={LIMITS.say}
              onChange={(e) =>
                edit(patchScene(id, { after: { ...after, prompt: e.target.value } }), `${id}-ep`)
              }
            />
          </Labelled>
        </div>
      )}

      <footer className="flex flex-wrap gap-2 border-t-2 border-cream/10 pt-4">
        <Button size="sm" disabled={story.scenes.length >= LIMITS.scenes} onClick={addScene}>
          {t('scene.add')}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={story.scenes.length >= LIMITS.scenes}
          onClick={addCopy}
        >
          {t('scene.copy')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={story.scenes.length === 1}
          onClick={() => edit(removeScene(id))}
        >
          {t('scene.remove')}
        </Button>
      </footer>
    </>
  )
}
