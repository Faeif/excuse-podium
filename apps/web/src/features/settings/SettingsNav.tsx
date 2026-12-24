import type { AssetId } from '@ep/assets'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Sticker } from '../../ui/Sticker.tsx'

const SETTINGS_GROUPS = [
  {
    labelKey: 'pages.settings.groupAccount',
    tabs: [
      { id: 'account', labelKey: 'pages.settings.tabAccount', sticker: 'sticker.crown' },
      { id: 'audio', labelKey: 'pages.settings.tabAudio', sticker: 'sticker.mic' },
      { id: 'display', labelKey: 'pages.settings.tabDisplay', sticker: 'sticker.tv' },
    ],
  },
  {
    labelKey: 'pages.settings.groupCreate',
    tabs: [{ id: 'agents', labelKey: 'pages.settings.tabAgents', sticker: 'sticker.pencil' }],
  },
  {
    labelKey: 'pages.settings.groupPlan',
    tabs: [{ id: 'plan', labelKey: 'pages.settings.tabPlan', sticker: 'coin.mic-39' }],
  },
  {
    labelKey: 'pages.settings.groupOther',
    tabs: [
      { id: 'safety', labelKey: 'pages.settings.tabSafety', sticker: 'sticker.shield' },
      { id: 'data', labelKey: 'pages.settings.tabData', sticker: 'sticker.lock' },
      { id: 'about', labelKey: 'pages.settings.tabAbout', sticker: 'sticker.info' },
    ],
  },
] as const satisfies readonly {
  labelKey: string
  tabs: readonly { id: string; labelKey: string; sticker: AssetId }[]
}[]
type Tab = (typeof SETTINGS_GROUPS)[number]['tabs'][number]
export type SettingsTab = Tab['id']
const TABS: readonly Tab[] = SETTINGS_GROUPS.flatMap(({ tabs }): readonly Tab[] => tabs)

export function readSettingsTab(search: string): SettingsTab | null {
  const wanted = new URLSearchParams(search).get('tab')
  return TABS.find(({ id }) => id === wanted)?.id ?? null
}

const LIST =
  'max-md:divide-y-2 max-md:divide-ink max-md:rounded-card max-md:border-2 max-md:border-cream/15 max-md:bg-ink-soft md:flex md:flex-col md:gap-1'

/** Full-width lists on phones, a side menu from tablets up. */
export function SettingsNav({ current }: { current: SettingsTab }) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('pages.settings.heading')} className="flex flex-col gap-4">
      {SETTINGS_GROUPS.map(({ labelKey, tabs }) => (
        <section key={labelKey}>
          <h2 className="mb-1 px-4 font-display text-caption font-bold text-cream-dim">
            {t(labelKey)}
          </h2>
          <ul className={LIST}>
            {tabs.map((tab) => (
              // The profile card above already covers the account on phones.
              <li key={tab.id} className={tab.id === 'account' ? 'max-md:hidden' : undefined}>
                <TabLink tab={tab} isCurrent={tab.id === current} />
              </li>
            ))}
            {labelKey === 'pages.settings.groupCreate' && (
              <li className="md:hidden">
                <Link href="/episodes/mine" className={`${ROW} text-cream`}>
                  <Sticker id="sticker.books" size="md" />
                  <span className="flex-1">{t('mine.heading', { ns: 'create' })}</span>
                  <Chevron />
                </Link>
              </li>
            )}
          </ul>
        </section>
      ))}
    </nav>
  )
}

const ROW =
  'flex min-h-16 items-center gap-3 px-4 font-display text-body font-bold focus-visible:outline-3 focus-visible:outline-cream'

function TabLink({ tab: { id, labelKey, sticker }, isCurrent }: { tab: Tab; isCurrent: boolean }) {
  const { t } = useTranslation()
  return (
    <Link
      href={`/settings?tab=${id}`}
      aria-current={isCurrent ? 'page' : undefined}
      className={`${ROW} md:min-h-12 md:rounded-md md:text-label ${
        isCurrent
          ? 'text-cream md:bg-marquee md:text-ink'
          : 'text-cream md:text-cream-dim md:hover:bg-ink-soft md:hover:text-cream'
      }`}
    >
      <Sticker id={sticker} size="md" className="md:size-7!" />
      <span className="flex-1">{t(labelKey)}</span>
      <Chevron />
    </Link>
  )
}

function Chevron() {
  return (
    <span aria-hidden="true" className="text-lead text-cream-dim md:hidden">
      ›
    </span>
  )
}
