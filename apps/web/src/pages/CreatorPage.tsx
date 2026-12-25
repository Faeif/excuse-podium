import { assetUrl, hasAsset } from '@ep/assets'
import type { CreatorPage as Creator } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { MadeCard } from '../features/community/MadeCard.tsx'
import { RING } from '../features/creators/CreatorFace.tsx'
import { CreatorForm } from '../features/creators/CreatorForm.tsx'
import { fetchCreator, saveCreator } from '../features/creators/creatorsApi.ts'
import { GiftButton } from '../features/creators/GiftButton.tsx'
import { PenNameWorks } from '../features/creators/PenNameWorks.tsx'
import { penNameById } from '../features/creators/penNames.ts'
import { FollowButton } from '../features/creators/Toggles.tsx'
import { useLoaded } from '../features/creators/useLoaded.ts'
import { POSTER_GRID } from '../features/explore/StoryGrid.tsx'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { HeroBones } from '../ui/Bones.tsx'
import { Button, buttonClass, Pill, StageFrame } from '../ui/index.ts'
import { NotFoundPage } from './NotFoundPage.tsx'

const SPRING = { type: 'spring', stiffness: 260, damping: 20 } as const

/** Somebody's own stage: their character says hello, and their stories are under it. */
export function CreatorPage() {
  const { id } = useParams<{ id: string }>()
  const { t, i18n } = useTranslation('create')
  const locale = normalizeLocale(i18n.language)
  const [creator, setCreator] = useLoaded<Creator>(
    () => fetchCreator(id, locale),
    `${id} ${locale}`,
  )
  const pen = penNameById(id)
  if (creator === 'failed') return <NotFoundPage />
  return (
    <StageFrame wide>
      {creator ? (
        <div className="flex flex-col gap-8">
          <Hello creator={creator} onChange={setCreator} />
          {pen ? <PenNameWorks pen={pen} /> : <Works creator={creator} onChange={setCreator} />}
        </div>
      ) : (
        <HeroBones label={t('creator.loading')} />
      )}
    </StageFrame>
  )
}

interface PartProps {
  creator: Creator
  onChange: (creator: Creator) => void
}

function Hello({ creator, onChange }: PartProps) {
  const { t } = useTranslation('create')
  const [isEditing, setIsEditing] = useState(false)
  const { id, name, face, greeting, about, home, frame, pinned, stories } = creator
  const { followers, isMine, isFollowing, gift } = creator
  const pen = penNameById(id)
  const front = stories.find(({ slug }) => slug === pinned) ?? stories[0]
  const place = home ?? front?.backdrop ?? 'backdrop.game-show-stage'
  const here = `/c/${id}`
  const totals = { followers, plays: creator.plays, hearts: creator.hearts }
  return (
    <section
      className={`relative isolate grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-card border-3 ${RING[frame]} shadow-offset-onair sm:min-h-96 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]`}
    >
      {hasAsset(place) && (
        <img
          src={assetUrl(place, 1536)}
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/80 to-ink/20 sm:bg-gradient-to-r sm:from-ink sm:via-ink/75 sm:to-transparent" />
      <div className="flex flex-col items-start justify-center gap-4 p-5 max-sm:order-2 sm:p-8">
        <h1 className="font-display text-display font-black text-balance text-cream italic sm:text-hero">
          {name}
        </h1>
        {about && <p className="-mt-1 max-w-xl text-lead text-cream">{keepThaiWords(about)}</p>}
        {pen && <Pill tone="marquee">{t('creator.team')}</Pill>}
        <dl className="flex gap-6">
          {(['followers', 'plays', 'hearts'] as const).map((what) => (
            <div key={what} className="flex flex-col-reverse">
              <dt className="text-caption text-cream-dim">{t(`creator.total.${what}`)}</dt>
              <dd className="font-display text-title font-black text-cream tabular-nums">
                {totals[what]}
              </dd>
            </div>
          ))}
        </dl>
        {isMine ? (
          <Button variant="secondary" onClick={() => setIsEditing(!isEditing)}>
            {t(isEditing ? 'creator.stopEditing' : 'creator.edit')}
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <FollowButton
              creator={id}
              isFollowing={isFollowing}
              here={here}
              onChange={(isOn) => onChange({ ...creator, followers: followers + (isOn ? 1 : -1) })}
            />
            {gift && <GiftButton creator={id} name={name} price={gift} here={here} />}
          </div>
        )}
        {isEditing && (
          <div className="w-full max-w-xl rounded-card bg-ink-soft p-4">
            <CreatorForm
              creator={creator}
              onSaved={(saved) => {
                onChange({ ...creator, ...saved })
                setIsEditing(false)
              }}
            />
          </div>
        )}
      </div>
      <div className="relative h-64 sm:h-auto">
        {hasAsset(face) && (
          <motion.img
            key={face}
            src={assetUrl(face, 1024)}
            alt=""
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={SPRING}
            className="absolute right-0 bottom-0 h-[96%] object-contain object-bottom sm:inset-x-0 sm:mx-auto"
          />
        )}
        <motion.p
          key={greeting}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ ...SPRING, delay: 0.25 }}
          className="absolute top-4 left-4 max-w-[48%] origin-bottom-right rounded-lg border-3 border-ink bg-cream px-3 py-2 font-display text-label font-bold text-balance text-ink sm:-left-10 sm:max-w-64 sm:text-lead"
        >
          {keepThaiWords(greeting)}
        </motion.p>
      </div>
    </section>
  )
}

function Works({ creator, onChange }: PartProps) {
  const { t } = useTranslation('create')
  const { stories, pinned, isMine, name, face, greeting, about, home, frame } = creator
  const sorted = stories.toSorted((a, b) => Number(b.slug === pinned) - Number(a.slug === pinned))
  const pin = async (slug: string | null) => {
    const profile = { name, face, greeting, about, home, frame, pinned: slug }
    const saved = await saveCreator(profile).catch(() => null)
    if (saved) onChange({ ...creator, pinned: saved.pinned })
  }
  return (
    <section aria-labelledby="works" className="flex flex-col gap-4">
      <h2 id="works" className="font-display text-heading font-black text-cream italic">
        {t('creator.works', { count: stories.length })}
      </h2>
      {stories.length === 0 && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-lead text-cream-dim">
            {t(isMine ? 'creator.noneMine' : 'creator.none')}
          </p>
          {isMine && (
            <Link href="/episodes/mine" className={buttonClass()}>
              {t('mine.heading')}
            </Link>
          )}
        </div>
      )}
      <ul className={POSTER_GRID}>
        {sorted.map((story) => (
          <li key={story.slug} className="flex flex-col gap-1">
            <MadeCard story={story} isPinned={story.slug === pinned} />
            {isMine && (
              <button
                type="button"
                onClick={() => void pin(story.slug === pinned ? null : story.slug)}
                className="min-h-11 cursor-pointer self-start text-caption font-bold text-cream-dim underline hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
              >
                {t(story.slug === pinned ? 'creator.unpin' : 'creator.pin')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
