import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import type { CreateDraftState, DraftCastMember } from './EpisodeCreateWizard.tsx'

export function Portrait({ id, className }: { id: string; className: string }) {
  if (!hasAsset(id)) return null
  return <img src={assetUrl(id as AssetId, 768)} alt="" className={className} />
}

/** The episode as the room will see it, updated while it is being written. */
export function DraftPreview({
  draft: { title, tagline, backdropAssetId, cast },
  onEditCast,
}: {
  draft: CreateDraftState
  onEditCast: () => void
}) {
  const { t } = useTranslation('create')
  const [lead, left, right] = cast
  const lineup = [left, lead, right].filter((member): member is DraftCastMember => Boolean(member))
  return (
    <aside aria-label={t('preview.label')} className="flex flex-col gap-4">
      <figure className="relative isolate aspect-[16/10] overflow-hidden rounded-lg border-3 border-ink bg-ink shadow-offset-logic">
        <AnimatePresence>
          <motion.div
            key={backdropAssetId}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0"
          >
            <Portrait
              id={backdropAssetId}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </motion.div>
        </AnimatePresence>
        <div className="absolute inset-x-0 bottom-0 flex h-3/4 items-end justify-center">
          {lineup.map((member) => (
            <Portrait
              key={`${member.id}-${member.portraitAssetId}`}
              id={member.portraitAssetId}
              className={`w-auto object-contain object-bottom ${member === lead ? 'z-10 -mx-6 h-full' : 'h-4/5'}`}
            />
          ))}
        </div>
        <figcaption className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-ink via-ink/80 to-transparent px-4 pt-12 pb-3">
          <p className="line-clamp-2 font-display text-title font-black text-balance break-words">
            {title || t('wizard.untitled')}
          </p>
          <p className="line-clamp-1 text-label">{tagline}</p>
        </figcaption>
      </figure>
      <button
        type="button"
        aria-label={t('preview.editCast')}
        onClick={onEditCast}
        className="cursor-pointer rounded-card border-2 border-cream/15 bg-ink-soft p-3 text-left hover:border-cream/40 focus-visible:outline-3 focus-visible:outline-cream"
      >
        <span className="mb-2 flex items-center justify-between font-display text-label font-bold">
          {t('wizard.castHeading')}
          <span className="text-marquee">{t('preview.edit')}</span>
        </span>
        {cast.map((member) => (
          <span key={member.id} className="flex items-center gap-3 py-1.5">
            <Portrait
              id={member.portraitAssetId}
              className="size-11 shrink-0 rounded-md border-2 border-cream/20 bg-cream object-cover object-top"
            />
            <span className="min-w-0">
              <span className="block truncate font-display text-body font-bold">{member.name}</span>
              <span className="block truncate text-caption text-cream-dim">{member.bio}</span>
            </span>
          </span>
        ))}
      </button>
    </aside>
  )
}
