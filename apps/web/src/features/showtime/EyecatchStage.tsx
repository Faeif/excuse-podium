import { assetUrl, hasAsset } from '@ep/assets'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import type { StageView } from '../../content.ts'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { resolveCastRigAsset } from '../../stage/CastRig.tsx'
import { Button } from '../../ui/Button.tsx'

const ENTRANCE = { type: 'spring', stiffness: 170, damping: 20 } as const
const backdropUrl = (id: string) => assetUrl(hasAsset(id) ? id : 'backdrop.game-show-stage', 1536)
/** Past this, the headline shrinks and moves up so the cast does not stand on it. */
const LONG_HEADLINE_CHARS = 90
const CREDITS = ['starring', 'with', 'and'] as const

export function EyecatchStage({
  stageView: { spec, text },
  situation,
  excuseSeconds,
  onSkip,
}: {
  stageView: StageView
  situation?: string
  excuseSeconds: number
  onSkip?: (() => void) | undefined
}) {
  const { t } = useTranslation('cards')
  const reducedMotion = useReducedMotion()
  const headline = situation ?? text.title
  const isLong = headline.length > LONG_HEADLINE_CHARS
  return (
    <section
      aria-labelledby="episode-title"
      className="relative isolate flex flex-1 flex-col overflow-hidden bg-ink text-ink"
    >
      <img
        src={backdropUrl(spec.backdrop)}
        alt=""
        className="absolute inset-0 -z-20 h-full w-full object-cover opacity-50 grayscale"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-15"
        style={{
          backgroundImage:
            'repeating-conic-gradient(from 0deg at 50% 45%, var(--color-cream) 0deg 4deg, transparent 4deg 12deg)',
        }}
      />
      {onSkip && (
        <Button variant="secondary" className="absolute top-6 right-8 z-20" onClick={onSkip}>
          {t('chrome.skip')}
        </Button>
      )}
      <motion.div
        initial={reducedMotion ? false : { x: '-110%', rotate: -6 }}
        animate={{ x: 0, rotate: -6 }}
        transition={ENTRANCE}
        className={`absolute inset-x-[-5%] flex min-h-[38%] flex-col items-center justify-center gap-3 border-y-5 border-ink bg-marquee px-40 py-6 text-center max-lg:px-8 shadow-offset-onair ${isLong ? 'top-[12%]' : 'top-[20%]'}`}
      >
        {situation && (
          <p className="rounded-pill bg-ink px-5 py-1.5 font-display text-lead font-bold text-marquee max-lg:text-label">
            {text.title}
          </p>
        )}
        <h1
          id="episode-title"
          className={`font-display font-black text-balance break-words italic ${isLong ? 'max-w-5xl text-title 2xl:text-heading' : 'text-hero max-lg:text-title'}`}
        >
          {keepThaiWords(headline)}
        </h1>
        <p className="line-clamp-2 max-w-4xl font-display text-title font-bold text-balance max-lg:text-body">
          {situation ? t('chrome.excuseIn', { seconds: excuseSeconds }) : text.tagline}
        </p>
      </motion.div>
      <ul
        className={`absolute inset-x-0 bottom-0 grid grid-cols-3 ${isLong ? 'h-[40%]' : 'h-[46%]'}`}
      >
        {spec.cast.map(({ id, asset }, index) => {
          const picture = resolveCastRigAsset(spec.id, id, 'neutral', asset, 'lg')
          return (
            <motion.li
              key={id}
              initial={reducedMotion ? false : { y: '60%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ ...ENTRANCE, delay: 0.25 + index * 0.12 }}
              className="flex min-h-0 min-w-0 items-end justify-center"
            >
              {picture && (
                <img
                  src={picture.src}
                  alt=""
                  className="h-full min-w-0 shrink object-contain object-bottom"
                />
              )}
              <p className="z-10 -ml-16 mb-5 rounded-md border-2 border-cream/30 bg-ink/90 px-3 py-1.5 font-display text-title font-black text-cream max-lg:-ml-12 max-lg:px-2 max-lg:text-label">
                <span className="block text-body font-bold text-marquee max-lg:text-caption">
                  {t(`chrome.credits.${CREDITS[index] ?? 'and'}`)}
                </span>
                {text.cast[id]?.name}
              </p>
            </motion.li>
          )
        })}
      </ul>
    </section>
  )
}
