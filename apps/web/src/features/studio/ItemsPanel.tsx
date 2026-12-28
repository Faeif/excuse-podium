import { ITEM_LIMITS, type StoryItem } from '@ep/contracts'
import { freeId, putItem, removeItem } from '@ep/contracts/story-edit'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ItemPicture } from '../../stage/ThingPicture.tsx'
import { Button } from '../../ui/Button.tsx'
import { ItemFieldsForm, kept } from './ItemFields.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { useStudioContext } from './studioContext.ts'

/** What players can carry without finding it lying around: given, swapped, bought or hidden. */
export function ItemsPanel() {
  const { story, edit, goTo, spot } = useStudioContext()
  const { t } = useTranslation('studio')
  const [isPicking, setPicking] = useState(false)
  const { items = [] } = story
  const chosen = items.find(({ id }) => id === spot.item)
  const add = (asset: string, name: string) => {
    const id = freeId(story, 'item')
    edit(putItem({ id, name, asset }))
    goTo({ item: id })
  }
  return (
    <>
      <p className="text-small text-cream-dim">{t('item.hint')}</p>
      <div className="flex flex-wrap gap-2">
        {items.map(({ id, name, asset, tool }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === chosen?.id}
            onClick={() => goTo({ item: id === chosen?.id ? '' : id })}
            className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-md border-2 border-cream/20 bg-ink px-2 py-1 font-display text-caption font-bold hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
          >
            <ItemPicture asset={asset} className="h-8 w-10 shrink-0" />
            <span className="truncate">{name || t('empty.name')}</span>
            {tool && (
              <span className="rounded-pill bg-marquee px-1.5 text-micro text-ink">
                {t('bag.tool', { ns: 'solo' })}
              </span>
            )}
          </button>
        ))}
        <Button
          size="sm"
          variant="secondary"
          disabled={items.length >= ITEM_LIMITS.inStory}
          onClick={() => setPicking(true)}
        >
          {t('item.add')}
        </Button>
      </div>
      {chosen && <ItemForm key={chosen.id} item={chosen} />}
      {isPicking && <LibraryPicker kind="thing" onPick={add} onClose={() => setPicking(false)} />}
    </>
  )
}

function ItemForm({ item }: { item: StoryItem }) {
  const { edit, goTo } = useStudioContext()
  const { t } = useTranslation('studio')
  return (
    <div className="flex flex-col gap-3 rounded-md border-2 border-cream/15 p-3">
      <ItemFieldsForm
        item={item}
        onChange={(change, field) => edit(putItem(kept(item, change)), `${item.id}-${field}`)}
      />
      <WaysToGet id={item.id} />
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          edit(removeItem(item.id))
          goTo({ item: '' })
        }}
      >
        {t('thing.remove')}
      </Button>
    </div>
  )
}

/** Where players get it from, because an item nobody can get is a dead end. */
function WaysToGet({ id }: { id: string }) {
  const { story, goTo } = useStudioContext()
  const { t } = useTranslation('studio')
  const nameOf = (who: string) => story.cast.find((one) => one.id === who)?.name || t('empty.name')
  const ways = story.scenes.flatMap(({ id: scene, deals = [], things = [] }) => [
    ...deals
      .filter(({ gives }) => gives === id)
      .map((deal) => ({ key: deal.id, scene, thing: '', name: nameOf(deal.who) })),
    ...things
      .filter(({ hidden }) => hidden?.gives === id)
      .map((thing) => ({ key: thing.id, scene, thing: thing.id, name: thing.name })),
  ])
  return (
    <div className="flex flex-col gap-1">
      <span className="font-display text-caption font-bold text-cream-dim">{t('item.from')}</span>
      {ways.length === 0 && <p className="text-small text-onair">{t('item.nowhere')}</p>}
      {ways.map(({ key, scene, thing, name }) => (
        <Button
          key={key}
          size="sm"
          variant="secondary"
          onClick={() => {
            goTo({ tab: 'scenes', scene, line: 0 })
            if (thing) goTo({ thing })
          }}
        >
          {t(thing ? 'item.inThing' : 'item.byWho', { name })}
        </Button>
      ))}
    </div>
  )
}
