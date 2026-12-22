import { assetUrl, hasAsset } from '@ep/assets'
import { useTranslation } from 'react-i18next'
import type { StageView } from '../../content.ts'
import { Pill } from '../../ui/Pill.tsx'

export function EpisodeFacts({ stage }: { stage: StageView }) {
  const { t } = useTranslation('entry')
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Pill>{t('episodes.situations', { count: stage.spec.situations.length })}</Pill>
      <Pill>{t('pages.episodes.castCount', { ns: 'common', count: stage.spec.cast.length })}</Pill>
      {stage.spec.cast.map(({ id, asset, role }) => (
        <Pill key={id} tone={role === 'lead' ? 'marquee' : 'cream'}>
          {hasAsset(asset) && (
            <img className="size-10 rounded-pill object-cover" src={assetUrl(asset, 128)} alt="" />
          )}
          {stage.text.cast[id]?.name} · {t(`episodes.${role}`)}
        </Pill>
      ))}
    </div>
  )
}
