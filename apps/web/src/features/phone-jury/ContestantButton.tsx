import type { Player } from '@ep/contracts'
import { Sticker } from '../../ui/Sticker.tsx'
import { DefendantAvatar } from '../showtime/BroadcastChrome.tsx'

export function ContestantButton({
  player,
  detail,
  label,
  picked,
  disabled,
  onPick,
}: {
  player: Player
  detail: string
  label?: string
  picked: boolean
  disabled: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={picked}
      disabled={disabled}
      onClick={onPick}
      className={`flex w-full cursor-pointer items-center gap-4 rounded-card border-3 p-4 text-left focus-visible:outline-3 focus-visible:outline-cream disabled:cursor-default ${picked ? 'border-ink bg-cream text-ink shadow-offset-marquee' : 'border-cream/20 bg-ink-soft text-cream disabled:opacity-60'}`}
    >
      <DefendantAvatar
        seat={player.seat}
        name={player.displayName}
        avatarId={player.avatarId}
        size="lg"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-title font-black">
          {player.displayName}
        </span>
        <span className={`block text-label ${picked ? 'text-muted-on-cream' : 'text-cream-dim'}`}>
          {detail}
        </span>
      </span>
      {picked && <Sticker id="sticker.check" size="md" />}
    </button>
  )
}
