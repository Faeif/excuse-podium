import { EMAIL_CODE_LENGTH } from '@ep/contracts'
import { type FormEvent, useState } from 'react'
import { authClient } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import type { LoginCopy } from './AccountForm.tsx'
import { CodeField, ResendButton, TroubleNote, useAsking } from './MailedCode.tsx'

/** The account waits until the number from the mail has been typed in. */
export function CheckYourMail({
  copy: { code: copy },
  email,
  onConfirmed,
  onBack,
}: {
  copy: LoginCopy
  email: string
  onConfirmed: () => void
  onBack: () => void
}) {
  const [code, setCode] = useState('')
  const { ask, trouble, isBusy } = useAsking()

  async function confirm(otp: string) {
    if (await ask(authClient.emailOtp.verifyEmail({ email, otp }))) onConfirmed()
    else setCode('')
  }
  const resend = () =>
    ask(authClient.emailOtp.sendVerificationOtp({ email, type: 'email-verification' }))
  function type(digits: string) {
    setCode(digits)
    if (digits.length === EMAIL_CODE_LENGTH && !isBusy) void confirm(digits)
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    void confirm(code)
  }

  return (
    <form className="my-4 flex flex-col gap-3" aria-busy={isBusy} onSubmit={submit}>
      <p role="status" className="text-body">
        {copy.sent} <strong className="break-all">{email}</strong>
      </p>
      <TroubleNote copy={copy} trouble={trouble} />
      <CodeField label={copy.label} code={code} disabled={isBusy} onChange={type} />
      <p className="text-label text-muted-on-cream">{copy.hint}</p>
      <ResendButton copy={copy} isBusy={isBusy} onResend={resend} />
      <Button variant="ghost" className="text-ink!" onClick={onBack}>
        {copy.back}
      </Button>
    </form>
  )
}
