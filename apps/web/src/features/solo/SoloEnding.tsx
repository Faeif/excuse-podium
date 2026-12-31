import { assetUrl, hasAsset } from '@ep/assets'
import type { SoloTurnResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { readSavedPlayerName } from '../../lib/storyFormat.ts'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { useMoment } from '../../stage/effects/moments.ts'
import { posed } from '../../stage/posed.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { IconMessageCircle } from '../../ui/StudioIcons.tsx'
import { stockShelf } from '../catalog/recommend.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { CatalogStandingBar, StandingBar } from '../creators/StandingBar.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { CommentSection } from '../social/CommentSection.tsx'
import { createChallenge, startInboxThread } from './extrasApi.ts'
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
  storyTitle?: string
  backdrop?: string
  version?: number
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
  storyTitle,
  backdrop,
  version,
  home,
  isDraft,
  ending,
  isNew,
  onRestart,
  shared,
  cast,
}: SoloEndingProps) {
  const [isSharing, setSharing] = useState(false)
  const [openingChat, setOpeningChat] = useState(false)
  const [, navigate] = useLocation()
  const [challengeStatus, setChallengeStatus] = useState<
    | { kind: 'idle' }
    | { kind: 'creating' }
    | { kind: 'failed' }
    | { kind: 'ready'; id: string; copied: boolean }
  >({ kind: 'idle' })
  const { t, i18n } = useTranslation('solo')
  const locale = normalizeLocale(i18n.language)
  const found = readSoloSave(storyId).endings.length
  const catalog = useCatalog()
  const guess =
    !isDraft &&
    catalog.catalog &&
    stockShelf(catalog.catalog.items, readSoloSave, found).fresh.find(({ id }) => id !== storyId)
  const upNext =
    ending.leadsTo ??
    (guess && { id: guess.id, title: pickLocale(i18n.language, guess.titleTh, guess.titleEn) })

  async function onCreateChallenge() {
    if (challengeStatus.kind === 'creating') return
    setChallengeStatus({ kind: 'creating' })
    const lead = cast[0]
    const listenerName = shared?.name ?? lead?.name ?? t('teller')
    const listenerPortrait = lead?.portrait ?? 'avatar.f1-creator'
    const sceneBackdrop = (shared?.backdrop || backdrop || 'backdrop.classroom-r301').trim()
    const challengerName = readSavedPlayerName()?.trim() || t('you')
    const challengerAnswer = shared?.you?.trim() || ending.title
    const challengerReply = shared?.say?.trim() || ending.text
    const prompt = shared?.say?.trim() || ending.title
    try {
      const created = await createChallenge({
        storyId,
        ...(version !== undefined && { version }),
        locale,
        storyTitle: (storyTitle ?? shared?.title ?? storyId).slice(0, 100),
        prompt: prompt.slice(0, 320),
        listenerName: listenerName.slice(0, 60),
        listenerPortrait,
        backdrop: sceneBackdrop,
        challengerName: challengerName.slice(0, 24),
        challengerAnswer: challengerAnswer.slice(0, 320),
        challengerReply: challengerReply.slice(0, 320),
        challengerBelieved:
          ending.tone === 'good' || ending.tone === 'funny' || ending.tone === 'secret',
      })
      const shareUrl = `${window.location.origin}/challenge/${created.id}`
      const copied = await navigator.clipboard
        .writeText(shareUrl)
        .then(() => true)
        .catch(() => false)
      setChallengeStatus({ kind: 'ready', id: created.id, copied })
    } catch {
      setChallengeStatus({ kind: 'failed' })
    }
  }

  return (
    <section
      aria-labelledby="solo-ending"
      className="relative z-20 flex flex-col items-center gap-4 p-4 pb-6 text-center"
    >
      <EndingCard ending={ending} />
      {ending.keepsake && !isDraft && (
        <div className="flex w-full max-w-md items-center gap-3 rounded-card border-3 border-marquee bg-ink-soft p-3 text-left shadow-stage">
          {hasAsset(ending.keepsake.asset) && (
            <img
              src={assetUrl(ending.keepsake.asset, 160)}
              alt={ending.keepsake.name}
              className="size-14 shrink-0 rounded-md border-2 border-cream/15 bg-ink object-contain p-1"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-display text-caption font-bold text-marquee">
              {t('keepsake.badge')}
            </p>
            <p className="truncate font-display text-lead font-black text-cream">
              {keepThaiWords(ending.keepsake.name)}
            </p>
          </div>
          <Link href="/trophies" className={buttonClass('secondary', 'sm')}>
            {t('keepsake.viewShelf')}
          </Link>
        </div>
      )}
      <CurtainCall cast={cast} tone={ending.tone} />
      {!isDraft && cast[0] && (
        <button
          type="button"
          disabled={openingChat}
          onClick={async () => {
            const lead = cast[0]
            if (!lead || openingChat) return
            setOpeningChat(true)
            try {
              const res = await startInboxThread(storyId, {
                locale,
                characterId: lead.id,
              })
              if (res === 'signedOut') {
                navigate(loginPath(home))
                return
              }
              navigate(`/chat?story=${encodeURIComponent(storyId)}`)
            } finally {
              setOpeningChat(false)
            }
          }}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-pill border border-marquee/55 bg-marquee/15 px-5 font-display text-small font-bold text-marquee transition-colors hover:bg-marquee hover:text-ink disabled:opacity-50"
        >
          <IconMessageCircle size={16} />
          <span>{t('continueChatWith', { name: cast[0].name })}</span>
        </button>
      )}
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
        {!isDraft && challengeStatus.kind !== 'ready' && (
          <Button
            size="lg"
            variant="secondary"
            disabled={challengeStatus.kind === 'creating'}
            onClick={() => void onCreateChallenge()}
          >
            {t(challengeStatus.kind === 'creating' ? 'challenge.creating' : 'challenge.dare')}
          </Button>
        )}
        {challengeStatus.kind === 'ready' && (
          <Link
            href={`/challenge/${challengeStatus.id}`}
            className={buttonClass('secondary', 'lg')}
          >
            {t(challengeStatus.copied ? 'challenge.copied' : 'challenge.openLink')}
          </Link>
        )}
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
      {challengeStatus.kind === 'failed' && (
        <p role="alert" className="text-small text-onair">
          {t('challenge.failed')}
        </p>
      )}
      {!isDraft && (
        <div className="flex w-full max-w-2xl flex-col gap-4 text-left empty:hidden">
          {home.startsWith('/s/') ? (
            <StandingBar slug={storyId} />
          ) : (
            <CatalogStandingBar story={storyId} here={home} />
          )}
          <CommentSection
            targetKind={home.startsWith('/s/') ? 'story' : 'catalog'}
            targetId={storyId}
            compact
          />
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
