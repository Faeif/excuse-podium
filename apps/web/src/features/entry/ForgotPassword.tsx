import { EMAIL_CODE_LENGTH } from '@ep/contracts'
import { type FormEvent, useRef, useState } from 'react'
import { authClient } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import type { LoginCopy } from './AccountForm.tsx'
import { CodeField, ResendButton, TroubleNote, useAsking } from './MailedCode.tsx'
import { NewPasswordField, PaperField } from './NewPasswordField.tsx'
import type { Account } from './useSignIn.ts'

/** A new password for somebody who can open the mail of the account. */
export function ForgotPassword({
  copy,
  startWith,
  onDone,
  onBack,
}: {
  copy: LoginCopy
  startWith: string
  onDone: (account: Account) => void
  onBack: () => void
}) {
  const [email, setEmail] = useState(startWith)
  const [isSent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const { ask, trouble, isBusy } = useAsking()
  const passwordField = useRef<HTMLInputElement>(null)
  const address = email.trim()
  function typeCode(digits: string) {
    setCode(digits)
    if (digits.length === EMAIL_CODE_LENGTH) passwordField.current?.focus()
  }

  const send = () => ask(authClient.emailOtp.requestPasswordReset({ email: address }))
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!isSent) return setSent(await send())
    if (await ask(authClient.emailOtp.resetPassword({ email: address, otp: code, password })))
      onDone({ email: address, password })
  }

  return (
    <form className="my-4 flex flex-col gap-3" aria-busy={isBusy} onSubmit={(e) => void submit(e)}>
      <p role="status" className="text-body">
        {isSent ? copy.forgot.sent.replace('{{email}}', address) : copy.forgot.explain}
      </p>
      <TroubleNote copy={copy.code} trouble={trouble} />
      {isSent ? (
        <>
          <CodeField label={copy.code.label} code={code} disabled={isBusy} onChange={typeCode} />
          <NewPasswordField
            ref={passwordField}
            copy={copy}
            account={{ name: '', email: address, password }}
            onChange={setPassword}
          />
        </>
      ) : (
        <PaperField
          label={copy.email}
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      )}
      <Button type="submit" size="lg" disabled={isBusy}>
        {isSent ? copy.forgot.save : copy.forgot.send}
      </Button>
      {isSent && <ResendButton copy={copy.code} isBusy={isBusy} onResend={send} />}
      <Button variant="ghost" className="text-ink!" onClick={onBack}>
        {copy.forgot.back}
      </Button>
    </form>
  )
}
