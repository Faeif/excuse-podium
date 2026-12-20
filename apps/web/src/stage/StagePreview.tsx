import { type AssetId, assetPath, hasAsset } from '@ep/assets'
import type { CastMember } from '@ep/contracts'
import { viewport } from '@ep/tokens'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type StageView, stages } from '../content.ts'
import { isMuted, play, setMuted } from '../sfx/sfx.ts'
import { Stage } from './Stage.tsx'

const url = (id: string, minWidth: number) =>
  hasAsset(id) ? `/${assetPath(id as AssetId, minWidth)}` : undefined

const pressable =
  'rounded-pill border-[3px] border-ink shadow-[var(--offset-sm)_var(--color-onair)] transition-transform duration-fast ease-pop hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-cream active:translate-x-[3px] active:translate-y-[3px] active:shadow-none'

function CastFigure({
  member,
  view,
  index,
}: {
  member: CastMember
  view: StageView
  index: number
}) {
  const lead = member.role === 'lead'
  const info = view.text.cast[member.id]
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
      className="flex flex-col items-center"
      style={{ width: lead ? viewport.castLead : viewport.castBubble, zIndex: lead ? 1 : 0 }}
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
        <motion.img
          src={url(`${member.asset}.neutral`, lead ? 1024 : 512)}
          alt=""
          draggable={false}
          className="w-full drop-shadow-xl"
          animate={{ y: [0, -6, 0] }}
          transition={{
            duration: 3 + index * 0.4,
            repeat: Number.POSITIVE_INFINITY,
            ease: 'easeInOut',
          }}
        />
      </motion.button>
      <figcaption className="relative z-10 -mt-6 rounded-pill border-[3px] border-ink bg-cream px-5 py-1 font-display text-title text-ink shadow-stage">
        {info?.name} <span className="text-label text-muted">· {info?.criterion}</span>
      </figcaption>
    </motion.figure>
  )
}

export function StagePreview() {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const [muted, setMutedState] = useState(isMuted)

  const go = useCallback((step: number) => {
    play('whoosh')
    setIndex((i) => (i + step + stages.length) % stages.length)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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

  return (
    <Stage>
      <AnimatePresence mode="popLayout">
        <motion.img
          key={view.spec.backdrop}
          src={url(view.spec.backdrop, 1536)}
          alt=""
          className="absolute inset-0 size-full object-cover"
          initial={{ opacity: 0, scale: 1.06 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
        />
      </AnimatePresence>
      <div className="absolute inset-0 bg-linear-to-t from-ink/80 via-transparent to-ink/40" />

      <AnimatePresence mode="wait">
        <motion.header
          key={view.spec.id}
          className="absolute top-8 left-10 origin-left"
          initial={{ x: -60, opacity: 0, rotate: -8 }}
          animate={{ x: 0, opacity: 1, rotate: -3 }}
          exit={{ x: -30, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        >
          <p className="font-display text-label tracking-wider text-marquee uppercase">
            {t('preview.title')}
          </p>
          <h1 className="font-display text-hero font-black text-cream italic drop-shadow-lg">
            {view.text.title}
          </h1>
          <p className="font-display text-lead text-cream-warm">{view.text.tagline}</p>
        </motion.header>
      </AnimatePresence>

      <AnimatePresence mode="popLayout">
        <div
          key={view.spec.id}
          className="absolute inset-x-0 bottom-10 flex items-end justify-center -space-x-16"
        >
          {[left, lead, right].map(
            (m, i) =>
              m && <CastFigure key={`${view.spec.id}-${m.id}`} member={m} view={view} index={i} />,
          )}
        </div>
      </AnimatePresence>

      <nav className="absolute top-10 right-10 flex gap-3">
        <button
          type="button"
          aria-label={muted ? t('preview.unmute') : t('preview.mute')}
          aria-pressed={muted}
          onClick={toggleMute}
          className={`grid size-14 place-items-center bg-cream ${pressable}`}
        >
          <img src={url(muted ? 'sticker.micoff' : 'sticker.mic', 64)} alt="" className="size-9" />
        </button>
        {[
          { step: -1, label: t('preview.prev'), glyph: '‹' },
          { step: 1, label: t('preview.next'), glyph: '›' },
        ].map((b) => (
          <button
            key={b.step}
            type="button"
            aria-label={b.label}
            onPointerDown={() => play('tap')}
            onClick={() => go(b.step)}
            className={`grid size-14 place-items-center bg-marquee font-display text-display text-ink ${pressable}`}
          >
            {b.glyph}
          </button>
        ))}
      </nav>
    </Stage>
  )
}
