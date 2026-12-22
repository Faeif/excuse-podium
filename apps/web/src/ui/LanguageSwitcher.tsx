import { normalizeLocale, SUPPORTED_LOCALES, type SupportedLocale } from '@ep/i18n'
import { useTranslation } from 'react-i18next'
import { setAppLocale } from '../app/i18n.ts'

export interface LanguageSwitcherProps {
  compact?: boolean
}

export function LanguageSwitcher({ compact = false }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation()
  const current: SupportedLocale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language)

  return (
    <fieldset
      aria-label={t('lang.switcherAria')}
      className="inline-flex items-center gap-1 rounded-pill border-2 border-ink-soft bg-ink-soft p-0.5"
    >
      {SUPPORTED_LOCALES.map((loc) => {
        const active = current === loc
        const label = compact ? t(`lang.${loc}Short`) : t(`lang.${loc}`)
        return (
          <button
            key={loc}
            type="button"
            aria-pressed={active}
            onClick={() => setAppLocale(loc)}
            className={`min-h-11 min-w-11 cursor-pointer rounded-pill px-3 py-1 font-display text-caption font-extrabold transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
              active ? 'bg-marquee text-ink' : 'text-cream-dim hover:text-cream'
            }`}
          >
            {label}
          </button>
        )
      })}
    </fieldset>
  )
}
