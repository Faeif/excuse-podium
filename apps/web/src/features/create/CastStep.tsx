import type { AssetId } from '@ep/assets'
import { CREATE_TEXT_LIMITS } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Portrait } from './DraftPreview.tsx'
import type { DraftCastMember } from './EpisodeCreateWizard.tsx'

const AVATAR_OPTIONS: readonly AssetId[] = [
  'avatar.m4-biz',
  'avatar.f4-chaotic',
  'avatar.x1-cat',
  'avatar.f1-creator',
  'avatar.m1-eng',
  'avatar.f2-cafe',
  'avatar.m2-street',
  'avatar.x2-bot',
]

export function CastStep({
  cast,
  onChange,
}: {
  cast: readonly DraftCastMember[]
  onChange: (cast: DraftCastMember[]) => void
}) {
  const { t } = useTranslation('create')
  const [index, setIndex] = useState(0)
  const member = cast[index] ?? cast[0]
  if (!member) return null
  const update = (patch: Partial<DraftCastMember>) =>
    onChange(cast.map((other) => (other === member ? { ...other, ...patch } : other)))
  const roleOf = ({ role }: DraftCastMember) =>
    t(role === 'lead' ? 'wizard.castLead' : 'wizard.castBubble')

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_2.4fr]">
      <fieldset className="grid content-start gap-3 max-md:grid-cols-3">
        <legend className="mb-2 font-display text-lead font-bold">{t('wizard.castHeading')}</legend>
        {cast.map((other, position) => {
          const chosen = other === member
          return (
            <button
              key={other.id}
              type="button"
              aria-pressed={chosen}
              onClick={() => setIndex(position)}
              className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-card border-3 p-2 text-left focus-visible:outline-3 focus-visible:outline-cream max-md:flex-col max-md:text-center ${chosen ? 'border-ink bg-cream text-ink shadow-offset-logic' : 'border-cream/15 bg-ink-soft hover:border-cream/40'}`}
            >
              <Portrait
                id={other.portraitAssetId}
                className="size-14 shrink-0 rounded-md bg-paper object-cover object-top"
              />
              <span className="w-full min-w-0">
                <span className="block truncate font-display text-body font-bold">
                  {other.name}
                </span>
                <span
                  className={`block text-caption max-md:hidden ${chosen ? 'text-muted-on-cream' : 'text-cream-dim'}`}
                >
                  {roleOf(other)}
                </span>
              </span>
            </button>
          )
        })}
      </fieldset>

      <section className="grid gap-5 rounded-card border-2 border-cream/15 bg-ink-soft p-4 sm:grid-cols-[1fr_1.6fr] sm:p-5">
        <figure className="overflow-hidden rounded-card border-3 border-ink bg-cream text-ink shadow-offset-logic max-sm:mx-auto max-sm:w-3/5 sm:self-start">
          <Portrait
            id={member.portraitAssetId}
            className="aspect-[4/5] w-full bg-paper object-cover object-top"
          />
          <figcaption className="p-3">
            <p className="truncate font-display text-lead font-black">{member.name}</p>
            <p className="text-caption text-muted-on-cream">{roleOf(member)}</p>
          </figcaption>
        </figure>
        <div className="flex min-w-0 flex-col gap-4">
          <label htmlFor="cast-name" className="flex flex-col gap-1">
            <span className="font-display text-label font-bold">{t('wizard.castName')}</span>
            <Input
              id="cast-name"
              value={member.name}
              maxLength={CREATE_TEXT_LIMITS.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <label htmlFor="cast-bio" className="flex flex-col gap-1">
            <span className="font-display text-label font-bold">{t('wizard.castBio')}</span>
            <TextArea
              id="cast-bio"
              rows={4}
              maxLength={CREATE_TEXT_LIMITS.bio}
              value={member.bio}
              onChange={(e) => update({ bio: e.target.value })}
            />
          </label>
          <fieldset>
            <legend className="mb-1 font-display text-label font-bold">
              {t('wizard.castAvatar')}
            </legend>
            <div className="grid grid-cols-4 gap-2">
              {AVATAR_OPTIONS.map((id, option) => (
                <Button
                  key={id}
                  variant="image"
                  aria-pressed={member.portraitAssetId === id}
                  aria-label={`${t('wizard.castAvatar')} ${option + 1}`}
                  type="button"
                  onClick={() => update({ portraitAssetId: id })}
                >
                  <Portrait
                    id={id}
                    className="aspect-square w-full bg-paper object-cover object-top"
                  />
                </Button>
              ))}
            </div>
          </fieldset>
        </div>
      </section>
    </div>
  )
}
