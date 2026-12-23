import { CREATED_STORY_LIMITS as LIMITS, type StoryOutcome } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Input, Select } from '../../ui/Field.tsx'
import { ConditionEditor } from './ConditionEditor.tsx'
import { Labelled } from './Labelled.tsx'
import { OutcomeEditor } from './OutcomeEditor.tsx'
import {
  type Ask,
  addOption,
  type Option,
  patchOption,
  removeOption,
  setPrompt,
  setSay,
} from './storyEdit.ts'
import { useStudioContext } from './studioContext.ts'
import { TryExcuse } from './TryExcuse.tsx'

const TONES = ['sweet', 'playful', 'risky', 'bold'] as const
const fold =
  'group rounded-md border-2 border-cream/15 bg-ink-soft open:border-cream/40 [&>div]:flex [&>div]:flex-col [&>div]:gap-3 [&>div]:p-3 [&>div]:pt-0'
const foldHead =
  'flex min-h-11 cursor-pointer items-center gap-2 px-3 font-display text-label font-bold marker:content-none focus-visible:outline-3 focus-visible:outline-cream'

/** The question of a scene: answers to tap, and somebody to talk round. */
export function AskEditor({ scene, ask }: { scene: string; ask: Ask }) {
  const { edit } = useStudioContext()
  const { t } = useTranslation('studio')
  return (
    <div className="flex flex-col gap-3">
      <Labelled label={t('ask.prompt')}>
        <Input
          value={ask.prompt}
          maxLength={LIMITS.say}
          onChange={(event) => edit(setPrompt(scene, event.target.value), `${scene}-prompt`)}
        />
      </Labelled>
      {ask.options.map((option, index) => (
        <OptionEditor key={option.id} scene={scene} option={option} number={index + 1} />
      ))}
      <Button
        size="sm"
        variant="secondary"
        disabled={ask.options.length >= LIMITS.options}
        onClick={() => edit(addOption(scene))}
      >
        {t('ask.add')}
      </Button>
      <SayEditor scene={scene} ask={ask} />
    </div>
  )
}

function OptionEditor({
  scene,
  option,
  number,
}: {
  scene: string
  option: Option
  number: number
}) {
  const { edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const { id, label, tone, needs } = option
  const [isOpen, setIsOpen] = useState(!label)
  const patch = (next: Partial<Option>, field?: string) => edit(patchOption(scene, id, next), field)
  return (
    <details
      className={fold}
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary className={foldHead}>
        <span className="text-marquee">{number}</span>
        <span className="min-w-0 flex-1 truncate">{label || t('empty.answer')}</span>
        <span aria-hidden="true" className="transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div>
        <Labelled label={t('ask.label')}>
          <Input
            value={label}
            maxLength={LIMITS.label}
            onChange={(event) => patch({ label: event.target.value }, `${id}-label`)}
          />
        </Labelled>
        <Labelled label={t('ask.tone')}>
          <Select
            value={tone ?? ''}
            onChange={(event) =>
              patch({ tone: (event.target.value || undefined) as Option['tone'] })
            }
          >
            <option value="">{t('ask.noTone')}</option>
            {TONES.map((value) => (
              <option key={value} value={value}>
                {t(`tone.${value}`, { ns: 'solo' })}
              </option>
            ))}
          </Select>
        </Labelled>
        <OutcomeEditor
          scene={scene}
          outcome={option}
          field={id}
          onChange={(next, field) =>
            edit(patchOption(scene, id, { reply: undefined, ...next }), field)
          }
        />
        <ConditionEditor
          label={t('ask.needs')}
          value={needs}
          except={id}
          onChange={(next) => patch({ needs: next })}
        />
        <Button size="sm" variant="ghost" onClick={() => edit(removeOption(scene, id))}>
          {t('ask.remove')}
        </Button>
      </div>
    </details>
  )
}

/** Turns on talking in the player's own words, to one character. */
function SayEditor({ scene, ask }: { scene: string; ask: Ask }) {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const { say, options } = ask
  const next = options[0]?.next ?? 'finish'
  const turnOn = (to: string) => {
    const [meter] = story.meters
    const move = (amount: number): StoryOutcome => ({
      next,
      ...(meter && { change: { [meter.id]: amount } }),
    })
    return { to, believed: move(3), doubted: move(-3) }
  }
  return (
    <div className="flex flex-col gap-3 rounded-card border-3 border-drama bg-ink-soft p-3">
      <Labelled label={t('say.heading')}>
        <Select
          value={say?.to ?? ''}
          onChange={(event) => {
            const to = event.target.value
            edit(setSay(scene, to ? { ...(say ?? turnOn(to)), to } : undefined))
          }}
        >
          <option value="">{t('say.off')}</option>
          {story.cast.map(({ id, name }) => (
            <option key={id} value={id}>
              {t('say.to', { name: name || t('empty.name') })}
            </option>
          ))}
        </Select>
      </Labelled>
      {say && (
        <>
          {(['believed', 'doubted'] as const).map((side) => (
            <details key={side} className={fold}>
              <summary className={foldHead}>
                <span className={`flex-1 ${side === 'believed' ? 'text-saved' : 'text-onair'}`}>
                  {t(`say.${side}`)}
                </span>
                <span aria-hidden="true" className="transition-transform group-open:rotate-90">
                  ›
                </span>
              </summary>
              <div>
                <OutcomeEditor
                  scene={scene}
                  outcome={say[side]}
                  field={`${scene}-${side}`}
                  onChange={(outcome, field) =>
                    edit(setSay(scene, { ...say, [side]: outcome }), field)
                  }
                />
              </div>
            </details>
          ))}
          <TryExcuse scene={scene} />
        </>
      )}
    </div>
  )
}
