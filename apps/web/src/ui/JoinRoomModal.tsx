import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { resolveJoinRoomPath } from '../features/entry/joinRoom.ts'
import { Button, buttonClass } from './Button.tsx'
import { Modal } from './Modal.tsx'

export function JoinRoomModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation(['common', 'entry', 'lobby'])
  const [, navigate] = useLocation()
  const [code, setCode] = useState('')
  const [invalid, setInvalid] = useState(false)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const path = resolveJoinRoomPath(code)
    if (!path) {
      setInvalid(true)
      return
    }
    setCode('')
    setInvalid(false)
    onClose()
    navigate(path)
  }

  return (
    <Modal open={open} onClose={onClose} title={t('joinModal.title')}>
      <div className="flex flex-col gap-4">
        <p className="text-body text-cream-dim">{t('joinModal.hint')}</p>
        <form onSubmit={submit} className="flex flex-col gap-2.5">
          <div className="flex gap-2">
            <input
              name="roomCode"
              value={code}
              onChange={(event) => {
                setCode(event.target.value)
                setInvalid(false)
              }}
              aria-label={t('home.code', { ns: 'entry' })}
              placeholder={t('joinModal.placeholder')}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={invalid}
              className="min-h-12 w-full min-w-0 rounded-md border-3 border-ink bg-cream px-3 font-display text-lead font-black tracking-wider text-ink placeholder:font-normal placeholder:tracking-normal placeholder:text-ink/35 focus-visible:outline-3 focus-visible:outline-marquee"
            />
            <Button type="submit" size="md" variant="primary" className="shrink-0">
              {t('home.join', { ns: 'entry' })}
            </Button>
          </div>
          {invalid && (
            <p role="alert" className="rounded-md bg-onair/20 px-3 py-2 text-small text-cream">
              {t('joinModal.invalid')}
            </p>
          )}
        </form>
        <hr className="border-t-2 border-cream/15" />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Link
            href="/rooms"
            onClick={onClose}
            className={`${buttonClass('secondary', 'md')} w-full`}
          >
            {t('open.title', { ns: 'lobby' })}
          </Link>
          <Link
            href="/room/new/setup?preset=duo"
            onClick={onClose}
            className={`${buttonClass('secondary', 'md')} w-full`}
          >
            {t('joinModal.createDuo')}
          </Link>
        </div>
      </div>
    </Modal>
  )
}
