import type { CastPose, CreatedScene } from '@ep/contracts'
import { CREATED_STORY_LIMITS as LIMITS } from '@ep/contracts'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Select, TextArea } from '../../ui/Field.tsx'
import { posesOf } from './library.ts'
import { useStudioContext } from './studioContext.ts'

type Line = CreatedScene['lines'][number]

interface LinesEditorProps {
  lines: readonly Line[]
  /** Names the fields, so that undo and screen readers can tell them apart. */
  field: string
  min?: number
  current?: number
  onFocus?: (index: number) => void
  onChange: (lines: Line[], field?: string) => void
}

/** What is said, line by line. Enter starts the next line, the way writers type. */
export function LinesEditor({
  lines,
  field,
  min = 0,
  current,
  onFocus,
  onChange,
}: LinesEditorProps) {
  const { t } = useTranslation('studio')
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
          </li>
        ))}
      </ol>
      <Button
        size="sm"
        variant="secondary"
        disabled={isFull}
        onClick={() => addAfter(lines.length - 1)}
      >
        {t('line.add')}
      </Button>
    </div>
  )
}

interface LineHeadProps {
  line: Line
  label: string
  onChange: (line: Line) => void
  children?: React.ReactNode
}

/** Who says it, and with which face when that character has more than one. */
export function LineHead({ line, label, onChange, children }: LineHeadProps) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const { who, pose, ...rest } = line
  const portrait = story.cast.find(({ id }) => id === who)?.portrait
  const poses = portrait ? posesOf(portrait) : []
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Select
        value={who ?? ''}
        aria-label={label}
        onChange={(event) =>
          onChange({ ...rest, ...(event.target.value && { who: event.target.value }) })
        }
        className="w-auto! flex-1"
      >
        <option value="">{t('who.narrator')}</option>
        <option value="you">{t('who.you')}</option>
        {story.cast.map(({ id, name }) => (
          <option key={id} value={id}>
            {name || t('empty.name')}
          </option>
        ))}
      </Select>
      {poses.length > 1 && (
        <Select
          value={pose ?? 'neutral'}
          aria-label={t('line.pose')}
          onChange={(event) => onChange({ ...line, pose: event.target.value as CastPose })}
          className="w-auto! flex-1"
        >
          {poses.map((option) => (
            <option key={option} value={option}>
              {t(`pose.${option}`)}
            </option>
          ))}
        </Select>
      )}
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
