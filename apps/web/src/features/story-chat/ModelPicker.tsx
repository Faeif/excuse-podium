import { CHAT_EFFORTS, type ChatModel, type ChatModels } from '@ep/contracts'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice, Tick } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { MakerLogo } from '../../ui/Logo.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { makerOf, makersOf, nameOnly } from '../../ui/makers.ts'
import { Slider } from '../../ui/Slider.tsx'
import { updatePreferences, usePreferences } from '../settings/preferencesStore.ts'

export function useChosenModel({ models, defaultModel }: ChatModels): ChatModel | undefined {
  const { chatModel } = usePreferences()
  const find = (id: string | undefined) => models.find((model) => model.id === id)
  return find(chatModel) ?? find(defaultModel) ?? models[0]
}

/** Which AI writes, and the most one message may cost. */
export function ModelPicker({ offer }: { offer: ChatModels }) {
  const { t } = useTranslation('studio')
  const [isOpen, setIsOpen] = useState(false)
  const { chatBudget = offer.budget.default, chatEffort } = usePreferences()
  const chosen = useChosenModel(offer)
  if (!chosen) return null
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-pill px-2 text-left text-caption text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
      >
        <MakerLogo maker={makerOf(chosen)} className="size-4" />
        <span className="truncate">
          {t('chat.model.button', { name: nameOnly(chosen.name), coins: chosen.editCoins })}
        </span>
        <span aria-hidden="true">▾</span>
      </button>
      <Modal open={isOpen} isWide title={t('chat.model.heading')} onClose={() => setIsOpen(false)}>
        <div className="flex flex-col gap-4">
          <ModelList
            models={offer.models}
            chosen={chosen}
            onPick={(chatModel) => updatePreferences({ chatModel })}
          />
          <div className="grid gap-4 md:grid-cols-2">
            {chosen.canThink && (
              <div>
                <Choice
                  label={t('chat.effort.heading')}
                  value={chatEffort}
                  options={CHAT_EFFORTS.map((value) => ({
                    value,
                    label: t(`chat.effort.${value}`),
                  }))}
                  onPick={(value) => updatePreferences({ chatEffort: value })}
                />
                <p className="mt-1 text-caption text-cream-dim">{t('chat.effort.hint')}</p>
              </div>
            )}
            <Slider
              label={t('chat.model.budget')}
              value={chatBudget}
              min={offer.budget.min}
              max={offer.budget.max}
              step={5}
              text={t('chat.model.budgetText', { count: chatBudget })}
              onChange={(next) => updatePreferences({ chatBudget: next })}
            />
          </div>
          <Button onClick={() => setIsOpen(false)}>{t('close')}</Button>
        </div>
      </Modal>
    </>
  )
}

const BEST = 'best'
const CHEAP = 'cheap'
const CHEAPEST = 20

interface ModelListProps {
  models: ChatModels['models']
  chosen: ChatModel
  onPick: (id: string) => void
}

/** Shelves on the left: the ones to start with, and then one for every maker. */
function ModelList({ models, chosen, onPick }: ModelListProps) {
  const { t } = useTranslation('studio')
  const [shelf, setShelf] = useState(chosen.isRecommended ? BEST : makerOf(chosen).id)
  const [search, setSearch] = useState('')
  const wanted = search.trim().toLowerCase()
  const byPrice = models.toSorted((a, b) => a.editCoins - b.editCoins)
  const onShelf = {
    [BEST]: byPrice.filter(({ isRecommended }) => isRecommended),
    [CHEAP]: byPrice.slice(0, CHEAPEST),
  }[shelf]
  const shown = wanted
    ? byPrice.filter(({ name }) => name.toLowerCase().includes(wanted))
    : (onShelf ?? byPrice.filter((model) => makerOf(model).id === shelf))
  const pickShelf = (id: string) => {
    setSearch('')
    setShelf(id)
  }
  const isOn = (id: string) => !wanted && id === shelf
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <Input
        type="search"
        value={search}
        aria-label={t('chat.model.search')}
        placeholder={t('chat.model.search')}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="flex min-h-0 flex-col gap-3 md:grid md:h-[44dvh] md:grid-cols-[12rem_minmax(0,1fr)]">
        <nav
          aria-label={t('chat.model.shelves')}
          className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-y-auto"
        >
          <ShelfButton isOn={isOn(BEST)} onClick={() => pickShelf(BEST)}>
            <span aria-hidden="true">★</span> {t('chat.model.best')}
          </ShelfButton>
          <ShelfButton isOn={isOn(CHEAP)} onClick={() => pickShelf(CHEAP)}>
            <span aria-hidden="true">↓</span> {t('chat.model.cheap')}
          </ShelfButton>
          {makersOf(models).map((maker) => (
            <ShelfButton key={maker.id} isOn={isOn(maker.id)} onClick={() => pickShelf(maker.id)}>
              <MakerLogo maker={maker} className="size-4" />
              <span className="truncate">{maker.name}</span>
              <span className="ml-auto text-micro tabular-nums opacity-70">{maker.count}</span>
            </ShelfButton>
          ))}
        </nav>
        <div className="flex min-h-0 flex-col gap-2 max-md:h-[34dvh]">
          <p className="text-caption text-cream-dim">{t('chat.model.unit')}</p>
          <ul
            aria-label={t('chat.model.heading')}
            className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-0.5"
          >
            {shown.length === 0 && <li>{t('chat.model.none')}</li>}
            {shown.map((model) => (
              <ModelRow
                key={model.id}
                model={model}
                isOn={model.id === chosen.id}
                onPick={() => onPick(model.id)}
              />
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function ShelfButton({
  isOn,
  onClick,
  children,
}: {
  isOn: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md px-3 text-left font-display text-caption font-bold text-cream-dim hover:bg-ink hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:bg-marquee aria-pressed:text-ink"
    >
      {children}
    </button>
  )
}

function ModelRow({
  model,
  isOn,
  onPick,
}: {
  model: ChatModel
  isOn: boolean
  onPick: () => void
}) {
  const { t } = useTranslation('studio')
  return (
    <li>
      <button
        type="button"
        aria-pressed={isOn}
        onClick={onPick}
        className="flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-md border-2 border-transparent bg-ink px-3 py-1.5 text-left hover:border-cream/40 focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
      >
        <MakerLogo maker={makerOf(model)} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-display text-label font-bold">{nameOnly(model.name)}</span>
          <span className="text-caption text-cream-dim tabular-nums">
            {t('chat.model.price', { edit: model.editCoins, story: model.storyCoins })}
            {model.canThink && ` · ${t('chat.model.thinks')}`}
          </span>
        </span>
        {isOn && <Tick />}
      </button>
    </li>
  )
}
