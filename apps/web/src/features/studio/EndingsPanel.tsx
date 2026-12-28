import { type CreatedEnding, CREATED_STORY_LIMITS as LIMITS } from '@ep/contracts'
import { addEnding, freeId, patchEnding, removeEnding, setEndings } from '@ep/contracts/story-edit'
import { Reorder, useDragControls } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ThingPicture } from '../../stage/ThingPicture.tsx'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { ConditionEditor } from './ConditionEditor.tsx'
import { Labelled } from './Labelled.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { LinesEditor } from './LinesEditor.tsx'
import { chosen, useStudioContext } from './studioContext.ts'

const TONES = ['good', 'funny', 'bad', 'secret'] as const

/** Endings are tried from the top, and the first one that fits is what happens. */
export function EndingsPanel() {
  const studio = useStudioContext()
  const { story, edit, goTo } = studio
  const { t } = useTranslation('studio')
  const { ending } = chosen(studio)
  const { endings } = story
  const move = (id: string, step: number) => {
    const from = endings.findIndex((other) => other.id === id)
    const to = from + step
    if (to < 0 || to >= endings.length) return
    const moved = [...endings]
    moved.splice(to, 0, ...moved.splice(from, 1))
    edit(setEndings(moved))
  }
  return (
    <>
      <p className="text-small text-cream-dim">{t('ending.hint')}</p>
      <Reorder.Group
        axis="y"
        values={endings.map(({ id }) => id)}
        onReorder={(ids: string[]) =>
          edit(
            setEndings(ids.flatMap((id) => endings.find((other) => other.id === id) ?? [])),
            'endings-order',
          )
        }
        className="flex flex-col gap-2"
      >
        {endings.map((other, index) => (
          <EndingRow
            key={other.id}
            ending={other}
            isLast={index === endings.length - 1}
            isChosen={other.id === ending.id}
            onChoose={() => goTo({ ending: other.id })}
            onMove={(step) => move(other.id, step)}
          />
        ))}
      </Reorder.Group>
      <Button
        size="sm"
        variant="secondary"
        disabled={endings.length >= LIMITS.endings}
        onClick={() => {
          const id = freeId(story, 'ending')
          edit(addEnding)
          goTo({ ending: id })
        }}
      >
        {t('ending.add')}
      </Button>
      <EndingEditor ending={ending} isLast={ending.id === endings.at(-1)?.id} />
    </>
  )
}

interface EndingRowProps {
  ending: CreatedEnding
  isLast: boolean
  isChosen: boolean
  onChoose: () => void
  onMove: (step: number) => void
}

function EndingRow({ ending, isLast, isChosen, onChoose, onMove }: EndingRowProps) {
  const { t } = useTranslation('studio')
  const controls = useDragControls()
  const title = ending.title || t('empty.title')
  return (
    <Reorder.Item
      value={ending.id}
      dragListener={false}
      dragControls={controls}
      className={`flex items-center rounded-md border-2 bg-ink-soft ${isChosen ? 'border-marquee' : 'border-cream/15'}`}
    >
      <button
        type="button"
        aria-label={t('ending.move', { title })}
        onPointerDown={(event) => controls.start(event)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
          event.preventDefault()
          onMove(event.key === 'ArrowUp' ? -1 : 1)
        }}
        className="size-11 shrink-0 cursor-grab touch-none font-display text-lead text-cream-dim focus-visible:outline-3 focus-visible:outline-cream active:cursor-grabbing"
      >
        ⠿
      </button>
      <button
        type="button"
        aria-pressed={isChosen}
        onClick={onChoose}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 pr-3 text-left font-display text-label font-bold focus-visible:outline-3 focus-visible:outline-cream"
      >
        <span className="truncate">{title}</span>
        {isLast && <span className="shrink-0 text-caption text-marquee">{t('ending.last')}</span>}
      </button>
    </Reorder.Item>
  )
}

