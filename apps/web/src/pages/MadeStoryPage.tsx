import type { StoryPoster as Poster } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { AgeGate } from '../features/age/AgeGate.tsx'
import { MadeShelf } from '../features/community/MadeShelf.tsx'
import { ReportStory } from '../features/community/ReportStory.tsx'
import { fetchPoster } from '../features/create/madeStories.ts'
import { StoryPoster } from '../features/create/StoryPoster.tsx'
import { StandingBar } from '../features/creators/StandingBar.tsx'
import { CommentSection } from '../features/social/CommentSection.tsx'
import { SoloPlayLinks } from '../features/solo/SoloPlayLinks.tsx'
import { Curtain } from '../ui/Curtain.tsx'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'
import { NotFoundPage } from './NotFoundPage.tsx'

type Loaded = { status: 'loading' | 'missing' | 'failed' } | { status: 'ready'; story: Poster }

/** The page behind the link of a story somebody made. */
export function MadeStoryPage() {
  const { slug } = useParams<{ slug: string }>()
  const { t } = useTranslation('create')
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the retry trigger
  useEffect(() => {
    let current = true
    setLoaded({ status: 'loading' })
    fetchPoster(slug).then(
      (story) => current && setLoaded(story ? { status: 'ready', story } : { status: 'missing' }),
      () => current && setLoaded({ status: 'failed' }),
    )
    return () => {
      current = false
    }
  }, [slug, attempt])

  if (loaded.status === 'missing') return <NotFoundPage />
  if (loaded.status === 'failed') {
    return (
      <StageFrame>
        <div role="alert" className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="font-display text-title font-bold text-cream">{t('shared.failed')}</p>
          <Button onClick={() => setAttempt((count) => count + 1)}>{t('shared.retry')}</Button>
        </div>
      </StageFrame>
    )
  }
  return (
    <>
      <Curtain label={t('shared.loading')} isOpen={loaded.status === 'ready'} />
      {loaded.status === 'ready' && <MadeStory slug={slug} story={loaded.story} />}
    </>
  )
}

function MadeStory({ slug, story }: { slug: string; story: Poster }) {
  const { t } = useTranslation('create')
  const [copied, setCopied] = useState(false)
  const copyShare = () => {
    const url = `${window.location.origin}/stories/${slug}/play`
    navigator.clipboard
      .writeText(url)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2500)
      })
      .catch(() => undefined)
  }
  const links = (
    <>
      <SoloPlayLinks
        storyId={slug}
        after={story.part && { id: story.part.after, title: story.part.title }}
      />
      <Link
        href={`/chat?story=${encodeURIComponent(slug)}&kind=soul_rp`}
        className={`${buttonClass('secondary', 'lg')} max-sm:w-full`}
      >
        {t('v8.made.chatCharacter', { ns: 'studio' })}
      </Link>
      {!story.adult && !story.part && (
        <Button variant="secondary" size="lg" className="max-sm:w-full" onClick={copyShare}>
          {t(copied ? 'preview.linkCopied' : 'preview.shareLink', { ns: 'solo' })}
        </Button>
      )}
      {story.party && (
        <Link
          href={`/room/new/setup?stage=${slug}`}
          className={`${buttonClass('secondary', 'lg')} max-sm:w-full`}
        >
          {t('made.party')}
        </Link>
      )}
      <Link
        href={story.remix ? `/create/new?from=${slug}` : '/create'}
        className={`${buttonClass('ghost', 'lg')} max-sm:w-full`}
      >
        {t(story.remix ? 'made.remix' : 'shared.makeYourOwn')}
      </Link>
    </>
  )
  return (
    <StoryPoster
      {...story}
      note={t('made.note', { count: story.endings })}
      badge={story.adult ? t('age.badge') : undefined}
      credit={
        story.artists.length > 0 ? t('made.artists', { names: story.artists.join(', ') }) : null
      }
      by={
        <>
          <StandingBar slug={slug} />
          {story.basedOn && (
            <Link
              href={`/s/${story.basedOn.slug}`}
              className="flex min-h-11 items-center text-label text-cream-dim underline"
            >
              {t('made.basedOn', { title: story.basedOn.title })}
            </Link>
          )}
        </>
      }
      after={
        <>
          <CommentSection targetKind="story" targetId={slug} />
          <MadeShelf title={t('wall.more')} without={slug} />
          <ReportStory slug={slug} />
        </>
      }
    >
      {story.adult ? <AgeGate here={`/s/${slug}`}>{links}</AgeGate> : links}
    </StoryPoster>
  )
}
