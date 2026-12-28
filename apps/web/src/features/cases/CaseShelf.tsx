import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { CasePoster } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { posed } from '../../stage/posed.ts'
import { Shelf } from '../explore/Shelf.tsx'
import { readSoloSave } from '../solo/soloSave.ts'
import { useCases } from './useCases.ts'

/** Mysteries to search and solve. Nothing is shown when they cannot be loaded. */
export function CaseShelf({ without, title }: { without?: string; title?: string }) {
  const { t } = useTranslation('solo')
  const cases = useCases()
  if (!Array.isArray(cases)) return null
  const shown = cases.filter(({ id }) => id !== without)
  if (shown.length === 0) return null
  return (
    <Shelf
      title={title ?? t('cases.heading')}
      look="wide"
      {...(!title && { hint: t('cases.hint') })}
    >
      {shown.map((mystery) => (
        <li key={mystery.id}>
          <CaseCard mystery={mystery} />
        </li>
      ))}
    </Shelf>
  )
}

function CaseCard({ mystery }: { mystery: CasePoster }) {
  const { t } = useTranslation('solo')
  const { id, title, tagline, backdrop, portrait, pose, endings } = mystery
  const face = posed(portrait, pose)
  const found = readSoloSave(id).endings.length
  return (
    <Link
      href={`/cases/${id}`}
      className="group relative isolate flex aspect-video flex-col justify-end overflow-hidden rounded-card border-2 border-cream/15 p-4 transition-[translate,border-color] duration-fast hover:-translate-y-1 hover:border-marquee focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-cream motion-reduce:transition-none"
    >
      {hasAsset(backdrop) && (
        <img
          src={assetUrl(backdrop as AssetId, 768)}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-20 size-full object-cover"
        />
      )}
      <span className="absolute inset-0 -z-20 bg-gradient-to-t from-ink via-ink/50 to-transparent" />
      {hasAsset(face) && (
        <img
          src={assetUrl(face as AssetId, 512)}
          alt=""
          loading="lazy"
          className="absolute right-0 bottom-0 -z-10 h-[88%] w-2/5 object-contain object-bottom transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
        />
      )}
      <h3 className="max-w-3/5 font-display text-title font-black text-balance text-cream">
        {keepThaiWords(title)}
      </h3>
      <p className="line-clamp-2 max-w-3/5 text-caption text-cream-dim">{keepThaiWords(tagline)}</p>
      <p className="text-caption font-bold text-marquee">
        {t('cases.endings', { total: endings, found })}
      </p>
    </Link>
  )
}
