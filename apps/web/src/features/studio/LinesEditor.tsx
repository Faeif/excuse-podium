import type { CreatedScene } from '@ep/contracts'
import { CREATED_STORY_LIMITS as LIMITS, unquote } from '@ep/contracts'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { TextArea } from '../../ui/Field.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { ownIn } from '../library/libraryApi.ts'
import { posesOf } from './library.ts'
import { useStudioContext } from './studioContext.ts'
import { Thumb } from './Thumb.tsx'

type Line = CreatedScene['lines'][number]

interface LinesEditorProps {
  lines: readonly Line[]
  /** Names the fields, so that undo and screen readers can tell them apart. */
  field: string
  min?: number
  current?: number
  onFocus?: (index: number) => void
  /** Without it, the lines are only written here. */
  onDirect?: (index: number) => void
  onChange: (lines: Line[], field?: string) => void
}

/** What is said, line by line. Enter starts the next line, the way writers type. */
export function LinesEditor({
  lines,
  field,
  min = 0,
  current,
  onFocus,
  onDirect,
  onChange,
}: LinesEditorProps) {
  const { t } = useTranslation('studio')
  const { lineTools } = useStudioContext()
  const isFull = lines.length >= LIMITS.lines
  const added = useRef<number | null>(null)
  const replace = (index: number, line: Line, name?: string) =>
    onChange(
      lines.map((other, i) => (i === index ? line : other)),
      name && `${field}-${index}-${name}`,
    )
  const swap = (index: number) => {
    const moved = [...lines]
    moved.splice(index - 1, 0, ...moved.splice(index, 1))
    onChange(moved)
    onFocus?.(index - 1)
  }
  const addAfter = (index: number) => {
    onChange([...lines.slice(0, index + 1), { say: '' }, ...lines.slice(index + 1)])
    onFocus?.(index + 1)
    added.current = index + 1
  }
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-2">
        {lines.map((line, index) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: a line has no identity besides its place
            key={index}
            onFocus={() => onFocus?.(index)}
            className={`flex flex-col gap-2 rounded-md border-2 bg-ink-soft p-2 ${index === current ? 'border-marquee' : 'border-cream/15'}`}
          >
            <LineHead
              line={line}
              label={t('line.who', { number: index + 1 })}
              onChange={(next) => replace(index, next)}
            >
              <IconButton
                label={t('line.up', { number: index + 1 })}
                disabled={index === 0}
                onClick={() => swap(index)}
              >
                ↑
              </IconButton>
              <IconButton
                label={t('line.remove', { number: index + 1 })}
                disabled={lines.length <= min}
                onClick={() => onChange(lines.filter((_, i) => i !== index))}
              >
                ✕
              </IconButton>
            </LineHead>
            <TextArea
              ref={(field) => {
                if (!field || added.current !== index) return
                added.current = null
                field.focus()
              }}
              rows={2}
              value={line.say}
              maxLength={LIMITS.say}
              aria-label={t('line.say', { number: index + 1 })}
              placeholder={t('line.placeholder')}
              onChange={(event) =>
                replace(index, { ...line, say: event.target.value.replaceAll('\n', ' ') }, 'say')
              }
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                event.preventDefault()
                if (!isFull) addAfter(index)
              }}
              className="field-sizing-content resize-none"
            />
            <NotSpoken line={line} onChange={(say) => replace(index, { ...line, say })} />
            {onDirect && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-label={t('direct.open', { number: index + 1 })}
                  onClick={() => onDirect(index)}
                  className="flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-md px-2 font-display text-caption font-bold text-cream-dim hover:bg-ink hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
                >
                  <Sticker id="sticker.sparkles" size="xs" />
                  {line.stage ? t('direct.byHand') : t('direct.byItself')}
                </button>
                <PickLine
                  label={t('line.pick', { number: index + 1 })}
                  isOn={lineTools.picked.includes(index)}
                  onPick={(isRange) => lineTools.pick(index, isRange)}
                />
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          className="flex-1"
          disabled={isFull}
          onClick={() => addAfter(lines.length - 1)}
        >
          {t('line.add')}
        </Button>
        {lineTools.copied > 0 && (
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            disabled={isFull}
            onClick={lineTools.paste}
          >
            {t('line.paste', { count: lineTools.fits || lineTools.copied })}
          </Button>
        )}
      </div>
      {lineTools.picked.length > 0 && <PickedBar />}
    </div>
  )
}

