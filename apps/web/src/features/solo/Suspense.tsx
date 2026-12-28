import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const EVERY_MS = 1700

/** What goes on in the room while the listener makes up their mind. */
export function SuspenseLine({ name, others }: { name: string; others: readonly string[] }) {
  const { t } = useTranslation('solo')
  const [first] = useState(() => Math.floor(Math.random() * 100))
  const [passed, setPassed] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setPassed((now) => now + 1), EVERY_MS)
    return () => clearInterval(timer)
  }, [])
  const other = others[(first + passed) % Math.max(1, others.length)]
  const lines = [
    ...(t('waiting.alone', { name, returnObjects: true }) as string[]),
    ...(other ? (t('waiting.watched', { name, other, returnObjects: true }) as string[]) : []),
  ]
  return <span key={passed}>{lines[(first + passed) % lines.length]}</span>
}
