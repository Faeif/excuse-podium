import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Pill } from '../../ui/Pill.tsx'
import { StageFrame } from '../../ui/StageFrame.tsx'
import { CastCard, StoryColumns, StoryCover } from '../story-page/StoryParts.tsx'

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
  /** Who made it. */
  by?: ReactNode
  /** The ways to start. */
  children: ReactNode
  /** What comes under it all, over the whole width. */
  after?: ReactNode
}

/** What a shared link opens: the story, who made it, how to start and who is in it. */
export function StoryPoster(props: StoryPosterProps) {
  const { title, tagline, backdrop, note, cast, credit, badge, by, children, after } = props
  const { t } = useTranslation()
  const lead = cast.find(({ isLead }) => isLead) ?? cast[0]
  return (
    <StageFrame wide>
      <article className="flex flex-col gap-10">
        <StoryColumns
          cover={<StoryCover backdrop={backdrop} {...(lead && { portrait: lead.portrait })} />}
        >
          <header className="flex flex-col items-start gap-4">
            {badge && <Pill tone="onair">{badge}</Pill>}
            <h1 className="font-display text-display font-black text-balance text-cream italic">
              {keepThaiWords(title)}
            </h1>
            <p className="text-lead text-balance text-cream">{keepThaiWords(tagline)}</p>
            <p className="text-body text-balance text-cream-dim">{keepThaiWords(note)}</p>
            <div className="flex w-full flex-wrap gap-3">{children}</div>
            {by}
          </header>
          <section aria-labelledby="story-cast" className="flex flex-col gap-4">
            <h2 id="story-cast" className="font-display text-heading font-bold text-cream">
              {t('pages.catalog.castHeading')}
            </h2>
            <ul className="grid gap-4 xl:grid-cols-2">
              {cast.map(({ id, name, about, portrait }) => (
                <CastCard key={id} name={name} about={about} portrait={portrait} />
              ))}
            </ul>
            {credit && <p className="text-label text-cream-dim">{credit}</p>}
          </section>
        </StoryColumns>
        {after}
      </article>
    </StageFrame>
  )
}
