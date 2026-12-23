import { assetUrl, hasAsset } from '@ep/assets'
import { type PublicCatalogEpisode, soloEndingId } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { fetchCatalogEpisode } from '../features/catalog/catalogApi.ts'
import { dropSoloTurn, readSoloSave } from '../features/solo/soloSave.ts'
import { buttonClass, Pill, StageFrame, Sticker } from '../ui/index.ts'

type StoryState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'ready'; episode: PublicCatalogEpisode }

function useStory(id: string | undefined): StoryState {
  const [state, setState] = useState<StoryState>({ status: 'loading' })
  useEffect(() => {
    if (!id) return
    let active = true
    setState({ status: 'loading' })
    fetchCatalogEpisode(id).then(
      (episode) =>
        active && setState(episode ? { status: 'ready', episode } : { status: 'missing' }),
      () => active && setState({ status: 'error' }),
    )
    return () => {
      active = false
    }
  }, [id])
  return state
}

export function StoryDetailPage() {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const state = useStory(id)

  return (
    <StageFrame>
      <div className="flex flex-col gap-8">
        <Link
          href="/episodes"
          className="inline-flex min-h-11 items-center text-label text-cream-dim underline"
        >
          {t('pages.catalog.back')}
        </Link>
        {state.status === 'loading' && (
          <p className="text-body text-cream-dim">{t('pages.catalog.loading')}</p>
        )}
        {state.status === 'missing' && (
          <p className="text-body text-cream-dim">{t('pages.catalog.notFound')}</p>
        )}
        {state.status === 'error' && (
          <p className="text-body text-onair" role="alert">
            {t('pages.catalog.error')}
          </p>
        )}
        {state.status === 'ready' && <StoryBody episode={state.episode} />}
      </div>
    </StageFrame>
  )
}

function StoryBody({ episode }: { episode: PublicCatalogEpisode }) {
  const { t, i18n } = useTranslation()
  const L = (th: string, en: string) => pickLocale(i18n.language, th, en)
  const [save] = useState(() => readSoloSave(episode.id))
  const situations = i18n.language.startsWith('th') ? episode.situationsTh : episode.situationsEn

  return (
    <>
      <header className="relative isolate overflow-hidden rounded-card border-3 border-marquee shadow-offset-onair">
        {hasAsset(episode.primaryBackdropId) && (
          <img
            src={assetUrl(episode.primaryBackdropId, 1536)}
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover brightness-50"
          />
        )}
        <div className="flex flex-col gap-4 p-6 sm:p-10">
          <div className="flex flex-wrap gap-2">
            <Pill tone="marquee">
              {t('pages.catalog.episodeNumber', { count: episode.episodeNumber })}
            </Pill>
            <Pill>{t('pages.catalog.minutes', { count: episode.estimatedMinutes })}</Pill>
            <Pill>{t('pages.catalog.difficulty', { count: episode.difficulty })}</Pill>
          </div>
          <h1 className="max-w-3xl font-display text-display font-bold text-balance text-cream italic">
            {L(episode.titleTh, episode.titleEn)}
          </h1>
          <p className="max-w-2xl text-lead text-cream">{L(episode.hookTh, episode.hookEn)}</p>
          <SoloEntry storyId={episode.id} unfinished={save.turn !== undefined} />
        </div>
      </header>

      <section aria-labelledby="story-cast" className="flex flex-col gap-4">
        <h2 id="story-cast" className="font-display text-heading font-bold text-cream">
          {t('pages.catalog.castHeading')}
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {episode.cast.map((member) => (
            <li
              key={member.id}
              className="flex gap-4 rounded-card border-2 border-cream/15 bg-ink-soft p-4"
            >
              {hasAsset(member.assetId) && (
                <img
                  src={assetUrl(member.assetId, 256)}
                  alt=""
                  loading="lazy"
                  className="size-24 shrink-0 rounded-md bg-ink object-contain"
                />
              )}
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="font-display text-title font-bold text-cream">
                  {L(member.nameTh, member.nameEn)}
                </h3>
                <p className="text-caption text-marquee">{L(member.titleTh, member.titleEn)}</p>
                <p className="text-small text-cream-dim">
                  {L(member.personalityTh, member.personalityEn)}
                </p>
                <p className="text-small text-cream italic">
                  “{L(member.catchphraseTh, member.catchphraseEn)}”
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="story-situations" className="flex flex-col gap-3">
        <h2 id="story-situations" className="font-display text-heading font-bold text-cream">
          {t('pages.catalog.situationsHeading')}
        </h2>
        <ol className="flex list-decimal flex-col gap-2 pl-6 text-body text-cream-dim">
          {situations.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </section>

      <EndingList endings={episode.endings} found={save.endings} />

      <Link href="/episodes" className={`${buttonClass('secondary', 'lg')} self-start`}>
        {t('pages.catalog.back')}
      </Link>
    </>
  )
}

function SoloEntry({ storyId, unfinished }: { storyId: string; unfinished: boolean }) {
  const { t } = useTranslation('solo')
  const href = `/stories/${storyId}/play`
  return (
    <>
      <ol className="flex flex-col gap-1 text-body text-cream-dim">
        {t('howTo', { returnObjects: true }).map((step, index) => (
          <li key={step} className="flex gap-2">
            <span className="font-display font-bold text-marquee">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3">
        <Link href={href} className={buttonClass('primary', 'lg')}>
          {t(unfinished ? 'resume' : 'play')}
        </Link>
        {unfinished && (
          <Link
            href={href}
            onClick={() => dropSoloTurn(storyId)}
            className={buttonClass('secondary', 'lg')}
          >
            {t('startOver')}
          </Link>
        )}
        <Link href={`/room/new/setup?stage=${storyId}`} className={buttonClass('secondary', 'lg')}>
          {t('withFriends')}
        </Link>
      </div>
    </>
  )
}

function EndingList({
  endings,
  found,
}: {
  endings: PublicCatalogEpisode['endings']
  found: readonly string[]
}) {
  const { t, i18n } = useTranslation()
  const L = (th: string, en: string) => pickLocale(i18n.language, th, en)
  return (
    <section aria-labelledby="story-endings" className="flex flex-col gap-3">
      <h2 id="story-endings" className="font-display text-heading font-bold text-cream">
        {t('found', { ns: 'solo', found: found.length, total: endings.length })}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {endings.map((ending) => {
          const seen = found.includes(soloEndingId(ending.kind))
          const mystery = ending.secret && !seen
          return (
            <li
              key={ending.id}
              className={`rounded-card border-2 bg-ink-soft p-4 ${seen ? 'border-marquee' : 'border-cream/15'}`}
            >
              <p className="flex items-center gap-2 font-display text-title font-bold text-cream">
                {seen && <Sticker id="sticker.star" alt={t('endingFound', { ns: 'solo' })} />}
                {mystery ? t('pages.catalog.secretEnding') : L(ending.titleTh, ending.titleEn)}
              </p>
              {/* The secret hint is a reward for reaching any other ending first. */}
              {(!mystery || found.length > 0) && (
                <p className="mt-1 text-small text-cream-dim">
                  {seen
                    ? L(ending.epilogueTh, ending.epilogueEn)
                    : L(ending.unlockHintTh, ending.unlockHintEn)}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
