import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { type StageView, stagesIn } from '../../content.ts'
import { useByline } from '../creators/penNames.ts'
import { castPortrait } from '../episodes/EpisodeCast.tsx'

const MotionLink = motion.create(Link)
const LIFT = { rest: { y: 0 }, lift: { y: -6 } }

/** The places made for a room full of friends, one `li` each. */
export function StageCards() {
  const { i18n } = useTranslation()
  return stagesIn(i18n.language).map((stage) => (
    <li key={stage.spec.id}>
      <StageCard stage={stage} />
    </li>
  ))
}

function StageCard({ stage: { spec, text } }: { stage: StageView }) {
  const { t } = useTranslation()
  const by = useByline(spec.id)
  const backdrop = spec.backdrop as AssetId
  return (
    <MotionLink
      href={`/episodes/${spec.id}`}
      initial="rest"
      animate="rest"
      whileHover="lift"
      whileFocus="lift"
      variants={LIFT}
      className="group relative isolate flex aspect-video flex-col justify-end overflow-hidden rounded-card border-2 border-cream/15 p-4 transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-cream"
    >
      {hasAsset(backdrop) && (
        <img
          src={assetUrl(backdrop, 768)}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-20 size-full object-cover"
        />
      )}
      <span className="absolute inset-0 -z-20 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
      <span className="absolute inset-y-0 right-0 -z-10 flex w-3/5 items-end justify-end -space-x-14">
        {spec.cast.slice(0, 2).map(({ id, asset }) => {
          const picture = castPortrait(asset, 512)
          return (
            picture && (
              <img
                key={id}
                src={picture}
                alt=""
                loading="lazy"
                className="h-[88%] w-1/2 object-contain object-bottom transition-transform duration-300 group-hover:scale-105"
              />
            )
          )
        })}
      </span>
      <h3 className="max-w-3/5 font-display text-title font-black text-balance text-cream">
        {text.title}
      </h3>
      <p className="line-clamp-1 max-w-3/5 text-caption font-bold text-marquee">{by}</p>
      <p className="text-caption text-cream-dim">
        {t('episodes.situations', { ns: 'entry', count: spec.situations.length })}
      </p>
    </MotionLink>
  )
}
