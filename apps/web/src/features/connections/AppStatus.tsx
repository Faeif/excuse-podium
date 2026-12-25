import type { ConnectedApp } from '@ep/contracts'
import { useTranslation } from 'react-i18next'

/** A green dot that breathes while an app is changing something. */
export function AppStatus({ app }: { app: ConnectedApp }) {
  const { t } = useTranslation('settings')
  const isAtWork = app.last?.isAtWork ?? false
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 font-display text-caption font-bold text-saved">
      <Dot isAtWork={isAtWork} />
      {t(isAtWork ? 'agents.atWork' : 'agents.connected')}
    </span>
  )
}

export function Dot({ isAtWork }: { isAtWork: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`size-2 shrink-0 rounded-pill bg-saved ${isAtWork ? 'motion-safe:animate-pulse' : ''}`}
    />
  )
}

const STEPS = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
  ['second', 1],
] as const

export function ago(at: string, language: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(at)) / 1000))
  const [unit, size] = STEPS.find(([, size]) => seconds >= size) ?? (['second', 1] as const)
  return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(
    -Math.floor(seconds / size),
    unit,
  )
}
