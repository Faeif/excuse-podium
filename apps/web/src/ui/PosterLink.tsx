import { assetUrl, hasAsset } from '@ep/assets'
import type { ReactNode } from 'react'
import { Link } from 'wouter'
import { keepThaiWords } from '../lib/thaiWrap.ts'

interface PosterLinkProps {
  href: string
  title: string
  hook: string
  backdrop: string
  portrait: string
  /** What the character says when somebody points at the poster or holds it. */
  line?: string | undefined
  /** Who made it. */
  by?: string | null
  /** Their face, next to the name. */
  face?: ReactNode
  /** Optional custom visual artwork layer (e.g. live 2.5D Stickman / Pixel cover preview). */
  visualArt?: ReactNode
  /** Optional intent-based prefetch when user hovers or focuses the poster. */
  onIntent?: (() => void) | undefined
  /** Optional quick-view intercept on plain left-click (preserves Cmd/Ctrl+click new tab). */
  onOpen?: (() => void) | undefined
  /** What lies over the picture. */
  children?: ReactNode
}

function resolvePosterImg(id: string | undefined): string | null {
  if (!id) return null
  if (id.startsWith('cas.')) return `/api/assets/${id}`
  if (id.startsWith('/')) return id
  return hasAsset(id) ? assetUrl(id, 512) : null
}

/** A story as a poster: its place, its main character, and what it is about. */
export function PosterLink({
  href,
  title,
  hook,
  backdrop,
  portrait,
  line,
  by,
  face,
  visualArt,
  onIntent,
  onOpen,
  children,
}: PosterLinkProps) {
  const backdropSrc = resolvePosterImg(backdrop)
  const portraitSrc = resolvePosterImg(portrait)
  return (
    <Link
      href={href}
      onPointerEnter={onIntent}
      onFocus={onIntent}
      onClick={(e) => {
        if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        onOpen()
      }}
      className="group flex flex-col gap-2 rounded-card transition-transform duration-200 ease-out hover:-translate-y-1.5 focus-visible:-translate-y-1.5 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-cream active:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-card border-2 border-cream/15 bg-ink-soft transition-colors group-hover:border-marquee">
        {visualArt ? (
          visualArt
        ) : (
          <>
            {backdropSrc && (
              <img
                src={backdropSrc}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 size-full object-cover brightness-75"
              />
            )}
            {portraitSrc && (
              <img
                src={portraitSrc}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-x-0 bottom-0 mx-auto h-[88%] origin-bottom object-contain transition-transform duration-200 ease-out group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none"
              />
            )}
          </>
        )}
        {line && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 top-2 z-10 line-clamp-4 origin-bottom scale-75 rounded-md border-2 border-ink bg-cream px-2 py-1.5 font-display text-caption font-bold text-ink opacity-0 transition duration-200 ease-out group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
          >
            {keepThaiWords(line)}
          </span>
        )}
        {children}
      </div>
      <h3 className="font-display text-label font-bold text-balance text-cream">
        {keepThaiWords(title)}
      </h3>
      {by && (
        <p className="-mt-1 flex items-center gap-1.5 text-caption font-bold text-marquee">
          {face}
          <span className="line-clamp-1">{by}</span>
        </p>
      )}
      <p className="line-clamp-2 text-caption text-cream-dim max-sm:hidden">
        {keepThaiWords(hook)}
      </p>
    </Link>
  )
}
