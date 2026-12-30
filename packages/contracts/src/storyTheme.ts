import { z } from 'zod'

export const BOX_STYLES = [
  'showtime',
  'vn-classic',
  'comic-bubble',
  'retro-rpg',
  'chat-phone',
  'terminal',
  'cinema-sub',
  'courtroom',
  'viral-shorts',
] as const
export type BoxStyle = (typeof BOX_STYLES)[number]

export const THEME_FONTS = ['display', 'serif', 'mono', 'pixel', 'comic'] as const
export type ThemeFont = (typeof THEME_FONTS)[number]

export const HUD_STYLES = ['podium', 'rpg-bars', 'hearts', 'gauge', 'minimal', 'hidden'] as const
export type HudStyle = (typeof HUD_STYLES)[number]

const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a 6-digit hex color like #ff3366')

/**
 * Per-story visual skin for dialogue boxes, typography, HUD meters, and palette.
 * Declarative JSON only (zero raw CSS/HTML) so mobile layouts and XSS safety hold everywhere.
 */
export const StoryTheme = z
  .object({
    boxStyle: z.enum(BOX_STYLES).default('showtime'),
    font: z.enum(THEME_FONTS).default('display'),
    hudStyle: z.enum(HUD_STYLES).default('podium'),
    accent: HexColor.optional(),
    surface: HexColor.optional(),
    ink: HexColor.optional(),
  })
  .strict()
export type StoryTheme = z.infer<typeof StoryTheme>

export const DEFAULT_STORY_THEME: StoryTheme = {
  boxStyle: 'showtime',
  font: 'display',
  hudStyle: 'podium',
}

export interface ResolvedStoryTheme {
  boxStyle: BoxStyle
  font: ThemeFont
  hudStyle: HudStyle
  accent: string
  surface: string
  ink: string
}

const BOX_DEFAULTS: Record<BoxStyle, { accent: string; surface: string; ink: string }> = {
  showtime: { accent: '#f5b82e', surface: '#12131c', ink: '#fbf7ee' },
  'vn-classic': { accent: '#f472b6', surface: '#141124', ink: '#f8fafc' },
  'comic-bubble': { accent: '#ef4444', surface: '#ffffff', ink: '#111827' },
  'retro-rpg': { accent: '#38bdf8', surface: '#0f172a', ink: '#f8fafc' },
  'chat-phone': { accent: '#22c55e', surface: '#0b141a', ink: '#e9edef' },
  terminal: { accent: '#22c55e', surface: '#050b07', ink: '#86efac' },
  'cinema-sub': { accent: '#fbbf24', surface: '#09090b', ink: '#fafafa' },
  courtroom: { accent: '#dc2626', surface: '#171326', ink: '#fef9c3' },
  'viral-shorts': { accent: '#facc15', surface: '#0c0a09', ink: '#facc15' },
}

function channelLuminance(hexPair: string): number {
  const s = Number.parseInt(hexPair, 16) / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const r = channelLuminance(clean.slice(0, 2))
  const g = channelLuminance(clean.slice(2, 4))
  const b = channelLuminance(clean.slice(4, 6))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA)
  const lumB = relativeLuminance(hexB)
  const lighter = Math.max(lumA, lumB)
  const darker = Math.min(lumA, lumB)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * Resolves defaults and enforces WCAG AA readability (>= 4.5 contrast between ink and surface).
 */
export function resolveStoryTheme(theme?: Partial<StoryTheme> | null): ResolvedStoryTheme {
  const boxStyle: BoxStyle = theme?.boxStyle ?? DEFAULT_STORY_THEME.boxStyle
  const preset = BOX_DEFAULTS[boxStyle]
  const surface = theme?.surface ?? preset.surface
  const accent = theme?.accent ?? preset.accent
  let ink = theme?.ink ?? preset.ink
  if (contrastRatio(surface, ink) < 4.5) {
    const lightContrast = contrastRatio(surface, '#fafafa')
    const darkContrast = contrastRatio(surface, '#111827')
    ink = lightContrast >= darkContrast ? '#fafafa' : '#111827'
  }
  return {
    boxStyle,
    font: theme?.font ?? DEFAULT_STORY_THEME.font,
    hudStyle: theme?.hudStyle ?? DEFAULT_STORY_THEME.hudStyle,
    accent,
    surface,
    ink,
  }
}
