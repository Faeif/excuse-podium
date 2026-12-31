import { assetUrl, hasAsset } from '@ep/assets'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Button } from '../../ui/index.ts'
import type { PublicSagaOpeningRoute } from './sagaApi.ts'
import { sagaAudio } from './sagaAudio.ts'

/** FronTia-style Opening Route Carousel ("อยากเริ่มจากบทไหนดี?") with synchronous audio unlock. */
export function RoutePickerOverlay({
  title,
  routes,
  onPickRoute,
}: {
  title: string
  routes: readonly PublicSagaOpeningRoute[]
  onPickRoute: (route: PublicSagaOpeningRoute) => void
}) {
  const { t, i18n } = useTranslation('solo')
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [entering, setEntering] = useState(false)
  const active = routes[selectedIdx] ?? routes[0]
  if (!active) return null
  const hasThaiOpening =
    !i18n.language.startsWith('th') &&
    routes.some((r) => /[\u0E00-\u0E7F]/.test(r.title + r.subtitle))

  const coverOf = (route: PublicSagaOpeningRoute) =>
    route.coverUrl ??
    (hasAsset(route.coverAssetId) ? assetUrl(route.coverAssetId, 1024) : undefined)

  function handleStart() {
    if (!active || entering) return
    // Synchronously unlock Web Audio inside the click gesture for iOS Safari / Chrome
    sagaAudio.unlock()
    setEntering(true)
    window.setTimeout(() => onPickRoute(active), 220)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: entering ? 0 : 1, scale: entering ? 1.03 : 1 }}
      transition={{ duration: 0.24 }}
      className="relative flex min-h-dvh w-full flex-col justify-between overflow-hidden bg-ink text-cream"
    >
      {/* Ambient Blurred Backdrop of Active Route */}
      {coverOf(active) && (
        <img
          src={coverOf(active)}
          alt=""
          className="pointer-events-none absolute inset-0 size-full scale-110 object-cover opacity-35 blur-2xl transition-all duration-500"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/60 to-ink" />

      <header className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center gap-2 px-5 pt-[max(2rem,env(safe-area-inset-top))] text-center">
        <span className="rounded-pill border border-marquee/50 bg-ink/80 px-3.5 py-1 font-display text-micro font-bold text-marquee backdrop-blur-md">
          {t('saga.headphonesHint')}
        </span>
        <h1 className="mt-1 font-display text-heading font-black text-cream sm:text-display">
          {t('saga.routePickerTitle')}
        </h1>
        <p className="max-w-xl text-small text-cream-dim">
          {keepThaiWords(title)} · {t('saga.routePickerSubtitle')}
        </p>
        {hasThaiOpening && (
          <p className="mt-1 rounded-pill border border-logic/45 bg-logic/15 px-3 py-1 text-caption font-bold text-cream backdrop-blur-md">
            {t('saga.openingLangFallback', {
              defaultValue:
                'Opening intro is in Thai · AI Director replies in your language after your first choice',
            })}
          </p>
        )}
      </header>

      {/* Horizontal Portrait Route Carousel */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl snap-x snap-mandatory gap-4 overflow-x-auto px-5 py-6 [scrollbar-width:thin]">
        {routes.map((route, idx) => {
          const isSelected = idx === selectedIdx
          const img = coverOf(route)
          return (
            <button
              key={route.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`group relative flex w-64 shrink-0 snap-center cursor-pointer flex-col justify-end overflow-hidden rounded-card border-2 text-left transition-all sm:w-72 ${
                isSelected
                  ? 'scale-[1.02] border-marquee shadow-offset-onair'
                  : 'border-cream/15 opacity-75 hover:border-cream/40 hover:opacity-100'
              }`}
              style={{ aspectRatio: '3 / 4' }}
            >
              {img && (
                <img
                  src={img}
                  alt={route.title}
                  className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/45 to-transparent" />
              {route.badge && (
                <span className="absolute top-3 left-3 rounded-pill border border-marquee/50 bg-ink/85 px-2.5 py-0.5 font-display text-micro font-bold text-marquee backdrop-blur-sm">
                  {route.badge}
                </span>
              )}
              <div className="relative z-10 flex flex-col gap-1.5 p-4">
                <h2 className="font-display text-lead font-black text-cream">
                  {keepThaiWords(route.title)}
                </h2>
                <p className="line-clamp-3 font-novel text-caption leading-relaxed text-cream-dim">
                  {keepThaiWords(route.subtitle)}
                </p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Bottom Start Action */}
      <footer className="relative z-10 mx-auto flex w-full max-w-md flex-col items-center gap-3 px-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <Button variant="primary" size="lg" className="w-full" onClick={handleStart}>
          {t('saga.routeStartCta')}
        </Button>
      </footer>
    </motion.div>
  )
}