/** A character would read narration about themselves out loud, so it goes in brackets. */
function NotSpoken({ line, onChange }: { line: Line; onChange: (say: string) => void }) {
  const { t } = useTranslation('studio')
  const { story } = useStudioContext()
  const speaker = story.cast.find(({ id }) => id === line.who)
  const say = speaker ? unquote(line.say, speaker.name) : null
  if (!say) return null
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-md bg-ink p-2 text-small text-cream-dim">
      {t('line.narrated')}
      <Button size="sm" variant="secondary" onClick={() => onChange(say)}>
        {t('line.split')}
      </Button>
    </p>
  )
}

/** A tick box, so that several lines can be chosen with a finger as well as with Shift. */
function PickLine({
  label,
  isOn,
  onPick,
}: {
  label: string
  isOn: boolean
  onPick: (isRange: boolean) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      aria-label={label}
      onClick={(event) => onPick(event.shiftKey)}
      className="group flex size-11 cursor-pointer items-center justify-center rounded-md hover:bg-ink focus-visible:outline-3 focus-visible:outline-cream"
    >
      <span className="flex size-6 items-center justify-center rounded-sm border-2 border-cream/40 font-black text-caption group-aria-pressed:border-marquee group-aria-pressed:bg-marquee group-aria-pressed:text-ink">
        {isOn && '✓'}
      </span>
    </button>
  )
}

/** Stays in sight at the bottom of the panel while lines are ticked. */
function PickedBar() {
  const { t } = useTranslation('studio')
  const { lineTools } = useStudioContext()
  const { picked, copy, cut, duplicate, remove, pasteStaging, clear } = lineTools
  const actions = [
    { label: t('line.copy'), act: copy },
    { label: t('line.cut'), act: cut },
    { label: t('line.duplicate'), act: duplicate },
    ...(pasteStaging ? [{ label: t('line.pasteStaging'), act: pasteStaging }] : []),
    { label: t('line.removePicked'), act: remove },
  ]
  return (
    <section
      aria-label={t('line.picked', { count: picked.length })}
      className="sticky bottom-0 z-10 flex flex-wrap items-center gap-1 rounded-card border-2 border-marquee bg-ink p-2 shadow-stage"
    >
      <p className="flex-1 pl-1 font-display text-label font-black">
        {t('line.picked', { count: picked.length })}
      </p>
      <IconButton label={t('line.clear')} onClick={clear}>
        ✕
      </IconButton>
      <div className="flex w-full flex-wrap gap-1">
        {actions.map(({ label, act }) => (
          <Button key={label} size="sm" variant="secondary" onClick={act}>
            {label}
          </Button>
        ))}
      </div>
    </section>
  )
}

const NARRATOR = ''

interface LineHeadProps {
  line: Line
  label: string
  onChange: (line: Line) => void
  children?: React.ReactNode
}

/** Who says it, and with which face when that character has more than one. */
export function LineHead({ line, label, onChange, children }: LineHeadProps) {
  const { story, library } = useStudioContext()
  const { t } = useTranslation('studio')
  const { who, pose, ...rest } = line
  const portrait = story.cast.find(({ id }) => id === who)?.portrait
  const poses = portrait ? posesOf(portrait, ownIn(library.state).pictures) : []
  return (
    <div className="flex items-end gap-1">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Choice
          label={label}
          value={who ?? NARRATOR}
          options={[
            { value: NARRATOR, label: t('who.narrator') },
            { value: 'you', label: t('who.you') },
            ...story.cast.map(({ id, name, portrait }) => ({
              value: id,
              label: name || t('empty.name'),
              picture: <Thumb id={portrait} />,
            })),
          ]}
          onPick={(next) => onChange({ ...rest, ...(next !== NARRATOR && { who: next }) })}
        />
        {poses.length > 1 && (
          <Choice
            label={t('line.pose')}
            value={pose ?? 'neutral'}
            options={poses.map((value) => ({ value, label: t(`pose.${value}`) }))}
            onPick={(next) => onChange({ ...line, pose: next })}
          />
        )}
      </div>
      {children}
    </div>
  )
}

interface IconButtonProps {
  label: string
  disabled?: boolean
  onClick: () => void
  children: string
}

export function IconButton({ label, disabled = false, onClick, children }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="size-11 shrink-0 cursor-pointer rounded-md font-display text-title font-bold text-cream-dim hover:bg-ink hover:text-cream focus-visible:outline-3 focus-visible:outline-cream disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  )
}