function EndingEditor({ ending, isLast }: { ending: CreatedEnding; isLast: boolean }) {
  const { story, edit, goTo, spot } = useStudioContext()
  const { t } = useTranslation('studio')
  const [pickingKeepsake, setPickingKeepsake] = useState(false)
  const { id, title, text, tone, lines, when, keepsake } = ending
  return (
    <section className="flex flex-col gap-4 border-t-2 border-cream/10 pt-4">
      <Labelled label={t('ending.title')}>
        <Input
          value={title}
          maxLength={LIMITS.title}
          onChange={(event) => edit(patchEnding(id, { title: event.target.value }), `${id}-title`)}
        />
      </Labelled>
      <Labelled label={t('ending.text')}>
        <TextArea
          rows={3}
          value={text}
          maxLength={LIMITS.say}
          onChange={(event) =>
            edit(patchEnding(id, { text: event.target.value.replaceAll('\n', ' ') }), `${id}-text`)
          }
        />
      </Labelled>
      <Choice
        label={t('ending.tone')}
        value={tone}
        options={TONES.map((value) => ({ value, label: t(`endingTone.${value}`) }))}
        onPick={(next) => edit(patchEnding(id, { tone: next }))}
      />
      <fieldset className="flex flex-col gap-2 rounded-md border-2 border-cream/15 bg-ink-soft p-3">
        <legend className="px-1 font-display text-caption font-bold text-cream-dim">
          {t('ending.keepsake.label')}
        </legend>
        <div className="flex flex-wrap items-center gap-2">
          {keepsake?.asset && (
            <span aria-hidden="true" className="flex h-12">
              <ThingPicture thing={{ asset: keepsake.asset, flat: true }} />
            </span>
          )}
          <Button size="sm" variant="secondary" onClick={() => setPickingKeepsake(true)}>
            {t(keepsake ? 'ending.keepsake.change' : 'ending.keepsake.pick')}
          </Button>
          {keepsake && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => edit(patchEnding(id, { keepsake: undefined }))}
            >
              {t('ending.keepsake.none')}
            </Button>
          )}
        </div>
        {keepsake && (
          <Labelled label={t('ending.keepsake.name')}>
            <Input
              value={keepsake.name}
              maxLength={60}
              placeholder={t('ending.keepsake.nameHint')}
              onChange={(event) =>
                edit(
                  patchEnding(id, {
                    keepsake: { asset: keepsake.asset, name: event.target.value },
                  }),
                  `${id}-keepsake-name`,
                )
              }
            />
          </Labelled>
        )}
        {pickingKeepsake && (
          <LibraryPicker
            kind="thing"
            {...(keepsake?.asset && { value: keepsake.asset })}
            onPick={(asset) => {
              const name = (keepsake?.name || title || t('empty.title')).slice(0, 60)
              edit(patchEnding(id, { keepsake: { asset, name } }))
              setPickingKeepsake(false)
            }}
            onClose={() => setPickingKeepsake(false)}
          />
        )}
      </fieldset>
      {isLast ? (
        <p className="rounded-md bg-ink-soft p-3 text-small text-cream">{t('ending.fallback')}</p>
      ) : (
        <ConditionEditor
          label={t('ending.when')}
          value={when}
          onChange={(next, field) =>
            edit(patchEnding(id, { when: next }), field && `${id}-${field}`)
          }
        />
      )}
      <div className="flex flex-col gap-1">
        <span className="font-display text-caption font-bold text-cream-dim">
          {t('ending.lines')}
        </span>
        <LinesEditor
          lines={lines}
          field={id}
          current={spot.line}
          onFocus={(index) => goTo({ line: index })}
          onDirect={(index) => goTo({ ending: id, line: index, directing: 'effects' })}
          onChange={(next, field) => edit(patchEnding(id, { lines: next }), field)}
        />
      </div>
      <Button
        size="sm"
        variant="ghost"
        disabled={story.endings.length === 1}
        onClick={() => edit(removeEnding(id))}
      >
        {t('ending.remove')}
      </Button>
    </section>
  )
}
