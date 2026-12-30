import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import { useSession } from '../../lib/auth-client.ts'
import { loginPath } from '../entry/returnPath.ts'
import { setFollowing } from './creatorsApi.ts'

const PILL =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-pill border-2 px-4 font-display text-label font-bold transition-[background-color,border-color,scale] active:scale-95 focus-visible:outline-3 focus-visible:outline-cream motion-reduce:transition-none'

/** Shows the new state at once and goes back when the server did not take it. */
function useToggle(isOn: boolean, save: (isOn: boolean) => Promise<unknown>, here: string) {
  const [now, setNow] = useState(isOn)
  const [isSaving, setIsSaving] = useState(false)
  const { data: session } = useSession()
  const [, navigate] = useLocation()
  const press = async () => {
    if (!session?.user) return navigate(loginPath(here))
    if (isSaving) return
    setNow(!now)
    setIsSaving(true)
    await save(!now).catch(() => setNow(now))
    setIsSaving(false)
  }
  return { now, press: () => void press() }
}

export function HeartButton({
  hearts,
  isHearted,
  here,
  onSave,
}: {
  hearts: number
  isHearted: boolean
  here: string
  onSave: (isOn: boolean) => Promise<unknown>
}) {
  const { t } = useTranslation('create')
  const { now, press } = useToggle(isHearted, onSave, here)
  const count = hearts + Number(now) - Number(isHearted)
  return (
    <button
      type="button"
      aria-pressed={now}
      aria-label={t('creator.heart', { count })}
      onClick={press}
      className={`${PILL} ${now ? 'border-onair bg-onair text-cream' : 'border-cream/30 text-cream hover:border-onair'}`}
    >
      <span aria-hidden="true">{now ? '♥' : '♡'}</span>
      <span className="tabular-nums">{count || t('creator.heartFirst')}</span>
    </button>
  )
}

export function FollowButton({
  creator,
  isFollowing,
  here,
  onChange,
}: {
  creator: string
  isFollowing: boolean
  /** Where to come back to after signing in. */
  here: string
  onChange?: (isOn: boolean) => void
}) {
  const { t } = useTranslation('create')
  const { now, press } = useToggle(
    isFollowing,
    (isOn) => setFollowing(creator, isOn).then(() => onChange?.(isOn)),
    here,
  )
  return (
    <button
      type="button"
      aria-pressed={now}
      onClick={press}
      className={`${PILL} ${now ? 'border-cream/30 bg-ink-soft text-cream-dim hover:border-cream hover:text-cream' : 'border-marquee bg-marquee font-black text-ink hover:border-cream hover:bg-cream'}`}
    >
      {t(now ? 'creator.following' : 'creator.follow')}
    </button>
  )
}
