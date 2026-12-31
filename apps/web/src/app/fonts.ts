import { isCjkLocale, normalizeContentLocale, resolveStoryLanguageSupport } from '@ep/contracts'

const loadedFontFamilies = new Set<string>()

const GOOGLE_FONT_URLS: Record<string, string> = {
  'Noto Sans KR':
    'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&display=swap',
  'Noto Sans JP':
    'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap',
  'Noto Sans TC':
    'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700&display=swap',
  'Noto Sans SC':
    'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap',
}

/**
 * Loads CJK webfonts on demand (0 KB overhead for th/en/id/vi/es/pt-BR visitors).
 * Applies exact BCP-47 `lang`, `data-cjk`, and `--font-cjk` to `<html>`.
 */
export function ensureLocaleFontLoaded(locale: string | null | undefined): void {
  if (typeof document === 'undefined' || !document.documentElement) return
  const normalized = normalizeContentLocale(locale) ?? 'th'
  const support = resolveStoryLanguageSupport(normalized)
  const root = document.documentElement
  root.lang = support.bcp47
  root.dataset.cjk = isCjkLocale(normalized) ? 'true' : 'false'

  const family = support.fontFamily
  if (!family) {
    root.style.removeProperty('--font-cjk')
    return
  }
  root.style.setProperty('--font-cjk', `"${family}"`)
  if (loadedFontFamilies.has(family)) return
  const href = GOOGLE_FONT_URLS[family]
  if (!href) return
  loadedFontFamilies.add(family)

  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  link.crossOrigin = 'anonymous'
  link.dataset.epFont = family
  document.head.appendChild(link)
}
