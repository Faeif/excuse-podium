import { EMAIL_CODE_LENGTH, EMAIL_CODE_WAIT_SECONDS } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { Button } from '../../ui/Button.tsx'
import type { LoginCopy } from './AccountForm.tsx'

type CodeCopy = LoginCopy['code']
export type Trouble = keyof CodeCopy['failed']
type Answer = { error: { code?: string; status?: number } | null }

const TROUBLES: Record<string, Trouble> = {
  INVALID_OTP: 'wrong',
  OTP_EXPIRED: 'expired',
  TOO_MANY_ATTEMPTS: 'expired',
  EMAIL_JUST_SENT: 'wait',
  PASSWORD_PERSONAL: 'personal',
  PASSWORD_COMPROMISED: 'leaked',
  PASSWORD_TOO_SHORT: 'short',
}
const troubleOf = ({ code, status }: { code?: string; status?: number }): Trouble =>
  TROUBLES[code ?? ''] ?? (status === 429 ? 'wait' : 'network')

/** Sends something about a mailed number, and remembers what went wrong with it. */
export function useAsking() {
  const [trouble, setTrouble] = useState<Trouble>()
  const [isBusy, setBusy] = useState(false)
  async function ask(request: Promise<Answer>): Promise<boolean> {
    setBusy(true)
    setTrouble(undefined)
    const error = await request.then(
      (answer) => answer.error,
      () => ({}),
    )
    setBusy(false)
    if (error) setTrouble(troubleOf(error))
    return error === null
  }
  return { ask, trouble, isBusy }
}

export function TroubleNote({ copy, trouble }: { copy: CodeCopy; trouble: Trouble | undefined }) {
  if (!trouble) return null
  return (
    <p role="alert" className="rounded-md bg-ink px-3 py-2 text-label text-cream">
      {copy.failed[trouble]}
    </p>
  )
}

const PLACES = Array.from({ length: EMAIL_CODE_LENGTH }, (_, place) => place)

/**
 * Six boxes to look at and one field to type in, so that pasting, deleting, filling in from a
 * message and reading aloud all work the way they do everywhere else.
 */
export function CodeField({
  label,
  code,
  disabled,
  onChange,
}: {
  label: string
  code: string
  disabled: boolean
  onChange: (digits: string) => void
}) {
  return (
    <label className="flex flex-col gap-1 font-display text-label font-bold">
      {label}
      <span className="group relative grid grid-cols-6 gap-2">
        {PLACES.map((place) => (
          <span
            key={place}
            aria-hidden="true"
            data-next={place === Math.min(code.length, EMAIL_CODE_LENGTH - 1) || undefined}
            className={`flex h-16 items-center justify-center rounded-md border-3 border-ink bg-paper text-display font-black tabular-nums transition-transform group-focus-within:data-next:-translate-y-1 group-focus-within:data-next:bg-marquee motion-reduce:transition-none ${disabled ? 'opacity-50' : ''}`}
          >
            {code[place]}
          </span>
        ))}
        <input
          // biome-ignore lint/a11y/noAutofocus: the number is what this page waits for
          autoFocus
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern={`\\d{${EMAIL_CODE_LENGTH}}`}
          value={code}
          disabled={disabled}
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH))
          }
          className="absolute inset-0 h-full w-full cursor-pointer rounded-md bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
        />
      </span>
    </label>
  )
}

/** Asks for another number, once enough time has passed for the first to arrive. */
export function ResendButton({
  copy,
  isBusy,
  onResend,
}: {
  copy: CodeCopy
  isBusy: boolean
  onResend: () => Promise<boolean>
}) {
  const [wait, setWait] = useState(EMAIL_CODE_WAIT_SECONDS)
  useEffect(() => {
    if (wait === 0) return
    const tick = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(tick)
  }, [wait])
  return (
    <Button
      variant="secondary"
      disabled={isBusy || wait > 0}
      onClick={() => void onResend().then((sent) => sent && setWait(EMAIL_CODE_WAIT_SECONDS))}
    >
      {wait > 0 ? copy.wait.replace('{{seconds}}', String(wait)) : copy.resend}
    </Button>
  )
}
