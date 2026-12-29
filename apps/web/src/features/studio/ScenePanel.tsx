import { CREATED_STORY_LIMITS as LIMITS } from '@ep/contracts'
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
import { Switch } from '../../ui/Switch.tsx'
import { AskEditor } from './AskEditor.tsx'
import { DealsEditor } from './DealsEditor.tsx'
import { Labelled } from './Labelled.tsx'
import { LinesEditor } from './LinesEditor.tsx'
import { NextPicker } from './OutcomeEditor.tsx'
import { chosen, useStudioContext } from './studioContext.ts'
import { ThingsEditor } from './ThingsEditor.tsx'
import { WalkEditor } from './WalkEditor.tsx'

/** One scene: where it is, what is said, and what happens after that. */
export function ScenePanel() {
  const studio = useStudioContext()
  const { story, edit, goTo } = studio
  const { t } = useTranslation('studio')
  const { scene, line } = chosen(studio)
  const { id, after } = scene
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
      <Choice
        label={t('scene.after')}
        value={after.kind === 'go' ? 'go' : 'ask'}
        options={[
          { value: 'go', label: t('scene.goesOn') },
          { value: 'ask', label: t('scene.asks') },
        ]}
        onPick={(kind) => edit(setAsks(id, kind === 'ask', t('scene.defaultPrompt')))}
      />
      {after.kind === 'go' ? (
        <NextPicker
          scene={id}
          value={after.next}
          onPick={(next) => edit(patchScene(id, { after: { kind: 'go', next } }))}
        />
      ) : after.kind === 'ask' ? (
        <>
          <AskEditor scene={id} ask={after} />
          <DealsEditor scene={scene} />
          <WalkEditor scene={scene} />
        </>
      ) : (
        <div className="rounded-card border-2 border-marquee/40 bg-ink/60 p-3 text-small text-cream-dim">
          <strong className="block font-display text-cream uppercase">{after.kind}</strong>
          <span>{after.prompt}</span>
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
