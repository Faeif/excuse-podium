import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Sticker } from '../../ui/Sticker.tsx'
import { useCatalog } from '../catalog/useCatalog.ts'
import { partsOf } from './parts.ts'
import { readSoloSave } from './soloSave.ts'
import { storyPath } from './storyPath.ts'

/** Where this story stands among the parts it belongs to, and which of them are open. */
export function PartList({ storyId }: { storyId: string }) {
  const { t, i18n } = useTranslation('solo')
  const { catalog } = useCatalog()
  const parts = partsOf(catalog?.items ?? [], storyId)
  if (parts.length === 0) return null
  const isFinished = (id: string | undefined) => !!id && readSoloSave(id).endings.length > 0
  return (
    <nav aria-label={t('parts.heading')}>
      <ol className="flex flex-col gap-2">
        {parts.map(({ id, number, titleTh, titleEn }, index) => {
          const isHere = id === storyId
          const isOpen = index === 0 || isFinished(parts[index - 1]?.id)
          return (
            <li key={id}>
              <Link
                href={storyPath(id)}
                aria-current={isHere ? 'page' : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-md border-2 px-3 py-2 focus-visible:outline-3 focus-visible:outline-cream ${isHere ? 'border-marquee bg-ink-soft' : 'border-cream/15 hover:border-marquee'}`}
              >
                <span className="shrink-0 font-display text-label font-black text-marquee">
                  {t('parts.number', { number })}
                </span>
                <span className="min-w-0 flex-1 truncate font-display text-label font-bold text-cream">
                  {keepThaiWords(pickLocale(i18n.language, titleTh, titleEn))}
                </span>
                {isFinished(id) && <Sticker id="sticker.star" size="xs" alt={t('parts.done')} />}
                {!isFinished(id) && !isOpen && (
                  <span className="shrink-0 text-caption text-cream-dim">
                    🔒 {t('parts.locked')}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
