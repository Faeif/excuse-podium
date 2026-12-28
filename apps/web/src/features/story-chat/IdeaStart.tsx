import { type AssetId, assetSrcSet, assetUrl } from '@ep/assets'
import { type ChatModels, RECIPE_IDS, type RecipeId, STORY_CHAT_LIMITS } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Button } from '../../ui/Button.tsx'
import { Tick } from '../../ui/Choice.tsx'
import { TextArea } from '../../ui/Field.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { keepIdea } from './chatLog.ts'
import { useChosenModel } from './ModelPicker.tsx'
import { ModePicker } from './ModePicker.tsx'

const STUDIO = '/create/new?idea=1'

const FORMAT_BLUEPRINTS = ['solo', 'duo-alibi', 'courtroom', 'party'] as const
type FormatBlueprint = (typeof FORMAT_BLUEPRINTS)[number]

const PICTURES: Record<RecipeId, { backdrop: AssetId; cast: AssetId }> = {
  caught: {
    backdrop: 'backdrop.dorm-kitchen',
    cast: 'cast.classroom-r301.captain-joke.shocked-rage',
  },
  whodunit: { backdrop: 'backdrop.office-meeting', cast: 'character.detective' },
  'love-triangle': { backdrop: 'backdrop.temple-fair', cast: 'cast.rooftop-mookata.mind.neutral' },
  ghost: { backdrop: 'backdrop.haunted-school', cast: 'character.monk' },
  court: { backdrop: 'backdrop.courtroom', cast: 'cast.classroom-r301.ajarn-pae.shocked-rage' },
  survive: {
    backdrop: 'backdrop.condo-elevator-lobby',
    cast: 'cast.office-meeting.hr-head.facepalm-done',
  },
  'leaked-chat': {
    backdrop: 'backdrop.parents-living-room',
    cast: 'cast.classroom-r301.gossip-queen.roast-laugh',
  },
  'our-gang': {
    backdrop: 'backdrop.classroom-r301',
    cast: 'cast.classroom-r301.captain-joke.roast-laugh',
  },
}

/** One line is enough to start: the AI writes the rest in the studio. */
export function IdeaStart({ offer, signedIn }: { offer: ChatModels | null; signedIn: boolean }) {
  const { t } = useTranslation('studio')
  const [, navigate] = useLocation()
  const [text, setText] = useState('')
  const [recipe, setRecipe] = useState<RecipeId | undefined>()
  const [blueprint, setBlueprint] = useState<FormatBlueprint>('solo')
  const start = () => {
    const prefix = blueprint === 'solo' ? '' : t(`idea.formats.${blueprint}.prompt`)
    const combined = prefix ? `${prefix} ${text.trim()}` : text.trim()
    keepIdea({ text: combined.slice(0, STORY_CHAT_LIMITS.text), recipe })
    navigate(signedIn ? STUDIO : loginPath(STUDIO))
  }
  const exampleOf = (id: RecipeId) => t(`idea.recipe.${id}.example`)
  const pick = (id: RecipeId) => {
    const isExample = RECIPE_IDS.some((other) => text === exampleOf(other))
    if (!text.trim() || isExample) setText(exampleOf(id))
    setRecipe(id)
  }
  const surprise = () => {
    const others = RECIPE_IDS.filter((id) => id !== recipe)
    const id = others[Math.floor(Math.random() * others.length)] ?? 'caught'
    setText(exampleOf(id))
    setRecipe(id)
  }
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) start()
      }}
    >
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display font-black text-balance italic sm:text-hero">
          <label htmlFor="story-idea">{t('idea.heading')}</label>
        </h1>
        <p className="max-w-2xl text-lead text-cream-dim">{t('idea.hint')}</p>
      </header>

      <fieldset className="flex flex-col gap-2">
        <legend className="font-display text-label font-bold text-cream-dim">
          {t('idea.formatLabel')}
        </legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {FORMAT_BLUEPRINTS.map((id) => {
            const active = blueprint === id
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setBlueprint(id)}
                className={`min-h-14 cursor-pointer rounded-card border-2 px-3 py-2 text-left focus-visible:outline-3 focus-visible:outline-cream ${
                  active
                    ? 'border-ink bg-marquee text-ink shadow-offset-onair'
                    : 'border-cream/20 bg-ink-soft text-cream hover:border-marquee'
                }`}
              >
                <span className="block font-display text-label font-black">
                  {t(`idea.formats.${id}.name`)}
                </span>
                <span className={`block text-micro ${active ? 'text-ink/80' : 'text-cream-dim'}`}>
                  {t(`idea.formats.${id}.hint`)}
                </span>
              </button>
            )
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3">
        <TextArea
          id="story-idea"
          rows={3}
          value={text}
          maxLength={STORY_CHAT_LIMITS.text}
          placeholder={t('idea.placeholder')}
          onChange={(event) => setText(event.target.value)}
          className="border-cream text-lead"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={!text.trim()}>
            {t('idea.go')}
          </Button>
          <Button variant="secondary" size="lg" onClick={surprise}>
            {t('idea.surprise')}
          </Button>
          {offer && <ModePicker />}
          {offer && <Cost offer={offer} />}
        </div>
      </div>

      <StorySlotMachine onApply={(combo) => setText(combo)} />

      <fieldset className="min-w-0">
        <legend className="mb-2 font-display text-lead font-bold">{t('idea.recipes')}</legend>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {RECIPE_IDS.map((id) => (
            <RecipeCard
              key={id}
              id={id}
              isOn={id === recipe}
              onPick={() => (id === recipe ? setRecipe(undefined) : pick(id))}
            />
          ))}
        </div>
      </fieldset>
      <h2 className="font-display text-heading font-black italic">{t('idea.self')}</h2>
    </form>
  )
}

