import { assetUrl } from '@ep/assets'
import { CREATED_STORY_LIMITS as LIMITS } from '@ep/contracts'
import { addCast, freeId, patchCast, removeCast } from '@ep/contracts/story-edit'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { CastVoice } from './CastVoice.tsx'
import { Labelled } from './Labelled.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { isDrawn } from './library.ts'
import { chosen, useStudioContext } from './studioContext.ts'

/** Who is in the story: any of the characters, under any name. */
export function CastPanel() {
  const studio = useStudioContext()
  const { story, edit, goTo } = studio
  const { t } = useTranslation('studio')
  const [picking, setPicking] = useState<'new' | 'swap' | null>(null)
  const { member } = chosen(studio)
  const patch = (field: 'name' | 'about' | 'secret', value: string) =>
    edit(patchCast(member.id, { [field]: value }), `${member.id}-${field}`)
  return (
    <>
      <ul className="grid grid-cols-4 gap-2">
        {story.cast.map(({ id, name, portrait }) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={id === member.id}
              onClick={() => goTo({ cast: id })}
              className="flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-ink bg-ink-soft hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
            >
              {isDrawn(portrait) && (
                <img
                  src={assetUrl(portrait, 256)}
                  alt=""
                  className="aspect-square w-full bg-cream object-cover object-top"
                />
              )}
              <span className="w-full truncate p-1 font-display text-caption font-bold">
                {name || t('empty.name')}
              </span>
            </button>
          </li>
        ))}
        {story.cast.length < LIMITS.cast && (
          <li>
            <button
              type="button"
              onClick={() => setPicking('new')}
              className="size-full min-h-24 cursor-pointer rounded-md border-3 border-dashed border-cream/30 font-display text-label font-bold text-cream-dim hover:border-marquee hover:text-marquee focus-visible:outline-3 focus-visible:outline-cream"
            >
              {t('cast.add')}
            </button>
          </li>
        )}
      </ul>
      <Labelled label={t('cast.name')}>
        <Input
          value={member.name}
          maxLength={LIMITS.name}
          onChange={(event) => patch('name', event.target.value)}
        />
      </Labelled>
      <CastVoice key={member.id} />
      <Labelled label={t('cast.about')}>
        <TextArea
          rows={3}
          value={member.about}
          maxLength={LIMITS.about}
          placeholder={t('cast.aboutHint')}
          onChange={(event) => patch('about', event.target.value.replaceAll('\n', ' '))}
        />
      </Labelled>
      <Labelled label={t('cast.secret')}>
        <TextArea
          rows={2}
          value={member.secret ?? ''}
          maxLength={LIMITS.about}
          placeholder={t('cast.secretHint')}
          onChange={(event) => patch('secret', event.target.value.replaceAll('\n', ' '))}
        />
      </Labelled>
      <footer className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => setPicking('swap')}>
          {t('cast.swap')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={story.cast.length === 1}
          onClick={() => edit(removeCast(member.id))}
        >
          {t('cast.remove')}
        </Button>
      </footer>
      {picking && (
        <LibraryPicker
          kind="character"
          value={picking === 'swap' ? member.portrait : undefined}
          onClose={() => setPicking(null)}
          onPick={(portrait, name) => {
            if (picking === 'swap') return edit(patchCast(member.id, { portrait }))
            const id = freeId(story, 'cast')
            edit(addCast(portrait, name))
            goTo({ cast: id })
          }}
        />
      )}
    </>
  )
}
