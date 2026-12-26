import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { play } from '../../sfx/sfx.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { stockShelf } from '../catalog/recommend.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { CatalogStandingBar, StandingBar } from '../creators/StandingBar.tsx'
import { ShareDialog } from './ShareDialog.tsx'
import type { SharedLine } from './shareCard.ts'
import { readSoloSave, SOLO_ENDINGS } from './soloSave.ts'

export type Ending = Extract<SoloTurnResponse['next'], { kind: 'ending' }>

const STAMP = {
  good: 'bg-saved text-ink shadow-offset-marquee',
  funny: 'bg-marquee text-ink shadow-offset-onair',
  bad: 'bg-onair text-cream shadow-offset-marquee',
  secret: 'bg-drama text-ink shadow-offset-marquee',
} as const

interface SoloEndingProps {
  storyId: string
  /** The page the story was opened from. */
  home: string
  isDraft: boolean
  ending: Ending
  isNew: boolean
  onRestart: () => void
  /** The best exchange of this play, to show others. */
  shared?: SharedLine | null
}

export function SoloEnding({
  storyId,
  home,
  isDraft,
  ending,
  isNew,
  onRestart,
  shared,
}: SoloEndingProps) {
  const [isSharing, setSharing] = useState(false)
  const { t, i18n } = useTranslation('solo')
  const found = readSoloSave(storyId).endings.length
  const catalog = useCatalog()
  const guess =
    !isDraft &&
    catalog.catalog &&
    stockShelf(catalog.catalog.items, readSoloSave, found).fresh.find(({ id }) => id !== storyId)
  const upNext =
    ending.leadsTo ??
    (guess && { id: guess.id, title: pickLocale(i18n.language, guess.titleTh, guess.titleEn) })
  return (
    <section
      aria-labelledby="solo-ending"
      className="relative z-20 flex flex-col items-center gap-4 p-4 pb-6 text-center"
    >
      <EndingCard ending={ending} />
      {!isDraft && (
        <div className="w-full max-w-2xl text-left empty:hidden">
          {home.startsWith('/s/') ? (
            <StandingBar slug={storyId} />
          ) : (
            <CatalogStandingBar story={storyId} here={home} />
          )}
        </div>
      )}
      <p className="flex flex-wrap items-center justify-center gap-2">
        {isNew && <Pill tone="marquee">{t('newEnding')}</Pill>}
        {!isDraft && <Pill>{t('found', { found, total: ending.total ?? SOLO_ENDINGS })}</Pill>}
        {isDraft && <Pill tone="marquee">{t('draft.finished')}</Pill>}
      </p>
      {ending.leadsTo && (
        <p className="max-w-2xl text-lead text-cream">{keepThaiWords(ending.leadsTo.line)}</p>
      )}
      {upNext && (
        <Link
          href={`/stories/${upNext.id}/play`}
          className={`${buttonClass('danger', 'lg')} max-w-full`}
        >
          <span className="truncate">{t('upNext', { title: upNext.title })}</span>
        </Link>
      )}
      <div className="flex w-full max-w-2xl flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
        <Button size="lg" onClick={onRestart}>
          {t('again')}
        </Button>
        {shared && (
          <Button size="lg" variant="secondary" onClick={() => setSharing(true)}>
            {t('share.open')}
          </Button>
        )}
        <Link href={home} className={buttonClass(isDraft ? 'danger' : 'secondary', 'lg')}>
          {t(isDraft ? 'draft.back' : 'seeEndings')}
        </Link>
        {ending.canRemix && (
          <Link href={`/create/new?from=${storyId}`} className={buttonClass('secondary', 'lg')}>
            {t('remix')}
          </Link>
        )}
      </div>
      {shared && isSharing && <ShareDialog line={shared} onClose={() => setSharing(false)} />}
    </section>
  )
}

/** The stamp and the closing words, with the sound that belongs to them. */
export function EndingCard({ ending }: { ending: Ending }) {
  const { t } = useTranslation('solo')
  useEffect(() => play(ending.tone === 'bad' ? 'boing' : 'sting'), [ending.tone])
  return (
    <>
      <motion.p
        initial={{ scale: 2.4, rotate: 8, opacity: 0 }}
        animate={{ scale: 1, rotate: -4, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 19 }}
        className={`-mt-10 rounded-card border-4 border-ink px-7 py-3 font-display text-display font-black italic md:text-mega ${STAMP[ending.tone]}`}
      >
        {t(`ending.${ending.tone}`)}
      </motion.p>
      <div className="flex w-full max-w-2xl flex-col gap-3 rounded-card border-3 border-ink bg-cream p-5 text-ink shadow-stage">
        <h2 id="solo-ending" className="font-display text-title font-black md:text-heading">
          {keepThaiWords(ending.title)}
        </h2>
        <p className="text-lead">{keepThaiWords(ending.text)}</p>
      </div>
    </>
  )
}
