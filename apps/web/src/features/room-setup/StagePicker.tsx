import { assetUrl, hasAsset } from '@ep/assets'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import type { StageView } from '../../content.ts'
import { resolveCastRigAsset } from '../../stage/CastRig.tsx'

const ENTRANCE = { type: 'spring', stiffness: 220, damping: 22 } as const

function backdropUrl(stage: StageView, width: number) {
  const { backdrop } = stage.spec
  return assetUrl(hasAsset(backdrop) ? backdrop : 'backdrop.game-show-stage', width)
}

function castUrl({ spec }: StageView, member: StageView['spec']['cast'][number]) {
  return resolveCastRigAsset(spec.id, member.id, 'neutral', member.asset)?.src
}

export function StagePoster({ stage }: { stage: StageView }) {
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

export function StageThumbnails({
  options,
  selected,
  onSelect,
}: {
  options: readonly StageView[]
  selected: string
  onSelect: (id: string) => void
}) {
  const { t } = useTranslation()
  return (
    <fieldset className="rounded-card border-2 border-cream/20 bg-ink-soft p-3">
      <legend className="sr-only">{t('pages.roomSetup.pickStageLabel')}</legend>
      <p aria-hidden="true" className="mb-2 font-display text-label font-bold">
        {t('pages.roomSetup.pickStageLabel')}
      </p>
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
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {src && (
                  <img
                    src={src}
                    alt=""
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
    </fieldset>
  )
}
