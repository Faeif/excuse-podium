import { meantEmail } from '@ep/contracts'
import type { resources } from '@ep/i18n'
import { type FormEvent, useState } from 'react'
import { Button } from '../../ui/Button.tsx'
import { NewPasswordField, PaperField, PasswordField } from './NewPasswordField.tsx'
import type { SignInRequest, SignInState } from './useSignIn.ts'

export type LoginCopy = typeof resources.th.entry.login
export type AccountMode = 'email' | 'register'

const NOTHING = { name: '', email: '', password: '' }

export function AccountForm({
  copy,
  mode,
  state,
  onSubmit,
  onSwitch,
  onForgot,
}: {
  copy: LoginCopy
  mode: AccountMode
  state: SignInState
  onSubmit: (request: SignInRequest) => void
  onSwitch: () => void
  /** Missing while no mail can be sent. */
  onForgot?: ((email: string) => void) | undefined
}) {
  const [account, setAccount] = useState(NOTHING)
  const registering = mode === 'register'
  const pending = state.status === 'submitting'
  const meant = registering ? meantEmail(account.email) : undefined
  const set = (change: Partial<typeof NOTHING>) => setAccount({ ...account, ...change })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { password } = account
    const email = account.email.trim()
    onSubmit(
      registering
        ? { method: 'register', name: account.name.trim(), email, password }
        : { method: 'email', email, password },
    )
  }

  return (
    <form className="flex flex-col gap-3" aria-busy={pending} onSubmit={submit}>
      {state.status === 'failed' && (
        <p role="alert" className="rounded-md bg-ink px-3 py-2 text-label text-cream">
          {copy.failed[state.reason]}
        </p>
      )}
      {registering && (
        <PaperField
          label={copy.name}
          name="name"
          autoComplete="nickname"
          maxLength={40}
          pattern=".*\S.*"
          value={account.name}
          onChange={(event) => set({ name: event.target.value })}
        />
      )}
      <PaperField
        label={copy.email}
        name="email"
        type="email"
        autoComplete="email"
        value={account.email}
        onChange={(event) => set({ email: event.target.value })}
      />
      {meant && (
        <button
          type="button"
          onClick={() => set({ email: meant })}
          className="-mt-2 min-h-11 cursor-pointer self-start text-left text-label underline focus-visible:outline-3 focus-visible:outline-ink"
        >
          {copy.meant} <strong>{meant}</strong>
        </button>
      )}
      {registering ? (
        <NewPasswordField
          copy={copy}
          account={account}
          onChange={(password) => set({ password })}
        />
      ) : (
        <PasswordField
          copy={copy}
          value={account.password}
          onChange={(password) => set({ password })}
        />
      )}
      {!registering && onForgot && (
        <button
          type="button"
          onClick={() => onForgot(account.email.trim())}
          className="-my-1 min-h-11 cursor-pointer self-end text-label underline focus-visible:outline-3 focus-visible:outline-ink"
        >
          {copy.forgot.link}
        </button>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? copy.pending : registering ? copy.registerCta : copy.signInCta}
      </Button>
      <button
        type="button"
        disabled={pending}
        onClick={onSwitch}
        className="min-h-11 cursor-pointer font-display text-label font-bold underline focus-visible:outline-3 focus-visible:outline-ink"
      >
        {registering ? copy.haveAccount : copy.needAccount}
      </button>
    </form>
  )
}