function nextIndex(current: number, length: number): number {
  if (length <= 1) return 0
  const offset = 1 + Math.floor(Math.random() * (length - 1))
  return (current + offset) % length
}

function StorySlotMachine({ onApply }: { onApply: (idea: string) => void }) {
  const { t } = useTranslation('studio')
  const places = t('idea.slot.places', { returnObjects: true }) as string[]
  const whos = t('idea.slot.whos', { returnObjects: true }) as string[]
  const clues = t('idea.slot.clues', { returnObjects: true }) as string[]
  const [indices, setIndices] = useState<[number, number, number]>([0, 0, 0])
  const [locks, setLocks] = useState<[boolean, boolean, boolean]>([false, false, false])

  if (!Array.isArray(places) || !Array.isArray(whos) || !Array.isArray(clues)) return null
  const place = places[indices[0] % places.length] ?? ''
  const who = whos[indices[1] % whos.length] ?? ''
  const clue = clues[indices[2] % clues.length] ?? ''

  const spin = () => {
    setIndices(([p, w, c]) => [
      locks[0] ? p : nextIndex(p, places.length),
      locks[1] ? w : nextIndex(w, whos.length),
      locks[2] ? c : nextIndex(c, clues.length),
    ])
  }
  const toggleLock = (slot: 0 | 1 | 2) => {
    setLocks((prev) => {
      const next: [boolean, boolean, boolean] = [...prev]
      next[slot] = !next[slot]
      return next
    })
  }
  const reels = [
    { idx: 0 as const, label: t('idea.slot.placeLabel'), value: place },
    { idx: 1 as const, label: t('idea.slot.whoLabel'), value: who },
    { idx: 2 as const, label: t('idea.slot.clueLabel'), value: clue },
  ]
  const combo = t('idea.slot.template', { place, who, clue })

  return (
    <section
      aria-label={t('idea.slot.heading')}
      className="flex flex-col gap-3 rounded-card border-2 border-logic/70 bg-ink-soft p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lead font-black text-marquee">
            {t('idea.slot.heading')}
          </h2>
          <p className="text-small text-cream-dim">{t('idea.slot.hint')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={spin}>
            {t('idea.slot.spin')}
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={() => onApply(combo)}>
            {t('idea.slot.use')}
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {reels.map((reel) => {
          const isLocked = locks[reel.idx]
          return (
            <div
              key={reel.idx}
              className={`flex flex-col justify-between gap-2 rounded-md border-2 p-3 ${
                isLocked ? 'border-marquee bg-ink' : 'border-cream/15 bg-ink/80'
              }`}
            >
              <div>
                <span className="block font-display text-micro font-bold text-cream-dim">
                  {reel.label}
                </span>
                <p className="mt-0.5 font-display text-label font-black text-cream">{reel.value}</p>
              </div>
              <button
                type="button"
                aria-pressed={isLocked}
                onClick={() => toggleLock(reel.idx)}
                className={`min-h-11 w-full cursor-pointer rounded-pill border-2 px-2.5 font-display text-micro font-bold focus-visible:outline-3 focus-visible:outline-cream ${
                  isLocked
                    ? 'border-ink bg-marquee text-ink'
                    : 'border-cream/20 bg-ink-soft text-cream-dim hover:border-cream hover:text-cream'
                }`}
              >
                {t(isLocked ? 'idea.slot.locked' : 'idea.slot.lock')}
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Cost({ offer }: { offer: ChatModels }) {
  const { t } = useTranslation('studio')
  const model = useChosenModel(offer)
  return (
    <p className="text-caption text-cream-dim">
      {t('idea.cost', { coins: model?.storyCoins ?? 0 })}
    </p>
  )
}

function RecipeCard({ id, isOn, onPick }: { id: RecipeId; isOn: boolean; onPick: () => void }) {
  const { t } = useTranslation('studio')
  const { backdrop, cast } = PICTURES[id]
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onPick}
      className="relative isolate flex aspect-video cursor-pointer flex-col justify-end overflow-hidden rounded-md border-3 border-ink-soft p-2 text-left hover:border-cream/50 focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
    >
      <img
        src={assetUrl(backdrop, 512)}
        srcSet={assetSrcSet(backdrop)}
        sizes="(min-width: 768px) 25vw, 50vw"
        alt=""
        loading="lazy"
        className="absolute inset-0 -z-10 size-full object-cover brightness-60"
      />
      <img
        src={assetUrl(cast, 512)}
        alt=""
        loading="lazy"
        className="absolute right-0 bottom-0 -z-10 h-[95%] object-contain"
      />
      <span className="font-display text-label font-black text-cream text-shadow-lg md:text-lead">
        {keepThaiWords(t(`idea.recipe.${id}.name`))}
      </span>
      {isOn && <Tick className="absolute top-2 right-2" />}
    </button>
  )
}
