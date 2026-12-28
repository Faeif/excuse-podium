import { type FormEvent, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { useAge } from './useAge.ts'

interface AgeGateProps {
  /** Where signing in leads back to. */
  here: string
  children?: ReactNode
}

/** Shows what is inside only to somebody who said they are 18 or older, and asks who did not yet. */
export function AgeGate({ here, children }: AgeGateProps) {
  const { t } = useTranslation('create')
  const { age, ask } = useAge()
  if (age === 'adult') return children
  return (
    <section
      aria-label={t('age.label')}
      className="flex w-full max-w-xl flex-col items-start gap-3 rounded-lg border-3 border-onair bg-ink-soft p-4"
    >
      <p role="status" className="text-body">
        {t(`age.${age}`)}
      </p>
      {age === 'signed-out' && (
        <Link href={loginPath(here)} className={buttonClass('primary')}>
          {t('age.signIn')}
        </Link>
      )}
      {age === 'failed' && <Button onClick={() => void ask()}>{t('shared.retry')}</Button>}
      {age === 'unknown' && <BirthdayForm onGiven={(born) => void ask({ born })} />}
      {age === 'minor' && (
        <Link href="/episodes" className={buttonClass('primary')}>
          {t('age.others')}
        </Link>
      )}
    </section>
  )
}

function BirthdayForm({ onGiven }: { onGiven: (born: string) => void }) {
  const { t } = useTranslation('create')
  const [born, setBorn] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onGiven(born)
  }
  return (
    <form onSubmit={submit} className="flex w-full flex-wrap items-end gap-3">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the control is inside */}
      <label className="flex min-w-48 flex-1 flex-col gap-1">
        <span className="font-display text-caption font-bold text-cream-dim">{t('age.born')}</span>
        <Input
          type="date"
          required
          min="1900-01-01"
          max={new Date().toISOString().slice(0, 10)}
          autoComplete="bday"
          value={born}
          onChange={(event) => setBorn(event.target.value)}
        />
      </label>
      <Button type="submit" disabled={!born}>
        {t('age.confirm')}
      </Button>
      <p className="basis-full text-caption text-cream-dim">{t('age.once')}</p>
    </form>
  )
}
