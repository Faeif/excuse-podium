import { assetUrl, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Pill } from '../../ui/Pill.tsx'
import { StageFrame } from '../../ui/StageFrame.tsx'

interface PosterMember {
  id: string
  name: string
  about: string
  portrait: string
  isLead?: boolean
}

interface StoryPosterProps {
  title: string
  tagline: string
  backdrop: string
  /** The one thing a player has to know before starting. */
  note: string
  cast: readonly PosterMember[]
  /** Who drew it, when its creator brought the pictures. */
  credit?: string | null
  badge?: string | undefined
  children: ReactNode
}

/** What a shared link opens: the story, who is in it, and how to start. */
export function StoryPoster(props: StoryPosterProps) {
  const { title, tagline, backdrop, note, cast, credit, badge, children } = props
  return (
    <StageFrame fullBleed>
      <article className="relative isolate flex flex-1 flex-col justify-end overflow-hidden">
        {hasAsset(backdrop) && (
          <img
            src={assetUrl(backdrop, 1536)}
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover"
          />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/85 to-ink/70 md:via-ink/80 md:to-ink/20" />
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-40 pb-28 sm:px-6 md:pb-12">
          <header className="max-w-3xl">
            {badge && <Pill tone="onair">{badge}</Pill>}
            <h1 className="font-display text-display font-black text-balance text-cream sm:text-hero">
              {keepThaiWords(title)}
            </h1>
            <p className="mt-2 text-lead text-balance text-marquee">{keepThaiWords(tagline)}</p>
          </header>
          <p className="max-w-3xl rounded-lg border-3 border-ink bg-marquee p-5 font-display text-title font-bold text-balance text-ink shadow-offset-onair">
            {keepThaiWords(note)}
          </p>
          <ul className="grid gap-4 md:grid-cols-3">
            {cast.map((member, index) => (
              <PosterCast key={member.id} member={member} index={index} />
            ))}
          </ul>
          {credit && <p className="text-label text-cream-dim">{credit}</p>}
          <div className="flex flex-wrap gap-3">{children}</div>
        </div>
      </article>
    </StageFrame>
  )
}

function PosterCast({ member, index }: { member: PosterMember; index: number }) {
  return (
    <motion.li
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22, delay: index * 0.08 }}
      className="flex items-center gap-4 rounded-lg border-2 border-cream/20 bg-ink-soft p-4"
    >
      {hasAsset(member.portrait) && (
        <img
          src={assetUrl(member.portrait, 256)}
          alt=""
          width={256}
          height={256}
          className={`rounded-pill border-3 object-cover object-top ${member.isLead ? 'size-24 border-marquee' : 'size-16 border-logic'}`}
        />
      )}
      <div className="min-w-0">
        <h2 className="font-display text-lead font-bold text-cream">{member.name}</h2>
        <p className="text-body text-cream-dim">{keepThaiWords(member.about)}</p>
      </div>
    </motion.li>
  )
}
