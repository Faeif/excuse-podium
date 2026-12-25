import {
  type CreatedStory,
  compileCreatedStory,
  coverOf,
  findStoryProblems,
  CREATED_STORY_LIMITS as LIMITS,
  type ListedStory,
  playMinutes,
  STORY_MOODS,
  type StoryCover,
} from '@ep/contracts'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { MadeCard } from '../community/MadeCard.tsx'
import { ownIn } from '../library/libraryApi.ts'
import { GenrePicker } from './GenrePicker.tsx'
import { Labelled } from './Labelled.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { posesOf } from './library.ts'
import { useStudioContext } from './studioContext.ts'
import { Thumb } from './Thumb.tsx'

/** Nobody has played or liked what is not out yet. */
function asListed(story: CreatedStory, untitled: string): ListedStory {
  const isWhole = findStoryProblems(story).length === 0
  return {
    slug: 'preview',
    locale: story.locale,
    title: story.title || untitled,
    tagline: story.tagline,
    mood: story.mood ?? null,
    minutes: isWhole ? playMinutes(compileCreatedStory(story)) : 0,
    ...coverOf(story),
    adult: story.adult ?? false,
    party: false,
    genre: story.genre ?? null,
    creator: null,
    plays: 0,
    hearts: 0,
  }
}

/** The card people will see, the way it is right now. */
export function CoverPreview({ className = '' }: { className?: string }) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const listed = useMemo(() => asListed(story, t('empty.title')), [story, t])
  return (
    <div inert className={`shrink-0 ${className}`}>
      <MadeCard story={listed} />
    </div>
  )
}

/** What people decide by: the card, the words on it, and where to find it. */
export function CoverPanel() {
  const { t } = useTranslation('studio')
  const { t: say } = useTranslation()
  const { story, edit, askAi } = useStudioContext()
  const { title, tagline, synopsis = '' } = story
  const write = (field: 'title' | 'tagline', value: string) =>
    edit((now) => ({ ...now, [field]: value }), field)
  return (
    <>
      <div className="flex gap-4">
        <CoverPreview className="w-36 sm:w-44" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Labelled label={t('rules.title')}>
            <Input
              value={title}
              maxLength={LIMITS.title}
              onChange={(event) => write('title', event.target.value)}
            />
          </Labelled>
          <Labelled label={t('rules.tagline')}>
            <TextArea
              rows={3}
              value={tagline}
              maxLength={LIMITS.tagline}
              onChange={(event) => write('tagline', event.target.value.replaceAll('\n', ' '))}
            />
          </Labelled>
          {askAi && (
            <Button
              size="sm"
              variant="secondary"
              className="self-start"
              onClick={() => askAi(t('cover.order'))}
            >
              {t('cover.askAi')}
            </Button>
          )}
        </div>
      </div>
      <Labelled label={t('cover.synopsis')}>
        <TextArea
          rows={4}
          value={synopsis}
          maxLength={LIMITS.synopsis}
          placeholder={t('cover.synopsisHint')}
          onChange={(event) => {
            const text = event.target.value
            edit(({ synopsis: _, ...now }) => (text ? { ...now, synopsis: text } : now), 'synopsis')
          }}
        />
      </Labelled>
      <OnTheCover />
      <Choice
        label={t('cover.mood')}
        value={story.mood}
        options={STORY_MOODS.map((value) => ({ value, label: say(`mood.${value}`) }))}
        onPick={(mood) => edit((now) => ({ ...now, mood }))}
      />
      <GenrePicker />
    </>
  )
}

function OnTheCover() {
  const { t } = useTranslation('studio')
  const { story, edit, library } = useStudioContext()
  const [isPicking, setPicking] = useState(false)
  const { cast, cover = {} } = story
  const { portrait, pose, backdrop } = coverOf(story)
  const who = cast.find(({ id }) => id === cover.who) ?? cast[0]
  const poses = posesOf(portrait, ownIn(library.state).pictures)
  const place = (next: Partial<StoryCover>) =>
    edit((now) => ({ ...now, cover: { ...now.cover, ...next } }))
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Picker
          label={t('cover.who')}
          value={who?.id ?? ''}
          options={cast.map(({ id, name, portrait: face }) => ({
            value: id,
            label: name || t('empty.name'),
            picture: <Thumb id={face} />,
          }))}
          onPick={(id) => place({ who: id, pose: 'neutral' })}
        />
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-md border-2 border-cream/20 bg-ink px-3 py-1.5 text-left text-body hover:border-cream/50 focus-visible:outline-3 focus-visible:outline-marquee"
        >
          <Thumb id={backdrop} isPlace />
          <span className="min-w-0 flex-1 truncate">{t('cover.place')}</span>
        </button>
      </div>
      {poses.length > 1 && (
        <Choice
          label={t('cover.pose')}
          value={pose}
          options={poses.map((value) => ({ value, label: t(`pose.${value}`) }))}
          onPick={(next) => place({ pose: next })}
        />
      )}
      {isPicking && (
        <LibraryPicker
          kind="backdrop"
          value={backdrop}
          onPick={(id) => place({ backdrop: id })}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  )
}
