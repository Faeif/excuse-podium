import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { SoloTurnResponse } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { playSound } from '../../sfx/sfx.ts'
import { Modal } from '../../ui/Modal.tsx'

type Answer = Extract<SoloTurnResponse['next'], { kind: 'answer' }>
export type Places = NonNullable<Answer['map']>

/** The places one can walk to, the way they look. */
export function PlaceMap({
  places,
  isWide = false,
  onWalk,
}: {
  places: Places
  isWide?: boolean
  onWalk: (to: string) => void
}) {
  const { t } = useTranslation('solo')
  return (
    <ul className={`grid gap-3 ${isWide ? 'sm:grid-cols-2 md:grid-cols-3' : 'grid-cols-1 p-3'}`}>
      {places.map(({ to, name, backdrop, isHere, isOpen, isNew }) => (
        <li key={to}>
          <button
            type="button"
            disabled={isHere || !isOpen}
            onClick={() => {
              playSound({ id: 'steps' })
              onWalk(to)
            }}
            className={`group relative flex aspect-video w-full cursor-pointer items-end overflow-hidden rounded-card border-3 text-left focus-visible:outline-3 focus-visible:outline-cream disabled:cursor-default ${isHere ? 'border-marquee' : 'border-cream/20 enabled:hover:border-cream'}`}
          >
            {hasAsset(backdrop) && (
              <img
                src={assetUrl(backdrop as AssetId, 768)}
                alt=""
                className={`absolute inset-0 size-full object-cover transition-transform duration-slow group-enabled:group-hover:scale-105 ${isOpen ? '' : 'brightness-30 grayscale'}`}
              />
            )}
            <span className="absolute inset-0 bg-linear-to-t from-ink/90 via-ink/10 to-transparent" />
            <span className="relative flex w-full items-center gap-2 p-2.5 font-display text-label font-bold">
              {(isHere || !isOpen) && <span aria-hidden="true">{isHere ? '📍' : '🔒'}</span>}
              <span className="min-w-0 flex-1">{keepThaiWords(name)}</span>
              {isHere && <span className="text-caption text-marquee">{t('map.here')}</span>}
              {!isOpen && <span className="text-caption text-cream-dim">{t('map.closed')}</span>}
              {isNew && isOpen && (
                <span className="rounded-pill bg-onair px-2 text-caption">{t('map.new')}</span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function MapDialog({
  onClose,
  onWalk,
  places,
}: {
  places: Places
  onWalk: (to: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  return (
    <Modal open isWide title={t('map.title')} onClose={onClose}>
      <PlaceMap
        isWide
        places={places}
        onWalk={(to) => {
          onClose()
          onWalk(to)
        }}
      />
    </Modal>
  )
}
