import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'

type Leaving = 'no' | 'asked' | 'removing' | 'failed' | { usedIn: string[] }

interface RemoveOwnProps {
  name: string
  /** The stories that use it, when it has to be asked again. */
  remove: (isSure: boolean) => Promise<string[] | null>
  onRemoved: () => void
  /** What else can be done with it, until somebody asks to delete it. */
  children?: ReactNode
}

/** Deletes something from the library, after asking, and once more when a story uses it. */
export function RemoveOwn({ name, remove, onRemoved, children }: RemoveOwnProps) {
  const { t } = useTranslation('studio')
  const [leaving, setLeaving] = useState<Leaving>('no')
  const leave = async () => {
    const isSure = typeof leaving === 'object'
    setLeaving('removing')
    try {
      const usedIn = await remove(isSure)
      if (usedIn) return setLeaving({ usedIn })
      onRemoved()
    } catch {
      setLeaving('failed')
    }
  }
  if (leaving === 'no')
    return (
      <div className="flex flex-wrap">
        {children}
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('own.removeNamed', { name })}
          onClick={() => setLeaving('asked')}
        >
          {t('own.remove')}
        </Button>
      </div>
    )
  return (
    <div role="alert" className="flex flex-col gap-1 rounded-md bg-ink p-2 text-caption">
      <p>
        {typeof leaving === 'object'
          ? t('own.usedIn', { titles: leaving.usedIn.join(', ') })
          : t(leaving === 'failed' ? 'own.removeFailed' : 'own.sure')}
      </p>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="danger"
          disabled={leaving === 'removing'}
          onClick={() => void leave()}
        >
          {t('own.remove')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setLeaving('no')}>
          {t('own.keep')}
        </Button>
      </div>
    </div>
  )
}
