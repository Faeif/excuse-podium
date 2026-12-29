import { LOCALE_REGISTRY } from '@ep/contracts'
import { normalizeLocale, SUPPORTED_LOCALES, type SupportedLocale } from '@ep/i18n'
import { useTranslation } from 'react-i18next'
import { setAppLocale } from '../app/i18n.ts'
import { Button } from './Button.tsx'

export interface LanguageSwitcherProps {
  compact?: boolean
}

export function LanguageSwitcher({ compact = false }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation()
  const current: SupportedLocale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language)

  // Automatically upgrade from quick 2-button toggle to an accessible native-name selector when 3+ UI locales ship.
  if (SUPPORTED_LOCALES.length > 2) {
    return (
      <label className="inline-flex items-center">
        <span className="sr-only">{t('lang.switcherAria')}</span>
        <select
          aria-label={t('lang.switcherAria')}
          value={current}
          onChange={(e) => setAppLocale(normalizeLocale(e.target.value))}
          className="min-h-11 cursor-pointer rounded-pill border-2 border-ink-soft bg-ink-soft px-3 font-display text-caption font-bold text-cream focus-visible:outline-3 focus-visible:outline-cream"
        >
          {SUPPORTED_LOCALES.map((loc) => (
            <option key={loc} value={loc} className="bg-ink text-cream">
              {LOCALE_REGISTRY[loc]?.nativeName ?? loc.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <fieldset
      aria-label={t('lang.switcherAria')}
      className="inline-flex items-center gap-1 rounded-pill border-2 border-ink-soft bg-ink-soft p-0.5"
    >
      {SUPPORTED_LOCALES.map((loc) => {
        const active = current === loc
        const label = compact ? t(`lang.${loc}Short`) : t(`lang.${loc}`)
        return (
          <Button
            key={loc}
            type="button"
            aria-pressed={active}
            onClick={() => setAppLocale(loc)}
            variant={active ? 'primary' : 'ghost'}
            size="sm"
            className={compact ? 'min-w-11 px-1!' : 'min-w-11'}
          >
            {label}
          </Button>
        )
      })}
    </fieldset>
  )
}
