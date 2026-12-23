import { hasAsset } from '@ep/assets'
import { ALLOWED_CREATE_BACKDROPS, CREATE_TEXT_LIMITS } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { stages } from '../../content.ts'
import { Button } from '../../ui/Button.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { Portrait } from './DraftPreview.tsx'
import type { CreateDraftState } from './EpisodeCreateWizard.tsx'

const MIN_IDEA_CHARS = 4

function randomIdea(current: string): string {
  const ideas = stages
    .flatMap(({ text }) => Object.values(text.situations))
    .filter((idea) => idea !== current && idea.length <= CREATE_TEXT_LIMITS.idea)
  return ideas[Math.floor(Math.random() * ideas.length)] ?? current
}

export function StoryStep({
  draft,
  generating,
  onChange,
  onGenerate,
}: {
  draft: CreateDraftState
  generating: boolean
  onChange: (patch: Partial<CreateDraftState>) => void
  onGenerate: () => void
}) {
  const { t } = useTranslation('create')
  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border-3 border-ink bg-cream p-4 text-ink shadow-offset-marquee sm:p-5">
        <label htmlFor="draft-idea" className="font-display text-title font-black">
          {t('wizard.ideaLabel')}
        </label>
        <textarea
          id="draft-idea"
          rows={3}
          maxLength={CREATE_TEXT_LIMITS.idea}
          value={draft.idea}
          placeholder={t('wizard.ideaPlaceholder')}
          onChange={(e) => onChange({ idea: e.target.value })}
          className="mt-2 w-full resize-none bg-transparent text-lead placeholder:text-muted-on-cream focus:outline-none focus-visible:outline-3 focus-visible:outline-ink"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3 border-t-2 border-dashed border-ink/20 pt-4">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onChange({ idea: randomIdea(draft.idea) })}
          >
            <Sticker id="sticker.dice" size="sm" />
            {t('wizard.randomIdea')}
          </Button>
          <span className="text-label tabular-nums text-muted-on-cream">
            {draft.idea.length}/{CREATE_TEXT_LIMITS.idea}
          </span>
          <Button
            variant="danger"
            className="max-sm:w-full sm:ml-auto"
            disabled={generating || draft.idea.trim().length < MIN_IDEA_CHARS}
            onClick={onGenerate}
          >
            {generating ? t('wizard.generating') : t('wizard.generateCta')}
          </Button>
        </div>
      </section>

      <fieldset className="min-w-0">
        <legend className="mb-2 font-display text-lead font-bold">
          {t('wizard.backdropLabel')}
        </legend>
        <div className="grid gap-3 max-sm:auto-cols-[42%] max-sm:grid-flow-col max-sm:overflow-x-auto max-sm:pb-2 sm:grid-cols-5">
          {ALLOWED_CREATE_BACKDROPS.filter(hasAsset).map((id, index) => (
            <Button
              key={id}
              variant="image"
              aria-pressed={draft.backdropAssetId === id}
              aria-label={`${t('wizard.backdropLabel')} ${index + 1}`}
              type="button"
              onClick={() => onChange({ backdropAssetId: id })}
            >
              <Portrait id={id} className="aspect-video w-full object-cover" />
            </Button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label htmlFor="draft-title" className="flex flex-col gap-1">
          <span className="font-display text-label font-bold">{t('wizard.titleLabel')}</span>
          <Input
            id="draft-title"
            value={draft.title}
            maxLength={CREATE_TEXT_LIMITS.title}
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </label>
        <label htmlFor="draft-tagline" className="flex flex-col gap-1">
          <span className="font-display text-label font-bold">{t('wizard.taglineLabel')}</span>
          <Input
            id="draft-tagline"
            value={draft.tagline}
            maxLength={CREATE_TEXT_LIMITS.tagline}
            onChange={(e) => onChange({ tagline: e.target.value })}
          />
        </label>
        <label htmlFor="draft-situation" className="flex flex-col gap-1 sm:col-span-2">
          <span className="font-display text-label font-bold">{t('wizard.situationLabel')}</span>
          <TextArea
            id="draft-situation"
            rows={2}
            maxLength={CREATE_TEXT_LIMITS.situation}
            value={draft.situation}
            onChange={(e) => onChange({ situation: e.target.value })}
          />
        </label>
      </div>
    </div>
  )
}
