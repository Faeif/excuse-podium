import { type BoxStyle, resolveStoryTheme, type StoryTheme, type ThemeFont } from '@ep/contracts'
import type { CSSProperties, ReactNode } from 'react'

const FONT_STACK: Record<ThemeFont, string> = {
  display: 'var(--font-display, system-ui, sans-serif)',
  serif: 'Georgia, "Noto Serif Thai", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  pixel: 'ui-monospace, "Courier New", monospace',
  comic: '"Comic Neue", "IBM Plex Sans Thai", system-ui, sans-serif',
}

const BOX_CLASS: Record<BoxStyle, string> = {
  showtime: '',
  'vn-classic': '[--ep-box-radius:1rem] [--ep-box-border:2px]',
  'comic-bubble': '[--ep-box-radius:1.25rem] [--ep-box-border:3px]',
  'retro-rpg': '[--ep-box-radius:0.125rem] [--ep-box-border:3px]',
  'chat-phone': '[--ep-box-radius:1.25rem] [--ep-box-border:1px]',
  terminal: '[--ep-box-radius:0.25rem] [--ep-box-border:1px]',
  'cinema-sub': '[--ep-box-radius:0.5rem] [--ep-box-border:0px]',
  courtroom: '[--ep-box-radius:0.375rem] [--ep-box-border:2px]',
  'viral-shorts': '[--ep-box-radius:0.75rem] [--ep-box-border:3px]',
}

interface StoryThemeProviderProps {
  theme?: StoryTheme | undefined
  className?: string
  children: ReactNode
}

/**
 * Applies a validated, WCAG-contrast-checked StoryTheme onto stage chrome via CSS custom properties.
 * Declarative only: zero raw CSS injection or unsafe style attributes.
 */
export function StoryThemeProvider({ theme, className = '', children }: StoryThemeProviderProps) {
  const resolved = resolveStoryTheme(theme)
  const style = {
    '--ep-theme-accent': resolved.accent,
    '--ep-theme-surface': resolved.surface,
    '--ep-theme-ink': resolved.ink,
    '--ep-theme-font': FONT_STACK[resolved.font],
  } as CSSProperties

  return (
    <div
      data-box-style={resolved.boxStyle}
      data-hud-style={resolved.hudStyle}
      data-theme-font={resolved.font}
      style={style}
      className={`${BOX_CLASS[resolved.boxStyle]} ${className}`.trim()}
    >
      {children}
    </div>
  )
}
