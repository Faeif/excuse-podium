import { assetUrl, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Link } from 'wouter'
import { keepThaiWords } from '../lib/thaiWrap.ts'

const MotionLink = motion.create(Link)

interface PosterLinkProps {
  href: string
  title: string
  hook: string
  backdrop: string
  portrait: string
  /** What the character says when somebody points at the poster or holds it. */
  line?: string | undefined
  /** Who made it. */
  by?: string | null
  /** Their face, next to the name. */
  face?: ReactNode
  /** What lies over the picture. */
  children?: ReactNode
}

/** A story as a poster: its place, its main character, and what it is about. */
export function PosterLink({
  href,
  title,
  hook,
  backdrop,
  portrait,
  line,
  by,
  face,
  children,
}: PosterLinkProps) {
  return (
    <MotionLink
      href={href}
      initial="rest"
      animate="rest"
      whileHover="lift"
      whileFocus="lift"
      whileTap="lift"
      variants={{ rest: { y: 0 }, lift: { y: -6 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 22 }}
      className="group flex flex-col gap-2 rounded-card focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-cream"
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-card border-2 border-cream/15 bg-ink-soft transition-colors group-hover:border-marquee">
        {hasAsset(backdrop) && (
          <img
            src={assetUrl(backdrop, 512)}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover brightness-75"
          />
        )}
        {hasAsset(portrait) && (
          <motion.img
            src={assetUrl(portrait, 512)}
            alt=""
            loading="lazy"
            variants={{ rest: { scale: 1 }, lift: { scale: 1.06 } }}
            className="absolute inset-x-0 bottom-0 mx-auto h-[88%] origin-bottom object-contain"
          />
        )}
        {line && (
          <motion.span
            aria-hidden="true"
            variants={{ rest: { opacity: 0, scale: 0.6 }, lift: { opacity: 1, scale: 1 } }}
            className="absolute inset-x-2 top-2 z-10 line-clamp-4 origin-bottom rounded-md border-2 border-ink bg-cream px-2 py-1.5 font-display text-caption font-bold text-ink"
          >
            {keepThaiWords(line)}
          </motion.span>
        )}
        {children}
      </div>
      <h3 className="font-display text-label font-bold text-balance text-cream">
        {keepThaiWords(title)}
      </h3>
      {by && (
        <p className="-mt-1 flex items-center gap-1.5 text-caption font-bold text-marquee">
          {face}
          <span className="line-clamp-1">{by}</span>
        </p>
      )}
      <p className="line-clamp-2 text-caption text-cream-dim max-sm:hidden">
        {keepThaiWords(hook)}
      </p>
    </MotionLink>
  )
}
