import type { OwnCreator } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { CreatorFace } from './CreatorFace.tsx'
import { CreatorForm } from './CreatorForm.tsx'
import { fetchOwnCreator } from './creatorsApi.ts'
import { useLoaded } from './useLoaded.ts'

/** Asked for with the first story that goes out, and only shown after that. */
export function PenName() {
  const { t } = useTranslation('create')
  const [loaded, setCreator] = useLoaded<{ own: OwnCreator }>(
    async () => ({ own: await fetchOwnCreator() }),
    'own',
  )
  if (!loaded || loaded === 'failed') return null
  const { own } = loaded
  return (
    <section className="flex flex-col gap-3 rounded-md bg-ink p-4">
      {own ? (
        <p className="flex items-center gap-3 text-label">
          <CreatorFace face={own.face} frame={own.frame} />
          <span className="min-w-0 flex-1">
            {t('creator.publishedAs')}{' '}
            <strong className="font-display text-marquee">{own.name}</strong>
          </span>
          <Link
            href={`/c/${own.id}`}
            className="inline-flex min-h-11 items-center underline focus-visible:outline-3 focus-visible:outline-cream"
          >
            {t('creator.myPage')}
          </Link>
        </p>
      ) : (
        <>
          <div>
            <h3 className="font-display text-label font-bold">{t('creator.form.heading')}</h3>
            <p className="text-small text-cream-dim">{t('creator.form.hint')}</p>
          </div>
          <CreatorForm creator={null} onSaved={(saved) => setCreator({ own: saved })} />
        </>
      )}
    </section>
  )
}
