import { assetUrl, hasAsset } from '@ep/assets'
import type { ChatPlan, ChatQuestion, DrawnPicture, Played, SkillId } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Tick } from '../../ui/Choice.tsx'
import { Thumb } from '../studio/Thumb.tsx'
import { Fold } from './Fold.tsx'

const card = 'flex flex-col gap-3 rounded-card border-2 border-cream/20 bg-ink-soft p-4'

/** Which craft the AI read up on. */
export function SkillRow({ skill }: { skill: SkillId }) {
  const { t } = useTranslation('studio')
  return (
    <p className="text-label text-cream-dim">
      <span aria-hidden="true">✦ </span>
      {t('chat.usesSkill', { name: t(`chat.skill.${skill}.name`) })}
    </p>
  )
}

/** Something new to look at, which is in the library from now on. */
export function PictureCard({ picture: { asset, name, pose } }: { picture: DrawnPicture }) {
  const { t } = useTranslation('studio')
  const shown = asset.replace(/\.neutral$/, `.${pose}`)
  const isPlace = asset === shown && !asset.endsWith('.neutral')
  if (!hasAsset(shown)) return null
  return (
    <figure className="w-full max-w-64 animate-arrive overflow-hidden rounded-md border-3 border-ink bg-cream motion-reduce:animate-none">
      <img
        src={assetUrl(shown, 512)}
        alt={name}
        className={`w-full object-cover ${isPlace ? 'aspect-3/2' : 'aspect-square'}`}
      />
      <figcaption className="bg-ink px-3 py-2 text-caption text-cream-dim">
        <strong className="block truncate font-display text-label text-cream">{name}</strong>
        {t('chat.drawn')}
      </figcaption>
    </figure>
  )
}

const MARKS = { todo: '○', doing: '◐', done: '✓' } as const

interface Waiting {
  /** It is the creator's turn, and this is what they answer to. */
  isWaiting: boolean
  onReply: (text: string, mode?: 'auto') => void
}

/** What is going to happen, ticked off while it does. */
export function PlanCard({ plan, isWaiting, onReply }: { plan: ChatPlan } & Waiting) {
  const { t } = useTranslation('studio')
  const isUntouched = plan.steps.every(({ state }) => state === 'todo')
  return (
    <section aria-label={t('chat.plan.heading')} className={card}>
      <h3 className="font-display text-label font-bold text-marquee">{t('chat.plan.heading')}</h3>
      <p className="text-body">{plan.summary}</p>
      <ol className="flex flex-col gap-2.5">
        {plan.steps.map(({ title, detail, state }) => (
          <li key={title} className="flex gap-2.5">
            <span aria-hidden="true" className={state === 'done' ? 'text-saved' : 'text-cream-dim'}>
              {MARKS[state]}
            </span>
            <div className="min-w-0">
              <p className="font-display text-label font-bold">
                {title}
                <span className="sr-only"> {t(`chat.plan.${state}`)}</span>
              </p>
              {detail && <p className="text-label text-cream-dim">{detail}</p>}
            </div>
          </li>
        ))}
      </ol>
      {isWaiting && isUntouched && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={() => onReply(t('chat.plan.order'), 'auto')}>
            {t('chat.plan.go')}
          </Button>
          <p className="text-caption text-cream-dim">{t('chat.plan.hint')}</p>
        </div>
      )}
    </section>
  )
}

const isPlace = (picture: string) => picture.startsWith('backdrop.')

/** One tap answers a single question. More of them are sent together. */
export function QuestionCard({
  questions,
  isWaiting,
  onReply,
}: { questions: readonly ChatQuestion[] } & Waiting) {
  const { t } = useTranslation('studio')
  const [picked, setPicked] = useState<readonly (readonly string[])[]>(() =>
    questions.map(() => []),
  )
  const isOneTap = questions.length === 1 && !questions[0]?.several
  const reply = (answers: typeof picked) =>
    onReply(
      questions.map(({ question }, i) => `${question} → ${answers[i]?.join(', ')}`).join('\n'),
    )
  const pick = (at: number, label: string) => {
    if (isOneTap) return reply([[label]])
    setPicked(
      picked.map((labels, i) => {
        if (i !== at) return labels
        if (labels.includes(label)) return labels.filter((one) => one !== label)
        return questions[at]?.several ? [...labels, label] : [label]
      }),
    )
  }
  return (
    <section aria-label={t('chat.question.heading')} className={card}>
      {questions.map(({ question, options, several }, at) => (
        <fieldset key={question} disabled={!isWaiting} className="flex min-w-0 flex-col gap-1.5">
          <legend className="mb-2 text-body font-bold">
            {question}
            {several && (
              <span className="font-normal text-cream-dim"> {t('chat.question.several')}</span>
            )}
          </legend>
          {options.map(({ label, detail, picture }, nr) => {
            const isOn = picked[at]?.includes(label) ?? false
            return (
              <button
                key={label}
                type="button"
                aria-pressed={isOn}
                onClick={() => pick(at, label)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md border-2 border-cream/15 bg-ink px-3 py-2 text-left hover:border-cream/50 focus-visible:outline-3 focus-visible:outline-cream disabled:pointer-events-none disabled:opacity-60 aria-pressed:border-marquee"
              >
                <span
                  aria-hidden="true"
                  className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-ink-soft font-display text-label font-bold text-marquee"
                >
                  {nr + 1}
                </span>
                {picture && <Thumb id={picture} isPlace={isPlace(picture)} />}
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-label font-bold">{label}</span>
                  {detail && <span className="block text-caption text-cream-dim">{detail}</span>}
                </span>
                {isOn && <Tick />}
              </button>
            )
          })}
        </fieldset>
      ))}
      {isWaiting && (
        <div className="flex flex-wrap items-center gap-3">
          {!isOneTap && (
            <Button
              size="sm"
              disabled={picked.some((labels) => labels.length === 0)}
              onClick={() => reply(picked)}
            >
              {t('chat.question.send')}
            </Button>
          )}
          <p className="text-caption text-cream-dim">{t('chat.question.own')}</p>
        </div>
      )}
    </section>
  )
}

/** How the story went for a few hundred players who answered at random. */
export function PlayedCard({ played }: { played: Played }) {
  const { t } = useTranslation('studio')
  const [isOpen, setIsOpen] = useState(false)
  const { runs, endings, lines, choices } = played
  return (
    <Fold
      title={
        <>
          <span aria-hidden="true" className="text-saved">
            ✓
          </span>
          {t('chat.played.heading', { count: runs })}
        </>
      }
      isOpen={isOpen}
      onToggle={() => setIsOpen(!isOpen)}
    >
      <div className="flex flex-col gap-2 border-l-2 border-cream/20 pl-3 text-label">
        <p className="text-cream-dim">{t('chat.played.length', { lines, choices })}</p>
        <ul className="flex flex-col gap-2">
          {endings.map(({ id, title, share }) => (
            <li key={id}>
              <p className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{title}</span>
                <span className="tabular-nums">{share}%</span>
              </p>
              <span aria-hidden="true" className="block h-1.5 rounded-pill bg-ink-soft">
                <span
                  className="block h-full rounded-pill bg-cream"
                  style={{ width: `${share}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Fold>
  )
}
