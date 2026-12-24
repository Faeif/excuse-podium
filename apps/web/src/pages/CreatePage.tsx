import { assetUrl, hasAsset } from '@ep/assets'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Redirect, useSearch } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { stages } from '../content.ts'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { useChatModels } from '../features/story-chat/chatApi.ts'
import { IdeaStart } from '../features/story-chat/IdeaStart.tsx'
import { MyStories } from '../features/studio/MyStories.tsx'
import { readLocalDraft } from '../features/studio/useStudio.ts'
import { useSession } from '../lib/auth-client.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { Input } from '../ui/Field.tsx'
import { Button, StageFrame, Sticker } from '../ui/index.ts'

const SHOWN_AT_FIRST = 12

/** Where making a story starts: from nothing, from one that exists, or where you left off. */
export function CreatePage() {
  const { t } = useTranslation('studio')
  const search = useSearch()
  const { data: session } = useSession()
  const [left] = useState(readLocalDraft)
  const offer = useChatModels()
  // Links from before party episodes had a page of their own.
  if (new URLSearchParams(search).has('remixOf'))
    return <Redirect to={`/create/party?${search}`} replace />
  return (
    <StageFrame>
      <div className="flex flex-col gap-10">
        {offer === 'off' ? (
          <header className="flex flex-col gap-2">
            <h1 className="font-display text-display font-black text-balance italic sm:text-hero">
              {t('start.heading')}
            </h1>
            <p className="max-w-2xl text-lead text-cream-dim">{t('start.intro')}</p>
          </header>
        ) : (
          <IdeaStart offer={offer === 'loading' ? null : offer} signedIn={Boolean(session?.user)} />
        )}
        <div className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
          <Door
            href="/create/new"
            title={t(left ? 'start.continue' : 'start.blank')}
            hint={
              left
                ? t('start.continueHint', { title: left.title || t('empty.title') })
                : t('start.blankHint')
            }
            tone={offer === 'off' ? LOUD : QUIET}
          >
            <Sticker id="sticker.clapper" size="lg" />
          </Door>
          <Door
            href="/create/party"
            title={t('start.party')}
            hint={t('start.partyHint')}
            tone={QUIET}
          >
            <Sticker id="sticker.party" size="lg" />
          </Door>
        </div>
        {session?.user && <MyStories />}
        <CopyShelf />
      </div>
    </StageFrame>
  )
}

const LOUD = 'border-ink bg-marquee text-ink shadow-offset-onair'
const QUIET = 'border-cream/25 bg-ink-soft hover:border-marquee'

function Door({
  href,
  title,
  hint,
  tone,
  children,
}: {
  href: string
  title: string
  hint: string
  tone: string
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className={`flex min-h-32 items-center gap-4 rounded-card border-3 p-5 transition-[translate,border-color] duration-fast hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-cream motion-reduce:transition-none ${tone}`}
    >
      {children}
      <span className="flex min-w-0 flex-col">
        <span className="font-display text-title font-black text-balance">
          {keepThaiWords(title)}
        </span>
        <span className="text-body opacity-80">{hint}</span>
      </span>
    </Link>
  )
}

/** Every built-in story, each one a finished example to change. */
function CopyShelf() {
  const { t, i18n } = useTranslation('studio')
  const catalog = useCatalog()
  const [search, setSearch] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const items = [
    ...stages.map(({ spec, text }) => ({
      id: spec.id,
      title: text.title,
      backdrop: spec.backdrop as string,
      lead: undefined as string | undefined,
    })),
    ...(catalog.status === 'ready' ? catalog.catalog.items : []).map((item) => ({
      id: item.id,
      title: pickLocale(i18n.language, item.titleTh, item.titleEn),
      backdrop: item.primaryBackdropId as string,
      lead: item.leadAssetId as string | undefined,
    })),
  ].filter(({ title }) => title.toLowerCase().includes(search.trim().toLowerCase()))
  const shown = isOpen || search ? items : items.slice(0, SHOWN_AT_FIRST)
  return (
    <section aria-labelledby="copy-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="copy-heading" className="font-display text-heading font-black italic">
            {t('start.copyHeading')}
          </h2>
          <p className="text-body text-cream-dim">{t('start.copyHint')}</p>
        </div>
        <Input
          type="search"
          value={search}
          aria-label={t('pick.search')}
          placeholder={t('pick.search')}
          onChange={(event) => setSearch(event.target.value)}
          className="sm:w-64"
        />
      </div>
      {catalog.status === 'error' && <p role="alert">{t('start.copyFailed')}</p>}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {shown.map(({ id, title, backdrop, lead }) => (
          <li key={id}>
            <Link
              href={`/create/new?from=${id}`}
              className="relative isolate flex aspect-video flex-col justify-end overflow-hidden rounded-md border-3 border-ink-soft p-2 hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
            >
              {hasAsset(backdrop) && (
                <img
                  src={assetUrl(backdrop, 512)}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 -z-10 size-full object-cover brightness-60"
                />
              )}
              {lead && hasAsset(lead) && (
                <img
                  src={assetUrl(lead, 256)}
                  alt=""
                  loading="lazy"
                  className="absolute right-0 bottom-0 -z-10 h-[90%] object-contain"
                />
              )}
              <span className="line-clamp-2 font-display text-label font-black text-cream text-shadow-lg">
                {keepThaiWords(title)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length < items.length && (
        <Button variant="secondary" className="self-center" onClick={() => setIsOpen(true)}>
          {t('start.more')}
        </Button>
      )}
    </section>
  )
}
