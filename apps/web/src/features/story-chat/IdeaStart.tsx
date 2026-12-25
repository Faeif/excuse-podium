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
  const start = () => {
    keepIdea({ text: text.trim(), recipe })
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
