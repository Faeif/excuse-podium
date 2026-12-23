import { type AssetId, assetUrl } from '@ep/assets'
import type { SharedEpisode } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { fetchSharedEpisode } from '../features/create/savedEpisodes.ts'
import { Button, buttonClass } from '../ui/Button.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { NotFoundPage } from './NotFoundPage.tsx'

type Loaded =
  { status: 'loading' | 'missing' | 'failed' } | { status: 'ready'; episode: SharedEpisode }

export function SharedEpisodePage() {
  const { slug } = useParams<{ slug: string }>()
  const { t } = useTranslation('create')
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the retry trigger
  useEffect(() => {
    let active = true
    setLoaded({ status: 'loading' })
    fetchSharedEpisode(slug)
      .then((episode) => {
        if (active) setLoaded(episode ? { status: 'ready', episode } : { status: 'missing' })
      })
      .catch(() => {
        if (active) setLoaded({ status: 'failed' })
      })
    return () => {
      active = false
    }
  }, [slug, attempt])

  if (loaded.status === 'missing') return <NotFoundPage />
  if (loaded.status === 'ready') return <EpisodePoster episode={loaded.episode} />
  return (
    <StageFrame>
      <div role="status" className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="font-display text-title font-bold text-cream">
          {t(loaded.status === 'failed' ? 'shared.failed' : 'shared.loading')}
        </p>
        {loaded.status === 'failed' && (
          <Button onClick={() => setAttempt(attempt + 1)}>{t('shared.retry')}</Button>
        )}
      </div>
    </StageFrame>
  )
}

function EpisodePoster({ episode }: { episode: SharedEpisode }) {
  const { t } = useTranslation('create')
  const { text, cast, backdrop } = episode
  return (
    <StageFrame fullBleed>
      <article className="relative isolate flex flex-1 flex-col justify-end overflow-hidden">
        <img
          src={assetUrl(backdrop as AssetId, 1536)}
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/85 to-ink/70 md:via-ink/80 md:to-ink/20" />
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-40 pb-28 sm:px-6 md:pb-12">
          <header className="max-w-3xl">
            <h1 className="font-display text-display font-black text-balance text-cream sm:text-hero">
              {text.title}
            </h1>
            <p className="mt-2 text-lead text-balance text-marquee">{text.tagline}</p>
          </header>
          <p className="max-w-3xl rounded-lg border-3 border-ink bg-marquee p-5 font-display text-title font-bold text-balance text-ink shadow-offset-onair">
            {text.situation}
          </p>
          <ul className="grid gap-4 md:grid-cols-3">
            {cast.map((member, index) => (
              <motion.li
                key={member.id}
                initial={{ y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 22, delay: index * 0.08 }}
                className="flex items-center gap-4 rounded-lg border-2 border-cream/20 bg-ink-soft p-4"
              >
                <img
                  src={assetUrl(member.asset as AssetId, 256)}
                  alt=""
                  width={256}
                  height={256}
                  className={`rounded-pill border-3 object-cover ${member.role === 'lead' ? 'size-24 border-marquee' : 'size-16 border-logic'}`}
                />
                <div className="min-w-0">
                  <h2 className="font-display text-lead font-bold text-cream">
                    {text.cast[member.id]?.name}
                  </h2>
                  <p className="text-body text-cream-dim">{text.cast[member.id]?.bio}</p>
                </div>
              </motion.li>
            ))}
          </ul>
          <Link href="/create" className={`${buttonClass('primary')} self-start`}>
            {t('shared.makeYourOwn')}
          </Link>
        </div>
      </article>
    </StageFrame>
  )
}
