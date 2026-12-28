import { isPersonal, MIN_PASSWORD_LENGTH, type NewAccount } from '@ep/contracts'
import { type ComponentProps, type ReactNode, type Ref, useId, useState } from 'react'
import type { LoginCopy } from './AccountForm.tsx'

/** Says what is still missing while it can be put right, not after sending. */
function passwordHint(copy: LoginCopy, account: NewAccount): string {
  if (account.password === '') return copy.passwordHint
  const missing = MIN_PASSWORD_LENGTH - account.password.length
  if (missing > 0) return copy.passwordMissing.replace('{{count}}', String(missing))
  return isPersonal(account) ? copy.failed.personal : copy.passwordFine
}

type PasswordProps = { copy: LoginCopy; onChange: (password: string) => void }

/** A password that is being chosen, with what it still needs. */
export function NewPasswordField({
  copy,
  account,
  onChange,
  ref,
}: PasswordProps & { account: NewAccount; ref?: Ref<HTMLInputElement> }) {
  return (
    <SecretField
      ref={ref}
      copy={copy}
      label={copy.newPassword}
      autoComplete="new-password"
      minLength={MIN_PASSWORD_LENGTH}
      value={account.password}
      hint={passwordHint(copy, account)}
      onChange={onChange}
    />
  )
}

export function PasswordField({
  copy,
  value,
  ...rest
}: PasswordProps & { value: string; label?: string }) {
  return (
    <SecretField
      label={copy.password}
      copy={copy}
      autoComplete="current-password"
      value={value}
      {...rest}
    />
  )
}

function SecretField({
  copy,
  onChange,
  ...field
}: PasswordProps & Omit<PaperFieldProps, 'onChange' | 'children'>) {
  const [isShown, setShown] = useState(false)
  return (
    <PaperField
      {...field}
      name="password"
      type={isShown ? 'text' : 'password'}
      onChange={(event) => onChange(event.target.value)}
    >
      <button
        type="button"
        aria-pressed={isShown}
        onClick={() => setShown(!isShown)}
        className="absolute inset-y-0 right-0 min-w-14 cursor-pointer rounded-md px-3 font-display text-label font-bold text-ink focus-visible:outline-3 focus-visible:outline-ink"
      >
        {isShown ? copy.hide : copy.show}
      </button>
    </PaperField>
  )
}

type PaperFieldProps = {
  label: string
  hint?: string | undefined
  children?: ReactNode
} & ComponentProps<'input'>

export function PaperField({ label, hint, children, ...input }: PaperFieldProps) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-display text-label font-bold">
        {label}
      </label>
      <div className="relative">
        <input
          required
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`min-h-12 w-full rounded-md border-2 border-ink bg-paper px-3 text-body text-ink focus-visible:outline-3 focus-visible:outline-marquee ${children ? 'pr-16' : ''}`}
          {...input}
        />
        {children}
      </div>
      {hint && (
        <p id={`${id}-hint`} aria-live="polite" className="text-caption text-muted-on-cream">
          {hint}
        </p>
      )}
    </div>
  )
}
