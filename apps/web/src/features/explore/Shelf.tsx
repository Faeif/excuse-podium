import { type ReactNode, useCallback, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Bone } from '../../ui/Bones.tsx'
import { isBack, useNear } from './useGrowingList.ts'

const COLUMNS = {
  poster:
    'auto-cols-[62%] sm:auto-cols-[35%] md:auto-cols-[27%] lg:auto-cols-[23%] 2xl:auto-cols-[18.5%]',
  face: 'auto-cols-[28%] sm:auto-cols-[16%] lg:auto-cols-[12%] 2xl:auto-cols-[9%]',
  wide: 'auto-cols-[82%] sm:auto-cols-[48%] lg:auto-cols-[34%] 2xl:auto-cols-[26%]',
}
const ROW = 'grid grid-flow-col gap-4 max-sm:gap-3'

interface ShelfProps {
  title: string
  hint?: string
  /** Where everything of this kind is. */
  all?: { href: string; label: string }
  look?: keyof typeof COLUMNS
  children: ReactNode
}

/** One row of stories. It runs on past the edge, and the arrows bring the rest. */
export function Shelf({ title, hint, all, look = 'poster', children }: ShelfProps) {
  const id = useId()
  const row = useRef<HTMLUListElement>(null)
  return (
    <section
      aria-labelledby={id}
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 380px' }}
      className="flex min-w-0 flex-col gap-3"
    >
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={id}
            className="font-display text-title font-black text-balance text-cream italic sm:text-heading"
          >
            {keepThaiWords(title)}
          </h2>
          {hint && <p className="text-label text-cream-dim">{keepThaiWords(hint)}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {all && (
            <Link
              href={all.href}
              className="inline-flex min-h-11 items-center rounded-pill px-3 font-display text-label font-bold text-marquee hover:underline focus-visible:outline-3 focus-visible:outline-cream"
            >
              {all.label}
            </Link>
          )}
          <Arrows row={row} />
        </div>
      </header>
      <ul
        ref={row}
        className={`${ROW} ${COLUMNS[look]} -mx-4 snap-x scroll-px-4 overflow-x-auto px-4 pt-2 pb-3 [scrollbar-width:none] sm:-mx-2 sm:scroll-px-2 sm:px-2 [&>li]:snap-start`}
      >
        {children}
      </ul>
    </section>
  )
}

function Arrows({ row }: { row: React.RefObject<HTMLUListElement | null> }) {
  const { t } = useTranslation()
  const turn = (way: 1 | -1) =>
    row.current?.scrollBy({ left: way * row.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <div className="hidden gap-1 md:flex">
      {([-1, 1] as const).map((way) => (
        <button
          key={way}
          type="button"
          aria-label={t(way === 1 ? 'pages.explore.next' : 'pages.explore.back')}
          onClick={() => turn(way)}
          className="inline-flex size-11 cursor-pointer items-center justify-center rounded-pill border-2 border-cream/20 font-display text-lead font-bold text-cream transition-colors hover:border-marquee hover:text-marquee focus-visible:outline-3 focus-visible:outline-cream"
        >
          <span aria-hidden="true">{way === 1 ? '→' : '←'}</span>
        </button>
      ))}
    </div>
  )
}

/** Puts up its row only when somebody comes near it, so the first screen loads first. */
export function LaterShelf({ children }: { children: ReactNode }) {
  const [isNear, setIsNear] = useState(isBack)
  const near = useCallback(() => setIsNear(true), [])
  const place = useNear(near, !isNear)
  if (isNear) return children
  return (
    <div ref={place} aria-hidden="true" className="flex flex-col gap-4 overflow-hidden">
      <Bone className="h-8 w-56" />
      <div className={`${ROW} ${COLUMNS.poster}`}>
        {[0, 1, 2, 3, 4, 5, 6].map((index) => (
          <Bone key={index} className="mb-16 aspect-[3/4] rounded-card" />
        ))}
      </div>
    </div>
  )
}
