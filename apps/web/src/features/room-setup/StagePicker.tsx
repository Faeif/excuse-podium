import { assetUrl, hasAsset } from '@ep/assets'
import { type CatalogSummaryItem, UNCHAINED_SEASON_ID } from '@ep/contracts'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import type { StageView } from '../../content.ts'
import { resolveCastRigAsset } from '../../stage/CastRig.tsx'
import { ActorAvatar } from '../../stage/renderers/ActorAvatar.tsx'
import { plateForStagePreset } from '../../stage/renderers/stagePlates.ts'
import { IconSearch } from '../../ui/ExploreIcons.tsx'

const ENTRANCE = { type: 'spring', stiffness: 220, damping: 22 } as const

function backdropUrl(stage: StageView, width: number) {
  const { backdrop } = stage.spec
  return assetUrl(hasAsset(backdrop) ? backdrop : 'backdrop.game-show-stage', width)
}

function castUrl({ spec }: StageView, member: StageView['spec']['cast'][number]) {
  return resolveCastRigAsset(spec.id, member.id, 'neutral', member.asset)?.src
}

export function StagePoster({
  stage,
  catalogItem,
}: {
  stage?: StageView
  catalogItem?: CatalogSummaryItem
}) {
  const { i18n } = useTranslation()
  if (catalogItem) {
    const plate = plateForStagePreset(catalogItem.stagePreset)
    const bg =
      plate ??
      (hasAsset(catalogItem.primaryBackdropId)
        ? catalogItem.primaryBackdropId
        : 'backdrop.game-show-stage')
    const hasProcedural = Boolean(
      catalogItem.actorPreview && catalogItem.actorPreview.kind !== 'portrait',
    )
    const title = pickLocale(i18n.language, catalogItem.titleTh, catalogItem.titleEn)
    const hook = pickLocale(i18n.language, catalogItem.hookTh, catalogItem.hookEn)
    return (
      <figure className="relative isolate aspect-[16/10] overflow-hidden rounded-lg border-3 border-ink bg-ink shadow-offset-logic">
        <img
          src={assetUrl(bg, 1024)}
          alt=""
          className="absolute inset-0 h-full w-full object-cover brightness-85"
        />
        <div className="absolute inset-x-0 bottom-0 flex h-4/5 items-end justify-center">
          {hasProcedural ? (
            <ActorAvatar
              visual={catalogItem.actorPreview}
              portrait={catalogItem.leadAssetId}
              alt=""
              pose="neutral"
              className="h-full w-3/5 object-contain object-bottom drop-shadow-lg"
            />
          ) : (
            hasAsset(catalogItem.leadAssetId) && (
              <img
                src={assetUrl(catalogItem.leadAssetId, 512)}
                alt=""
                className="h-full w-auto object-contain object-bottom"
              />
            )
          )}
        </div>
        <figcaption className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-ink via-ink/85 to-transparent px-4 pt-12 pb-3">
          <p className="font-display text-title font-black text-balance text-cream">{title}</p>
          <p className="line-clamp-2 text-label text-cream-dim">{hook}</p>
        </figcaption>
      </figure>
    )
  }
  if (!stage) return null
  const [lead, left, right] = stage.spec.cast
  const lineup = [left, lead, right].filter((member) => member !== undefined)
  return (
    <figure className="relative isolate aspect-[16/10] overflow-hidden rounded-lg border-3 border-ink bg-ink shadow-offset-logic">
      <AnimatePresence>
        <motion.div
          key={stage.spec.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0"
        >
          <img
            src={backdropUrl(stage, 1024)}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 flex h-3/4 items-end justify-center">
            {lineup.map((member, index) => {
              const src = castUrl(stage, member)
              if (!src) return null
              return (
                <motion.img
                  key={member.id}
                  src={src}
                  alt=""
                  initial={{ y: '40%' }}
                  animate={{ y: 0 }}
                  transition={{ ...ENTRANCE, delay: index * 0.06 }}
                  className={`w-auto object-contain object-bottom ${member === lead ? 'z-10 -mx-12 h-full' : 'h-4/5'}`}
                />
              )
            })}
          </div>
        </motion.div>
      </AnimatePresence>
      <figcaption className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-ink via-ink/80 to-transparent px-4 pt-12 pb-3">
        <p className="font-display text-title font-black text-balance text-cream">
          {stage.text.title}
        </p>
        <p className="text-label text-cream">{stage.text.tagline}</p>
      </figcaption>
    </figure>
  )
}

type StageTab = 'party' | 'unchained' | 'all'

export function StageThumbnails({
  options,
  catalogItems = [],
  selected,
  onSelect,
}: {
  options: readonly StageView[]
  catalogItems?: readonly CatalogSummaryItem[]
  selected: string
  onSelect: (id: string) => void
}) {
  const { t, i18n } = useTranslation()
  const [tab, setTab] = useState<StageTab>(() => {
    if (options.some(({ spec }) => spec.id === selected)) return 'party'
    const matched = catalogItems.find((c) => c.id === selected)
    return matched?.seasonId === UNCHAINED_SEASON_ID ? 'unchained' : 'all'
  })
  const [query, setQuery] = useState('')

  const unchainedItems = useMemo(
    () => catalogItems.filter((item) => item.seasonId === UNCHAINED_SEASON_ID),
    [catalogItems],
  )
  const filteredCatalog = useMemo(() => {
    const base = tab === 'unchained' ? unchainedItems : catalogItems
    const needle = query.trim().toLowerCase()
    if (!needle) return base
    return base.filter((item) =>
      [item.titleTh, item.titleEn, item.leadNameTh, item.leadNameEn, ...(item.tags ?? [])].some(
        (text) => text.toLowerCase().includes(needle),
      ),
    )
  }, [tab, unchainedItems, catalogItems, query])

  const tabs: { id: StageTab; label: string; count: number }[] = [
    { id: 'party', label: t('pages.roomSetup.tabParty'), count: options.length },
    ...(unchainedItems.length > 0
      ? [
          {
            id: 'unchained' as const,
            label: t('pages.roomSetup.tabUnchained'),
            count: unchainedItems.length,
          },
        ]
      : []),
    ...(catalogItems.length > 0
      ? [{ id: 'all' as const, label: t('pages.roomSetup.tabAll'), count: catalogItems.length }]
      : []),
  ]

  return (
    <fieldset className="rounded-card border-2 border-cream/20 bg-ink-soft p-3">
      <legend className="sr-only">{t('pages.roomSetup.pickStageLabel')}</legend>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <p aria-hidden="true" className="font-display text-label font-bold">
          {t('pages.roomSetup.pickStageLabel')}
        </p>
        {tabs.length > 1 && (
          <div className="flex flex-wrap gap-1 rounded-pill bg-ink p-0.5">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`cursor-pointer rounded-pill px-2.5 py-1 font-display text-micro font-bold transition-colors focus-visible:outline-2 focus-visible:outline-cream ${
                  tab === item.id ? 'bg-marquee text-ink' : 'text-cream-dim hover:text-cream'
                }`}
              >
                {item.label} ({item.count})
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'all' && (
        <div className="relative mb-2.5">
          <IconSearch
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-cream-dim"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('pages.roomSetup.searchStagesPlaceholder')}
            aria-label={t('pages.roomSetup.searchStagesPlaceholder')}
            className="min-h-9 w-full rounded-pill border border-cream/15 bg-ink pr-3 pl-8 text-caption text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
          />
        </div>
      )}

      {tab === 'party' ? (
        <div className="grid grid-cols-3 gap-2 @min-[52rem]:grid-cols-4 @min-[52rem]:gap-1.5">
          {options.map((stage) => {
            const chosen = stage.spec.id === selected
            const lead = stage.spec.cast[0]
            const src = lead && castUrl(stage, lead)
            return (
              <button
                key={stage.spec.id}
                type="button"
                aria-pressed={chosen}
                onClick={() => onSelect(stage.spec.id)}
                className={`flex min-w-0 cursor-pointer flex-col gap-1 rounded-md p-1 text-left focus-visible:outline-3 focus-visible:outline-cream disabled:opacity-50 ${chosen ? 'bg-marquee text-ink' : 'text-cream-dim hover:bg-cream/10'}`}
              >
                <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-sm">
                  <img
                    src={backdropUrl(stage, 512)}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  {src && (
                    <img
                      src={src}
                      alt=""
                      loading="lazy"
                      className="absolute inset-x-0 -bottom-1/3 mx-auto h-[120%] object-contain"
                    />
                  )}
                </span>
                <span className="line-clamp-2 px-0.5 font-display text-caption font-bold">
                  {stage.text.title}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto pr-1 @min-[52rem]:grid-cols-4 @min-[52rem]:gap-1.5 [scrollbar-width:thin]">
          {filteredCatalog.map((item) => {
            const chosen = item.id === selected
            const plate = plateForStagePreset(item.stagePreset)
            const bg =
              plate ??
              (hasAsset(item.primaryBackdropId)
                ? item.primaryBackdropId
                : 'backdrop.game-show-stage')
            const hasProcedural = Boolean(
              item.actorPreview && item.actorPreview.kind !== 'portrait',
            )
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={chosen}
                onClick={() => onSelect(item.id)}
                className={`flex min-w-0 cursor-pointer flex-col gap-1 rounded-md p-1 text-left focus-visible:outline-3 focus-visible:outline-cream disabled:opacity-50 ${chosen ? 'bg-marquee text-ink' : 'text-cream-dim hover:bg-cream/10'}`}
              >
                <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-sm bg-ink">
                  <img
                    src={assetUrl(bg, 512)}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  {hasProcedural ? (
                    <ActorAvatar
                      visual={item.actorPreview}
                      portrait={item.leadAssetId}
                      alt=""
                      pose="neutral"
                      className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-[95%] w-[85%] object-contain object-bottom"
                    />
                  ) : (
                    hasAsset(item.leadAssetId) && (
                      <img
                        src={assetUrl(item.leadAssetId, 256)}
                        alt=""
                        loading="lazy"
                        className="absolute inset-x-0 -bottom-1/4 mx-auto h-[110%] object-contain"
                      />
                    )
                  )}
                </span>
                <span className="line-clamp-2 px-0.5 font-display text-caption font-bold">
                  {pickLocale(i18n.language, item.titleTh, item.titleEn)}
                </span>
              </button>
            )
          })}
          {filteredCatalog.length === 0 && (
            <p className="col-span-full py-6 text-center text-caption text-cream-dim">
              {t('pages.catalog.empty')}
            </p>
          )}
        </div>
      )}
    </fieldset>
  )
}
