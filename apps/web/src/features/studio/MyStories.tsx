import { assetUrl, hasAsset } from '@ep/assets'
import type { StoryCard } from '@ep/contracts'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { RowBones } from '../../ui/Bones.tsx'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Pill, type PillTone } from '../../ui/Pill.tsx'
import { ago } from '../connections/AppStatus.tsx'
import { deleteMyStory, fetchMyStories } from '../create/madeStories.ts'
import { PlaysDialog } from './PlaysDialog.tsx'

export const STORY_ROWS = 'grid gap-3'

/** Everything this account has written, or `empty` when that is nothing. */
export function MyStories({ empty = null }: { empty?: ReactNode }) {
  const { t } = useTranslation(['studio', 'create'])
  const [stories, setStories] = useState<StoryCard[] | 'loading' | 'failed'>('loading')
  useEffect(() => {
    let current = true
    fetchMyStories().then(
      (loaded) => current && setStories(loaded),
      () => current && setStories('failed'),
    )
    return () => {
      current = false
    }
  }, [])
  if (stories === 'failed') return <p role="alert">{t('mine.failed')}</p>
  if (stories === 'loading')
    return <RowBones label={t('mine.loading', { ns: 'create' })} count={4} className={STORY_ROWS} />
  if (stories.length === 0) return empty
  return (
    <section aria-labelledby="my-stories" className="flex flex-col gap-4">
      <h2 id="my-stories" className="font-display text-heading font-black italic">
        {t('mine.heading')}
      </h2>
      <ul className={STORY_ROWS}>
        {stories.map((story) => (
          <StoryRow
            key={story.id}
            story={story}
            onDeleted={() => setStories(stories.filter(({ id }) => id !== story.id))}
          />
        ))}
      </ul>
    </section>
  )
}

const TONE: Record<StoryCard['listing'], PillTone> = {
  link: 'ink',
  waiting: 'chaos',
  listed: 'saved',
  refused: 'onair',
  blocked: 'onair',
}

function StoryRow({ story, onDeleted }: { story: StoryCard; onDeleted: () => void }) {
  const { t, i18n } = useTranslation(['create', 'studio'])
  const [link, setLink] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [removal, setRemoval] = useState<'idle' | 'confirm' | 'pending' | 'failed'>('idle')
  const [showsPlays, setShowsPlays] = useState(false)
  const { id, slug, title, backdrop, version, plays, hearts, listing, updatedAt } = story
  const share = () =>
    navigator.clipboard.writeText(`${window.location.origin}/s/${slug}`).then(
      () => setLink('copied'),
      () => setLink('failed'),
    )
  const remove = async () => {
    if (removal !== 'confirm') return setRemoval('confirm')
    setRemoval('pending')
    try {
      await deleteMyStory(id)
      onDeleted()
    } catch {
      setRemoval('failed')
    }
  }
  return (
    <li className="flex gap-4 rounded-card border-2 border-cream/15 bg-ink-soft p-3 md:items-center">
      {hasAsset(backdrop) && (
        <img
          src={assetUrl(backdrop, 256)}
          alt=""
          className="aspect-square w-20 shrink-0 self-start rounded-md object-cover md:aspect-video md:w-40"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-4">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <h3 className="line-clamp-2 font-display text-lead font-bold">
            {title || t('studio:empty.title')}
          </h3>
          <Pill tone={version ? TONE[listing] : 'cream'}>
            {t(version ? `studio:mine.${listing}` : 'studio:mine.draft')}
          </Pill>
          <p className="text-caption text-cream-dim">
            {version !== null && `${t('create:wall.plays', { count: plays })} · ♥ ${hearts} · `}
            {t('studio:mine.edited', { when: ago(updatedAt, i18n.language) })}
          </p>
        </div>
        {(removal === 'failed' || link === 'failed') && (
          <p role="alert" className="text-caption font-bold text-onair">
            {t(removal === 'failed' ? 'create:wizard.errorDelete' : 'create:mine.copyFailed')}
          </p>
        )}
        <div className="flex flex-wrap gap-2 md:max-w-md md:justify-end">
          <Link href={`/create/${id}`} className={buttonClass('primary', 'sm')}>
            {t('studio:mine.edit')}
          </Link>
          {version && (
            <>
              <Link href={`/s/${slug}`} className={buttonClass('secondary', 'sm')}>
                {t('create:wizard.openEpisode')}
              </Link>
              <Button size="sm" variant="secondary" onClick={() => void share()}>
                {t(link === 'copied' ? 'create:wizard.copiedLink' : 'create:mine.share')}
              </Button>
              <Link href={`/create/new?partOf=${id}`} className={buttonClass('secondary', 'sm')}>
                {t('studio:part.write')}
              </Link>
              <Button size="sm" variant="secondary" onClick={() => setShowsPlays(true)}>
                {t('studio:plays.open')}
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant={removal === 'confirm' ? 'danger' : 'ghost'}
            disabled={removal === 'pending'}
            onClick={() => void remove()}
          >
            {t(
              removal === 'confirm' ? 'create:wizard.deleteConfirm' : 'create:wizard.deleteEpisode',
            )}
          </Button>
        </div>
      </div>
      {showsPlays && <PlaysDialog id={id} title={title} onClose={() => setShowsPlays(false)} />}
    </li>
  )
}
