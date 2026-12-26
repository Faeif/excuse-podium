import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { useMoment } from '../../stage/effects/moments.ts'
import { posed } from '../../stage/posed.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { stockShelf } from '../catalog/recommend.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { CatalogStandingBar, StandingBar } from '../creators/StandingBar.tsx'
import { Face } from './phone/PhoneApps.tsx'
import { ShareDialog } from './ShareDialog.tsx'
import type { SharedLine } from './shareCard.ts'
import { readSoloSave, SOLO_ENDINGS } from './soloSave.ts'
import { InFrontOf, Teller } from './Teller.tsx'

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
  /** Everybody the player met. */
  cast: SoloTurnResponse['cast']
}

export function SoloEnding({
  storyId,
  home,
  isDraft,
  ending,
  isNew,
  onRestart,
  shared,
  cast,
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
      <CurtainCall cast={cast} tone={ending.tone} />
      <p className="flex flex-wrap items-center justify-center gap-2">
        {isNew && <Pill tone="marquee">{t('newEnding')}</Pill>}
        {!isDraft && <Pill>{t('found', { found, total: ending.total ?? SOLO_ENDINGS })}</Pill>}
        {isDraft && <Pill tone="marquee">{t('draft.finished')}</Pill>}
      </p>
      {ending.leadsTo && <NextUp leadsTo={ending.leadsTo} />}
      {upNext && (
        <Link
          href={`/stories/${upNext.id}/play`}
          className={`${buttonClass('danger', 'lg')} max-w-full`}
        >
          <span className="truncate">
            {ending.leadsTo?.part
              ? t('parts.play', { part: ending.leadsTo.part, title: upNext.title })
              : t('upNext', { title: upNext.title })}
          </span>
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
      {!isDraft && (
        <div className="w-full max-w-2xl text-left empty:hidden">
          {home.startsWith('/s/') ? (
            <StandingBar slug={storyId} />
          ) : (
            <CatalogStandingBar story={storyId} here={home} />
          )}
        </div>
      )}
      {shared && isSharing && <ShareDialog line={shared} onClose={() => setSharing(false)} />}
    </section>
  )
}

/** A look at what comes next, from the cat who has seen it already. */
function NextUp({ leadsTo }: { leadsTo: NonNullable<Ending['leadsTo']> }) {
  const { t } = useTranslation('solo')
  const { backdrop, line, part } = leadsTo
  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 180, damping: 22, delay: 1.4 }}
      className="flex w-full justify-center"
    >
      <InFrontOf {...(backdrop && { backdrop })}>
        <p className="self-start rounded-sm bg-onair px-3 py-1 font-display text-label font-black text-cream italic">
          {part ? t('parts.number', { number: part }) : t('parts.nextStory')}
        </p>
        <Teller>{keepThaiWords(line)}</Teller>
      </InFrontOf>
    </motion.div>
  )
}

const FACES = {
  good: 'roast-laugh',
  funny: 'roast-laugh',
  bad: 'facepalm-done',
  secret: 'neutral',
} as const

/** Everybody comes back on, one after the other, and takes a bow. */
function CurtainCall({ cast, tone }: { cast: SoloTurnResponse['cast']; tone: Ending['tone'] }) {
  const { t } = useTranslation('solo')
  return (
    <ul
      aria-label={t('curtainCall')}
      className="flex max-w-2xl flex-wrap items-end justify-center gap-3 rounded-card bg-ink/80 px-4 py-2"
    >
      {cast.map(({ id, name, portrait }, index) => {
        const enters = 0.8 + index * 0.18
        return (
          <motion.li
            key={id}
            initial={{ y: 70, opacity: 0 }}
            animate={{ y: 0, rotateX: [0, 50, 0], opacity: 1 }}
            transition={{
              y: { type: 'spring', stiffness: 300, damping: 15, delay: enters },
              opacity: { delay: enters },
              rotateX: { delay: enters + 0.5, duration: 0.8 },
            }}
            className="flex w-16 origin-bottom flex-col items-center gap-1 md:w-20"
          >
            <Face name={name} portrait={posed(portrait, FACES[tone])} size="size-14 md:size-18" />
            <span className="w-full truncate font-display text-caption font-bold text-cream">
              {name}
            </span>
          </motion.li>
        )
      })}
    </ul>
  )
}

/** The stamp and the closing words, with the sound that belongs to them. */
export function EndingCard({ ending }: { ending: Ending }) {
  const { t } = useTranslation('solo')
  const perform = useMoment()
  useEffect(() => perform(`ending-${ending.tone}`), [ending.tone, perform])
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
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 22, delay: 0.35 }}
        className="flex w-full max-w-2xl flex-col gap-3 rounded-card border-3 border-ink bg-cream p-5 text-ink shadow-stage"
      >
        <h2 id="solo-ending" className="font-display text-title font-black md:text-heading">
          {keepThaiWords(ending.title)}
        </h2>
        <p className="text-lead">{keepThaiWords(ending.text)}</p>
      </motion.div>
    </>
  )
}
