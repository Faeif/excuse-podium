import { useTranslation } from 'react-i18next'
import { parseDualToneMessage, renderPlayerTemplate } from '../lib/storyFormat.ts'

export type DualToneSurface = 'dark' | 'paper'

export interface DualToneTextProps {
  text: string
  surface: DualToneSurface
  /** When set, `{{player}}` / `{{user}}` placeholders are filled before parsing. */
  playerName?: string | null
  className?: string
}

const SURFACE_CLASS = {
  dark: {
    narration: 'text-cream-dim',
    dialogue: 'text-cream',
    header: 'border-marquee bg-ink text-marquee',
  },
  paper: {
    narration: 'text-ink/70',
    dialogue: 'text-ink',
    header: 'border-ink bg-marquee text-ink',
  },
} as const satisfies Record<DualToneSurface, Record<string, string>>

export function DualToneText({ text, surface, playerName, className = '' }: DualToneTextProps) {
  const { t } = useTranslation()
  const source =
    playerName === undefined
      ? text
      : renderPlayerTemplate(text, playerName, t('story.playerFallback'))
  const tone = SURFACE_CLASS[surface]

  return (
    <div className={`flex flex-col gap-2 break-words ${className}`}>
      {parseDualToneMessage(source).map((segment, index) => {
        // Segments are re-derived from text on every render; position is the stable identity.
        const key = `${index}-${segment.kind}`
        if (segment.kind === 'scene_header') {
          return (
            <p
              key={key}
              className={`rounded-md border-2 px-2.5 py-1 font-display text-micro font-extrabold tracking-wide ${tone.header}`}
            >
              {segment.text}
            </p>
          )
        }
        if (segment.kind === 'narration') {
          return (
            <p key={key} className={`text-small italic ${tone.narration}`}>
              {segment.text}
            </p>
          )
        }
        return (
          <blockquote
            key={key}
            className={`flex flex-col gap-1 border-l-3 border-marquee pl-3 font-medium ${tone.dialogue}`}
          >
            {segment.speaker && (
              <span className="w-fit rounded-pill bg-marquee px-2 py-0.5 font-display text-micro font-extrabold text-ink">
                {segment.speaker}
              </span>
            )}
            <span>{segment.text}</span>
          </blockquote>
        )
      })}
    </div>
  )
}
