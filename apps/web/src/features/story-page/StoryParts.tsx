import { assetUrl, hasAsset } from '@ep/assets'
import type { ActorVisual } from '@ep/contracts'
import type { ReactNode } from 'react'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { ActorAvatar } from '../../stage/renderers/ActorAvatar.tsx'

/** Every page about one story: its cover stays on the left while the rest is read. */
export function StoryColumns({ cover, children }: { cover: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
      {cover}
      <div className="flex min-w-0 flex-col gap-8">{children}</div>
    </div>
  )
}

export function StoryCover({ backdrop, portrait }: { backdrop: string; portrait?: string }) {
  const isFullPoster = !portrait && backdrop.startsWith('poster.')
  return (
    <div className="relative isolate aspect-[3/4] overflow-hidden rounded-card border-3 border-marquee bg-ink-soft shadow-offset-onair max-lg:aspect-[16/10] lg:sticky lg:top-24 lg:-rotate-1">
      {hasAsset(backdrop) && (
        <img
          src={assetUrl(backdrop, 1024)}
          alt=""
          className={
            isFullPoster
              ? 'absolute inset-0 -z-10 size-full object-cover object-top'
              : 'absolute inset-0 -z-10 size-full object-cover brightness-75'
          }
        />
      )}
      {portrait && hasAsset(portrait) && (
        <img
          src={assetUrl(portrait, 1024)}
          alt=""
          className="absolute inset-x-0 bottom-0 mx-auto h-[92%] object-contain object-bottom"
        />
      )}
    </div>
  )
}

interface CastCardProps {
  name: string
  portrait: string
  visual?: ActorVisual | undefined
  title?: string
  about: string
  line?: string
}

export function CastCard({ name, portrait, visual, title, about, line }: CastCardProps) {
  const showCustom = Boolean(visual && visual.kind !== 'portrait')
  return (
    <li className="flex gap-4 rounded-card border-2 border-cream/15 bg-ink-soft p-4">
      {(showCustom || hasAsset(portrait)) && (
        <ActorAvatar
          visual={visual}
          portrait={portrait}
          avatar
          size={256}
          className="size-24 shrink-0 rounded-md bg-ink object-contain p-1"
        />
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="font-display text-title font-bold text-cream">{name}</h3>
        {title && <p className="text-caption text-marquee">{title}</p>}
        <p className="text-small text-cream-dim">{keepThaiWords(about)}</p>
        {line && <p className="text-small text-cream italic">“{line}”</p>}
      </div>
    </li>
  )
}
