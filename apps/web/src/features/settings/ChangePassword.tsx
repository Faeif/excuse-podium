import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { authClient, useSession } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import type { LoginCopy } from '../entry/AccountForm.tsx'
import { NewPasswordField, PasswordField } from '../entry/NewPasswordField.tsx'

type Trouble = 'wrongPassword' | 'tooMany' | 'network' | 'personal' | 'leaked' | 'short'
const TROUBLES: Record<string, Trouble> = {
  INVALID_PASSWORD: 'wrongPassword',
  PASSWORD_PERSONAL: 'personal',
  PASSWORD_COMPROMISED: 'leaked',
  PASSWORD_TOO_SHORT: 'short',
}
const troubleOf = ({ code, status }: { code?: string; status?: number }): Trouble =>
  TROUBLES[code ?? ''] ?? (status === 429 ? 'tooMany' : 'network')

/** Everybody else who is signed in has to use the new password. */
export function ChangePassword({
  onChanged,
  onCancel,
}: {
  onChanged: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('settings')
  const { t: tEntry } = useTranslation('entry')
  const login: LoginCopy = tEntry('login', { returnObjects: true })
  const { data: session } = useSession()
  const [old, setOld] = useState('')
  const [password, setPassword] = useState('')
  const [trouble, setTrouble] = useState<Trouble>()
  const [isBusy, setBusy] = useState(false)
  if (!session) return null

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setTrouble(undefined)
    const { error } = await authClient
      .changePassword({ currentPassword: old, newPassword: password, revokeOtherSessions: true })
      .catch(() => ({ error: {} }))
    setBusy(false)
    if (error) setTrouble(troubleOf(error))
    else onChanged()
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-md border-3 border-ink bg-cream p-4 text-ink"
      aria-busy={isBusy}
      onSubmit={(event) => void save(event)}
    >
      {trouble && (
        <p role="alert" className="rounded-md bg-ink px-3 py-2 text-label text-cream">
          {trouble === 'wrongPassword' ? t('security.wrongPassword') : login.failed[trouble]}
        </p>
      )}
      <PasswordField copy={login} label={t('security.oldPassword')} value={old} onChange={setOld} />
      <NewPasswordField
        copy={login}
        account={{ ...session.user, password }}
        onChange={setPassword}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={isBusy}>
          {t('security.save')}
        </Button>
        <Button variant="ghost" className="text-ink!" onClick={onCancel}>
          {t('security.cancel')}
        </Button>
      </div>
    </form>
  )
}
