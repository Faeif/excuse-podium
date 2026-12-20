import { type AssetId, assetPath, hasAsset } from '@ep/assets'
import type { CastMember } from '@ep/contracts'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type StageView, stages } from '../content.ts'
import { Stage } from './Stage.tsx'

const url = (id: string, minWidth: number) =>
  hasAsset(id) ? `/${assetPath(id as AssetId, minWidth)}` : undefined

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
  return (
    <motion.figure
      className={`flex flex-col items-center ${lead ? 'z-10 w-[460px]' : 'w-[380px]'}`}
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22, delay: index * 0.08 }}
    >
      <motion.img
        src={url(`${member.asset}.neutral`, lead ? 1024 : 512)}
        alt={info?.name ?? member.id}
        className="w-full drop-shadow-xl"
        animate={{ y: [0, -6, 0] }}
        transition={{
          duration: 3 + index * 0.4,
          repeat: Number.POSITIVE_INFINITY,
          ease: 'easeInOut',
        }}
      />
      <figcaption className="relative z-10 -mt-6 rounded-pill border-[3px] border-ink bg-cream px-5 py-1 font-display text-title text-ink shadow-stage">
        {info?.name} <span className="text-label text-muted">· {info?.criterion}</span>
      </figcaption>
    </motion.figure>
  )
}

export function StagePreview() {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const view = stages[index]
  if (!view) return null
  const go = (step: number) => setIndex((i) => (i + step + stages.length) % stages.length)
  const order = [...view.spec.cast].sort(
    (a, b) => Number(a.role === 'lead') - Number(b.role === 'lead'),
  )
  const [left, right, lead] = order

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

      <header className="absolute top-8 left-10 -rotate-3">
        <p className="font-display text-label tracking-wider text-marquee uppercase">
          {t('preview.title')}
        </p>
        <h1 className="font-display text-hero italic font-black text-cream drop-shadow-lg">
          {view.text.title}
        </h1>
        <p className="font-display text-lead text-cream-warm">{view.text.tagline}</p>
      </header>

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
        {[
          { step: -1, label: t('preview.prev'), glyph: '‹' },
          { step: 1, label: t('preview.next'), glyph: '›' },
        ].map((b) => (
          <button
            key={b.step}
            type="button"
            aria-label={b.label}
            onClick={() => go(b.step)}
            className="grid size-14 place-items-center rounded-pill border-[3px] border-ink bg-marquee font-display text-display text-ink shadow-[var(--offset-sm)_var(--color-onair)] transition-transform duration-fast ease-pop hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-cream active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
          >
            {b.glyph}
          </button>
        ))}
      </nav>
    </Stage>
  )
}
