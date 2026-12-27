import { assetSrcSet, assetUrl, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import type { StageView } from '../../content.ts'

/** Stage specs name the character; pose-keyed sheets append `.neutral`, single portraits use the asset directly. */
export function castPortrait(asset: string, minWidth: number): string | null {
  const poseId = `${asset}.neutral`
  if (hasAsset(poseId)) return assetUrl(poseId, minWidth)
  return hasAsset(asset) ? assetUrl(asset, minWidth) : null
}

/** Cutouts standing side by side, lead in front. Decorative: names are always rendered as text nearby. */
function CastLineup({ stage }: { stage: StageView }) {
  const [lead, ...others] = stage.spec.cast
  if (!lead) return null
  const lineup = [others[0], lead, ...others.slice(1)].filter((member) => member !== undefined)
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none mx-auto flex h-52 w-full max-w-2xl items-end justify-center overflow-hidden px-4 max-lg:mask-b-from-80% sm:h-80 lg:order-2 lg:h-auto lg:self-end lg:px-0"
    >
      {lineup.map(({ id, asset }, index) => {
        const src = castPortrait(asset, 512)
        const isLead = id === lead.id
        return (
          src && (
            <motion.img
              key={id}
              src={src}
              alt=""
              width={512}
              height={512}
              initial={{ y: '30%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 20, delay: index * 0.07 }}
              className={`h-auto shrink-0 ${isLead ? 'z-10 w-1/2 lg:w-[68%]' : 'w-2/5 lg:w-1/2'} ${index > 0 ? '-ml-10 lg:-ml-28' : ''}`}
            />
          )
        )
      })}
    </div>
  )
}

/** Backdrop with the cast on stage; copy sits below on phones and beside them on desktop. */
export function EpisodeBanner({
  stage,
  className,
  children,
}: {
  stage: StageView
  className: string
  children: ReactNode
}) {
  const { backdrop } = stage.spec
  return (
    <section
      className={`relative isolate grid overflow-hidden rounded-lg bg-ink-soft lg:min-h-112 lg:grid-cols-[1.1fr_1fr] ${className}`}
    >
      {hasAsset(backdrop) && (
        <motion.img
          src={assetUrl(backdrop, 1536)}
          srcSet={assetSrcSet(backdrop)}
          sizes="(min-width: 1152px) 1104px, 100vw"
          alt={stage.text.title}
          fetchPriority="high"
          initial={{ scale: 1.08 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className="absolute inset-0 -z-10 h-52 w-full object-cover sm:h-80 lg:h-full"
        />
      )}
      <div className="absolute inset-x-0 top-0 -z-10 h-52 bg-gradient-to-b from-transparent via-transparent to-ink-soft sm:h-80 lg:h-full lg:bg-gradient-to-r lg:from-ink lg:via-ink/80 lg:to-transparent" />
      <CastLineup stage={stage} />
      <div className="relative z-10 flex flex-col items-start justify-center gap-4 p-5 sm:p-8 lg:order-1">
        {children}
      </div>
    </section>
  )
}

export function CastAvatar({ asset, className }: { asset: string; className: string }) {
  const src = castPortrait(asset, 512)
  if (!src) return null
  return (
    <span className={`inline-flex shrink-0 overflow-hidden bg-cream-warm ${className}`}>
      <img
        src={src}
        alt=""
        width={512}
        height={512}
        loading="lazy"
        className="size-full origin-top scale-150 object-cover object-top"
      />
    </span>
  )
}
