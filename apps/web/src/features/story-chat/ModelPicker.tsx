import { CHAT_EFFORTS, type ChatModel, type ChatModels } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice, Tick } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { Modal } from '../../ui/Modal.tsx'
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
  const [search, setSearch] = useState('')
  const { chatBudget = offer.budget.default, chatEffort } = usePreferences()
  const chosen = useChosenModel(offer)
  const wanted = search.trim().toLowerCase()
  const found = offer.models
    .filter(({ name }) => name.toLowerCase().includes(wanted))
    .toSorted((a, b) => a.editCoins - b.editCoins)
  const groups = [
    { id: 'best', models: found.filter(({ isRecommended }) => isRecommended) },
    { id: 'all', models: found.filter(({ isRecommended }) => !isRecommended) },
  ] as const
  if (!chosen) return null
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="min-h-11 min-w-0 cursor-pointer truncate rounded-pill px-2 text-left text-caption text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
      >
        {t('chat.model.button', {
          name: chosen.name.replace(/^.*: /, ''),
          coins: chosen.editCoins,
        })}{' '}
        ▾
      </button>
      <Modal open={isOpen} title={t('chat.model.heading')} onClose={() => setIsOpen(false)}>
        <div className="flex flex-col gap-4">
          {chosen.canThink && (
            <div>
              <Choice
                label={t('chat.effort.heading')}
                value={chatEffort}
                options={CHAT_EFFORTS.map((value) => ({ value, label: t(`chat.effort.${value}`) }))}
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
          <Input
            type="search"
            value={search}
            aria-label={t('chat.model.search')}
            placeholder={t('chat.model.search')}
            onChange={(event) => setSearch(event.target.value)}
          />
          <p className="text-caption text-cream-dim">{t('chat.model.unit')}</p>
          <div className="flex max-h-[40dvh] flex-col gap-4 overflow-y-auto">
            {found.length === 0 && <p>{t('chat.model.none')}</p>}
            {groups.map(
              ({ id, models }) =>
                models.length > 0 && (
                  <section key={id} aria-label={t(`chat.model.${id}`)}>
                    <h3 className="mb-1 font-display text-caption font-bold text-cream-dim">
                      {t(`chat.model.${id}`)}
                    </h3>
                    <ul className="flex flex-col gap-1">
                      {models.map((model) => (
                        <ModelRow
                          key={model.id}
                          model={model}
                          isOn={model.id === chosen.id}
                          onPick={() => updatePreferences({ chatModel: model.id })}
                        />
                      ))}
                    </ul>
                  </section>
                ),
            )}
          </div>
          <Button onClick={() => setIsOpen(false)}>{t('close')}</Button>
        </div>
      </Modal>
    </>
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
        className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md border-2 border-transparent bg-ink px-3 py-1.5 text-left hover:border-cream/40 focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
      >
        <span className="min-w-0 flex-1 truncate font-display text-label font-bold">
          {model.name}
        </span>
        <span className="shrink-0 text-caption text-cream-dim tabular-nums">
          {t('chat.model.price', { edit: model.editCoins, story: model.storyCoins })}
        </span>
        {isOn && <Tick />}
      </button>
    </li>
  )
}
