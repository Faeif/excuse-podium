import { type AssetId, assetSrcSet, assetUrl, hasAsset } from '@ep/assets'
import type { CastMember } from '@ep/contracts'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type StageView, stagesIn } from '../content.ts'
import { isMuted, play, setMuted } from '../sfx/sfx.ts'
import { Stage } from './Stage.tsx'

const HOST_MIN_WIDTH = 1024
const CAST_LEAD_PX = 460
const CAST_SIDE_PX = 380

const castNeutralId = (assetPrefix: string): AssetId | undefined => {
  const id = `${assetPrefix}.neutral`
  if (hasAsset(id)) return id
  return hasAsset(assetPrefix) ? assetPrefix : undefined
}

const pressable =
  'rounded-pill border-3 border-ink shadow-offset-onair transition-[transform,box-shadow] duration-fast ease-pop motion-reduce:transition-none hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-cream active:translate-x-press active:translate-y-press active:shadow-none'

function useIsHostViewport() {
  const [isHost, setIsHost] = useState(() => window.innerWidth >= HOST_MIN_WIDTH)
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${HOST_MIN_WIDTH}px)`)
    const update = () => setIsHost(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return isHost
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

function CastFigure({
  member,
  view,
  index,
  compact,
}: {
  member: CastMember
  view: StageView
  index: number
  compact: boolean
}) {
  const lead = member.role === 'lead'
  const info = view.text.cast[member.id]
  const assetId = castNeutralId(member.asset)
  const react = useAnimationControls()
  const poke = () => {
    play('boing')
    void react.start({
      rotate: [0, -6, 5, -3, 0],
      scaleY: [1, 0.9, 1.06, 1],
      transition: { duration: 0.5 },
    })
  }
  return (
    <motion.figure
      className={
        compact ? 'flex min-w-0 flex-1 flex-col items-center' : 'flex flex-col items-center'
      }
      style={
        compact
          ? { zIndex: lead ? 1 : 0 }
          : { width: lead ? CAST_LEAD_PX : CAST_SIDE_PX, zIndex: lead ? 1 : 0 }
      }
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22, delay: index * 0.08 }}
    >
      <motion.button
        type="button"
        aria-label={info?.name ?? member.id}
        onClick={poke}
        animate={react}
        whileTap={{ scale: 0.95 }}
        className="w-full origin-bottom cursor-pointer rounded-card focus-visible:outline-4 focus-visible:outline-marquee"
      >
        {assetId && (
          <motion.img
            src={assetUrl(assetId, lead && !compact ? 1024 : 512)}
            srcSet={assetSrcSet(assetId)}
            sizes={compact ? '33vw' : lead ? '460px' : '380px'}
            alt=""
            draggable={false}
            className="w-full"
            animate={{ y: [0, -6, 0] }}
            transition={{
              duration: 3 + index * 0.4,
              repeat: Number.POSITIVE_INFINITY,
              ease: 'easeInOut',
            }}
          />
        )}
      </motion.button>
      <figcaption
        className={
          compact
            ? 'relative z-10 -mt-3 max-w-full truncate rounded-pill border-3 border-ink bg-cream px-2.5 py-0.5 text-center font-display text-small font-semibold text-ink shadow-stage'
            : 'relative z-10 -mt-6 rounded-pill border-3 border-ink bg-cream px-5 py-1 font-display text-title font-semibold text-ink shadow-stage'
        }
      >
        {info?.name}{' '}
        {!compact && <span className="text-label text-muted-on-cream">· {info?.criterion}</span>}
      </figcaption>
    </motion.figure>
  )
}

const stages = stagesIn('th')

export function StagePreview() {
  const { t } = useTranslation()
  const isHost = useIsHostViewport()
  const [index, setIndex] = useState(0)
  const [muted, setMutedState] = useState(isMuted)

  const go = useCallback((step: number) => {
    play('whoosh')
    setIndex((i) => (i + step + stages.length) % stages.length)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  const view = stages[index]
  if (!view) return null
  const lead = view.spec.cast.find((c) => c.role === 'lead')
  const [left, right] = view.spec.cast.filter((c) => c.role !== 'lead')
  const toggleMute = () => {
    setMuted(!muted)
    setMutedState(!muted)
    if (muted) play('tap')
  }

  const backdropId: AssetId | undefined = hasAsset(view.spec.backdrop)
    ? view.spec.backdrop
    : undefined
  const micId: AssetId = muted ? 'sticker.micoff' : 'sticker.mic'

  const controls = (
    <nav className={isHost ? 'absolute top-10 right-10 flex gap-3' : 'flex shrink-0 gap-2.5'}>
      <button
        type="button"
        aria-label={muted ? t('preview.unmute') : t('preview.mute')}
        aria-pressed={muted}
        onClick={toggleMute}
        className={`grid place-items-center bg-cream ${isHost ? 'size-14' : 'size-12'} ${pressable}`}
      >
        <img src={assetUrl(micId, 128)} alt="" className={isHost ? 'size-9' : 'size-7'} />
      </button>
      {[
        { step: -1, label: t('preview.prev'), glyph: '‹' },
        { step: 1, label: t('preview.next'), glyph: '›' },
      ].map((b) => (
        <button
          key={b.step}
          type="button"
          aria-label={b.label}
          onClick={() => go(b.step)}
          className={`grid place-items-center bg-marquee font-display font-semibold text-ink ${
            isHost ? 'size-14 text-display' : 'size-12 text-heading'
          } ${pressable}`}
        >
          {b.glyph}
        </button>
      ))}
    </nav>
  )

  if (!isHost) {
    return (
      <main className="relative flex min-h-dvh w-full flex-col justify-between overflow-hidden bg-ink px-4 pt-5 pb-6">
        <AnimatePresence mode="popLayout">
          {backdropId && (
            <motion.img
              key={backdropId}
              src={assetUrl(backdropId, 768)}
              srcSet={assetSrcSet(backdropId)}
              sizes="100vw"
              alt=""
              className="absolute inset-0 size-full object-cover"
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
            />
          )}
        </AnimatePresence>
        <div className="absolute inset-0 bg-linear-to-t from-ink/90 via-ink/25 to-ink/60" />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <header aria-live="polite" className="min-w-0">
            <p className="font-display text-caption font-semibold tracking-wider text-marquee uppercase">
              {t('preview.title')}
            </p>
            <h1 className="font-display text-heading font-black text-cream italic">
              {view.text.title}
            </h1>
            <p className="mt-0.5 font-display text-body text-cream-warm">{view.text.tagline}</p>
          </header>
          {controls}
        </div>

        <AnimatePresence mode="popLayout">
          <motion.div
            key={view.spec.id}
            className="relative z-10 mt-auto flex items-end justify-center gap-1 pt-8"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {[left, lead, right].map(
              (m, i) =>
                m && (
                  <CastFigure
                    key={`${view.spec.id}-${m.id}`}
                    member={m}
                    view={view}
                    index={i}
                    compact
                  />
                ),
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    )
  }

  return (
    <Stage>
      <AnimatePresence mode="popLayout">
        {backdropId && (
          <motion.img
            key={backdropId}
            src={assetUrl(backdropId, 1536)}
            srcSet={assetSrcSet(backdropId)}
            sizes="1440px"
            alt=""
            className="absolute inset-0 size-full object-cover"
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          />
        )}
      </AnimatePresence>
      <div className="absolute inset-0 bg-linear-to-t from-ink/80 via-transparent to-ink/40" />

      <AnimatePresence mode="wait">
        <motion.header
          key={view.spec.id}
          aria-live="polite"
          className="absolute top-8 left-10 origin-left"
          initial={{ x: -60, opacity: 0, rotate: -8 }}
          animate={{ x: 0, opacity: 1, rotate: -3 }}
          exit={{ x: -30, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        >
          <p className="font-display text-label font-semibold tracking-wider text-marquee uppercase">
            {t('preview.title')}
          </p>
          <h1 className="font-display text-hero font-black text-cream italic">{view.text.title}</h1>
          <p className="font-display text-lead text-cream-warm">{view.text.tagline}</p>
        </motion.header>
      </AnimatePresence>

      <AnimatePresence mode="popLayout">
        <motion.div
          key={view.spec.id}
          className="absolute inset-x-0 bottom-10 flex items-end justify-center -space-x-16"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {[left, lead, right].map(
            (m, i) =>
              m && (
                <CastFigure
                  key={`${view.spec.id}-${m.id}`}
                  member={m}
                  view={view}
                  index={i}
                  compact={false}
                />
              ),
          )}
        </motion.div>
      </AnimatePresence>

      {controls}
    </Stage>
  )
}
