import type { CreatorFrame, StoryStanding } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { CreatorFace } from './CreatorFace.tsx'
import { fetchCatalogStanding, fetchStanding, setCatalogHeart, setHeart } from './creatorsApi.ts'
import { GiftButton } from './GiftButton.tsx'
import { penNameIn, penNameOfStory } from './penNames.ts'
import { FollowButton, HeartButton } from './Toggles.tsx'
import { useLoaded } from './useLoaded.ts'

/** Who made this story, and the ways to tell them it was good. */
export function StandingBar({ slug }: { slug: string }) {
  const [standing] = useLoaded<StoryStanding>(() => fetchStanding(slug), slug)
  if (!standing || standing === 'failed') return null
  const save = (isOn: boolean) => setHeart(slug, isOn)
  return <Credits by={standing.creator} standing={standing} here={`/s/${slug}`} onHeart={save} />
}

/** The same for a story of the game. Its name is known before the totals are. */
export function CatalogStandingBar({ story, here }: { story: string; here: string }) {
  const { i18n } = useTranslation()
  const locale = normalizeLocale(i18n.language)
  const [standing] = useLoaded<StoryStanding>(
    () => fetchCatalogStanding(story, locale),
    `${story} ${locale}`,
  )
  const pen = penNameOfStory(story)
  if (!pen) return null
  const known = standing && standing !== 'failed' ? standing : null
  const by = { ...pen, ...penNameIn(pen, locale), followers: known?.creator?.followers }
  const save = (isOn: boolean) => setCatalogHeart(story, isOn)
  return <Credits by={by} standing={known} here={here} onHeart={save} isOurs />
}

interface CreditsProps {
  by: {
    id: string
    name: string
    face: string
    frame?: CreatorFrame
    followers?: number | undefined
  } | null
  standing: StoryStanding | null
  /** Where to come back to after signing in. */
  here: string
  onHeart: (isOn: boolean) => Promise<unknown>
  isOurs?: boolean
}

function Credits({ by, standing, here, onHeart, isOurs = false }: CreditsProps) {
  const { t } = useTranslation('create')
  return (
    <section
      aria-label={t('creator.by')}
      className="flex w-full flex-wrap items-center gap-3 rounded-card border-2 border-cream/15 bg-ink-soft p-3"
    >
      {by ? (
        <Link
          href={`/c/${by.id}`}
          className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-3 rounded-md hover:text-marquee focus-visible:outline-3 focus-visible:outline-cream"
        >
          <CreatorFace {...by} className="size-14" />
          <span className="min-w-0">
            <span className="block text-caption text-cream-dim">
              {t(isOurs ? 'creator.byTeam' : 'creator.byPlayer')}
            </span>
            <strong className="line-clamp-1 font-display text-lead">{by.name}</strong>
            {by.followers !== undefined && (
              <span className="block text-caption text-cream-dim">
                {t('creator.followers', { count: by.followers })}
              </span>
            )}
          </span>
        </Link>
      ) : (
        <p className="flex-1 basis-56 text-label text-cream-dim">{t('creator.unnamed')}</p>
      )}
      {standing && <Reactions by={by} standing={standing} here={here} onHeart={onHeart} />}
    </section>
  )
}

function Reactions({
  by,
  standing: { hearts, isHearted, isFollowing, isMine, gift },
  here,
  onHeart,
}: Omit<CreditsProps, 'standing' | 'isOurs'> & { standing: StoryStanding }) {
  const { t } = useTranslation('create')
  if (isMine)
    return <p className="text-label text-cream-dim">{t('creator.mineHearts', { count: hearts })}</p>
  return (
    <div className="flex flex-wrap items-center gap-2">
      <HeartButton hearts={hearts} isHearted={isHearted} here={here} onSave={onHeart} />
      {by && <FollowButton creator={by.id} isFollowing={isFollowing} here={here} />}
      {by && gift && <GiftButton creator={by.id} name={by.name} price={gift} here={here} />}
    </div>
  )
}
