import type { AssetId } from '@ep/assets'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Sticker } from '../../ui/Sticker.tsx'

export const SETTINGS_TABS = [
  { id: 'account', labelKey: 'pages.settings.tabAccount', sticker: 'sticker.crown' },
  { id: 'audio', labelKey: 'pages.settings.tabAudio', sticker: 'sticker.mic' },
  { id: 'display', labelKey: 'pages.settings.tabDisplay', sticker: 'sticker.tv' },
  { id: 'safety', labelKey: 'pages.settings.tabSafety', sticker: 'sticker.shield' },
  { id: 'data', labelKey: 'pages.settings.tabData', sticker: 'sticker.lock' },
  { id: 'about', labelKey: 'pages.settings.tabAbout', sticker: 'sticker.info' },
] as const satisfies readonly { id: string; labelKey: string; sticker: AssetId }[]
export type SettingsTab = (typeof SETTINGS_TABS)[number]['id']

export function readSettingsTab(search: string): SettingsTab | null {
  const wanted = new URLSearchParams(search).get('tab')
  return SETTINGS_TABS.find(({ id }) => id === wanted)?.id ?? null
}

/** A full-width list on phones, a side menu from tablets up. */
export function SettingsNav({ current }: { current: SettingsTab }) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('pages.settings.heading')}>
      <ul className="max-md:divide-y-2 max-md:divide-ink max-md:rounded-card max-md:border-2 max-md:border-cream/15 max-md:bg-ink-soft md:flex md:flex-col md:gap-1">
        {SETTINGS_TABS.map(({ id, labelKey, sticker }) => (
          // The profile card above already covers the account on phones.
          <li key={id} className={id === 'account' ? 'max-md:hidden' : undefined}>
            <Link
              href={`/settings?tab=${id}`}
              aria-current={id === current ? 'page' : undefined}
              className={`flex min-h-16 items-center gap-3 px-4 font-display text-body font-bold focus-visible:outline-3 focus-visible:outline-cream md:min-h-12 md:rounded-md md:text-label ${
                id === current
                  ? 'text-cream md:bg-marquee md:text-ink'
                  : 'text-cream md:text-cream-dim md:hover:bg-ink-soft md:hover:text-cream'
              }`}
            >
              <Sticker id={sticker} size="md" className="md:size-7!" />
              <span className="flex-1">{t(labelKey)}</span>
              <span aria-hidden="true" className="text-lead text-cream-dim md:hidden">
                ›
              </span>
            </Link>
          </li>
        ))}
        <li className="md:hidden">
          <Link
            href="/episodes/mine"
            className="flex min-h-16 items-center gap-3 px-4 font-display text-body font-bold text-cream focus-visible:outline-3 focus-visible:outline-cream"
          >
            <Sticker id="sticker.books" size="md" />
            <span className="flex-1">{t('mine.heading', { ns: 'create' })}</span>
            <span aria-hidden="true" className="text-lead text-cream-dim">
              ›
            </span>
          </Link>
        </li>
      </ul>
    </nav>
  )
}
