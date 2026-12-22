import type { PlayMode } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Pill, type PillTone } from '../../ui/Pill.tsx'

const MODE_PILL = {
  party: { labelKey: 'pages.episodes.modeParty', tone: 'marquee' },
  solo: { labelKey: 'pages.episodes.modeSolo', tone: 'drama' },
  online: { labelKey: 'pages.episodes.modeOnline', tone: 'saved' },
} as const satisfies Record<PlayMode, { labelKey: string; tone: PillTone }>

export function ModePills({ modes }: { modes: readonly PlayMode[] }) {
  const { t } = useTranslation()
  return (
    <ul aria-label={t('pages.episodes.modesLabel')} className="flex min-h-7 flex-wrap gap-2">
      {modes.map((mode) => (
        <li key={mode}>
          <Pill tone={MODE_PILL[mode].tone}>{t(MODE_PILL[mode].labelKey)}</Pill>
        </li>
      ))}
    </ul>
  )
}
