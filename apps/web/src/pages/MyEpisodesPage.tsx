import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import {
  deleteEpisode,
  fetchLibrary,
  type Library,
  type SavedEpisode,
} from '../features/create/savedEpisodes.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import { MatchHistory } from '../features/episodes/MatchHistory.tsx'
import { MyStories, STORY_ROWS } from '../features/studio/MyStories.tsx'
import { useSession } from '../lib/auth-client.ts'
import { RowBones } from '../ui/Bones.tsx'
import { Button, buttonClass } from '../ui/Button.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { Sticker } from '../ui/Sticker.tsx'

type LibraryState = { status: 'loading' } | { status: 'failed' } | ({ status: 'ready' } & Library)

export function MyEpisodesPage() {
  const { t } = useTranslation('create')
  const { data: session, isPending } = useSession()
  const signedIn = Boolean(session?.user)

  return (
    <StageFrame>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-display text-hero font-black italic">{t('mine.heading')}</h1>
          <div className="flex flex-wrap gap-2">
            <Link href="/trophies" className={buttonClass('secondary')}>
              {t('keepsake.nav', { ns: 'solo' })}
            </Link>
            <Link href="/inbox" className={buttonClass('secondary')}>
              {t('inbox.nav', { ns: 'solo' })}
            </Link>
            {signedIn && (
              <Link href="/create" className={buttonClass('primary')}>
                <Sticker id="sticker.sparkles" size="sm" />
                {t('mine.create')}
              </Link>
            )}
          </div>
        </header>
        {isPending ? (
          <RowBones label={t('mine.loading')} count={4} className={STORY_ROWS} />
        ) : signedIn ? (
          <>
            <MyStories
              empty={
                <Prompt sticker="sticker.clapper" text={t('mine.empty')}>
                  <Link href="/create" className={buttonClass('primary', 'lg')}>
                    {t('mine.createFirst')}
                  </Link>
                </Prompt>
              }
            />
            <EpisodeLibrary />
          </>
        ) : (
          <Prompt sticker="sticker.login" text={t('mine.signedOut')}>
            <Link href={loginPath('/episodes/mine')} className={buttonClass('primary', 'lg')}>
              {t('mine.signIn')}
            </Link>
          </Prompt>
        )}
      </div>
    </StageFrame>
  )
}

function Prompt({
  sticker,
  text,
  children,
}: {
  sticker: AssetId
  text: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-card border-3 border-dashed border-cream/25 px-6 py-14 text-center">
      <Sticker id={sticker} size="lg" className="size-24!" />
      <p className="max-w-md text-lead text-balance text-cream-dim">{text}</p>
      {children}
    </div>
  )
}

function EpisodeLibrary() {
  const { t } = useTranslation('create')
  const [library, setLibrary] = useState<LibraryState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt re-runs the request on retry
  useEffect(() => {
    let current = true
    setLibrary({ status: 'loading' })
    fetchLibrary().then(
      (loaded) => current && setLibrary({ status: 'ready', ...loaded }),
      () => current && setLibrary({ status: 'failed' }),
    )
    return () => {
      current = false
    }
  }, [attempt])

  // The rows above already say that something is on its way.
  if (library.status === 'loading') return null
  if (library.status === 'failed') {
    return (
      <Prompt sticker="sticker.refresh" text={t('wizard.errorMyEpisodes')}>
        <Button onClick={() => setAttempt((n) => n + 1)}>{t('mine.retry')}</Button>
      </Prompt>
    )
  }
  const { episodes, history } = library
  const forget = (id: string) =>
    setLibrary({ ...library, episodes: episodes.filter((ep) => ep.id !== id) })
  return (
    <div className="flex flex-col gap-10">
      {episodes.length > 0 && (
        <section aria-labelledby="group-episodes" className="flex flex-col gap-4">
          <h2 id="group-episodes" className="font-display text-heading font-black italic">
            {t('mine.older')}
          </h2>
          <ul className="flex flex-col gap-4">
            {episodes.map((episode) => (
              <EpisodeRow key={episode.id} episode={episode} onDeleted={() => forget(episode.id)} />
            ))}
          </ul>
        </section>
      )}
      <MatchHistory matches={history} episodes={episodes} />
    </div>
  )
}

function EpisodeRow({ episode, onDeleted }: { episode: SavedEpisode; onDeleted: () => void }) {
  const { t } = useTranslation('create')
  const [link, setLink] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [removal, setRemoval] = useState<'idle' | 'confirm' | 'pending' | 'failed'>('idle')
  const { title, tagline, backdrop, lead, sharePath, published } = episode

  const copyLink = () =>
    navigator.clipboard.writeText(`${window.location.origin}${sharePath}`).then(
      () => setLink('copied'),
      () => setLink('failed'),
    )
  const remove = async () => {
    if (removal !== 'confirm') return setRemoval('confirm')
    setRemoval('pending')
    try {
      await deleteEpisode(episode.id)
      onDeleted()
    } catch {
      setRemoval('failed')
    }
  }

  return (
    <li className="flex flex-col gap-4 rounded-card border-2 border-cream/15 bg-ink-soft p-3 sm:flex-row sm:items-center">
      <div className="relative aspect-video overflow-hidden rounded-md bg-ink sm:w-44 sm:shrink-0">
        {backdrop && hasAsset(backdrop) && (
          <img
            src={assetUrl(backdrop, 512)}
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
        )}
        {lead && hasAsset(lead) && (
          <img
            src={assetUrl(lead, 256)}
            alt=""
            className="absolute inset-x-0 bottom-0 mx-auto h-[90%] object-contain"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-title font-bold text-balance break-words">
          {title ?? t('wizard.untitled')}
        </h2>
        {tagline && <p className="text-body text-cream-dim">{tagline}</p>}
        <p className="mt-1 text-label text-cream-dim">
          {t(published ? 'mine.public' : 'mine.draft')}
        </p>
        {(removal === 'failed' || link === 'failed') && (
          <p role="alert" className="text-label font-bold text-onair">
            {t(removal === 'failed' ? 'wizard.errorDelete' : 'mine.copyFailed')}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {published && (
          <>
            <Link href={sharePath} className={buttonClass('primary', 'sm')}>
              {t('wizard.openEpisode')}
            </Link>
            <Button size="sm" variant="secondary" onClick={() => void copyLink()}>
              {t(link === 'copied' ? 'wizard.copiedLink' : 'mine.share')}
            </Button>
          </>
        )}
        <Button
          size="sm"
          variant={removal === 'confirm' ? 'danger' : 'secondary'}
          disabled={removal === 'pending'}
          onClick={() => void remove()}
        >
          {t(removal === 'confirm' ? 'wizard.deleteConfirm' : 'wizard.deleteEpisode')}
        </Button>
      </div>
    </li>
  )
}
