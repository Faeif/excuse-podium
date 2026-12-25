import { assetUrl, hasAsset } from '@ep/assets'
import { type OpenRoom, OpenRooms } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { stageViewFor } from '../content.ts'
import { Button, buttonClass } from '../ui/Button.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { Sticker } from '../ui/Sticker.tsx'

const REFRESH_MS = 6_000
const TIMEOUT_MS = 5_000

async function fetchOpenRooms(): Promise<OpenRoom[]> {
  const response = await fetch('/api/open-rooms', { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`open rooms ${response.status}`)
  return OpenRooms.parse(await response.json()).rooms
}

/** The list as it is now, kept fresh only while somebody is looking at it. */
function useOpenRooms() {
  const [rooms, setRooms] = useState<OpenRoom[]>()
  const [hasFailed, setFailed] = useState(false)
  const refresh = useCallback(async () => {
    try {
      const latest = await fetchOpenRooms()
      setRooms(latest)
      setFailed(false)
      return latest
    } catch {
      setFailed(true)
      return null
    }
  }, [])
  useEffect(() => {
    void refresh()
    const timer = setInterval(() => {
      if (!document.hidden) void refresh()
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [refresh])
  return { rooms, hasFailed, refresh }
}

function RoomRow({ room }: { room: OpenRoom }) {
  const { t } = useTranslation('lobby')
  const stage = stageViewFor(room)
  const backdrop = stage?.spec.backdrop
  return (
    <li>
      <Link
        href={`/j/${room.code}`}
        className="flex items-stretch gap-4 overflow-hidden rounded-card border-2 border-cream/20 bg-ink-soft transition-transform hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-cream motion-reduce:transition-none"
      >
        {backdrop && hasAsset(backdrop) && (
          <img src={assetUrl(backdrop, 768)} alt="" className="w-32 shrink-0 object-cover" />
        )}
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 py-4 pr-4">
          <span className="truncate font-display text-lead font-extrabold">
            {stage?.text.title}
          </span>
          <span className={`text-label ${room.isPlaying ? 'text-cream-dim' : 'text-saved'}`}>
            {t(room.isPlaying ? 'open.playing' : 'open.waiting')}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end justify-center gap-1 pr-4">
          <span className="font-display text-lead font-black text-marquee tabular-nums">
            {t('open.people', { here: room.people, max: room.maxPeople })}
          </span>
          <span className="font-display text-label font-bold underline">{t('open.enter')}</span>
        </span>
      </Link>
    </li>
  )
}

function NoRooms() {
  const { t } = useTranslation('lobby')
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border-2 border-cream/20 bg-ink-soft px-6 py-10 text-center">
      <Sticker id="sticker.globe" size="lg" />
      <h2 className="font-display text-title font-extrabold text-balance">{t('open.none')}</h2>
      <p className="max-w-md text-body text-balance text-cream-dim">{t('open.noneHint')}</p>
      <Link href="/episodes" className={buttonClass('primary', 'lg')}>
        {t('open.make')}
      </Link>
    </div>
  )
}

export function OpenRoomsPage() {
  const { t } = useTranslation('lobby')
  const [, navigate] = useLocation()
  const { rooms, hasFailed, refresh } = useOpenRooms()
  const [isSearching, setSearching] = useState(false)

  async function playNow() {
    setSearching(true)
    // The list on screen may be seconds old, and the best room may just have filled up.
    const [best] = (await refresh()) ?? []
    if (best) navigate(`/j/${best.code}`)
    else setSearching(false)
  }

  return (
    <StageFrame>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 py-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-display font-black">{t('open.title')}</h1>
            <p className="text-lead text-cream-dim">{t('open.lead')}</p>
          </div>
          {rooms && rooms.length > 0 && (
            <Button size="lg" disabled={isSearching} onClick={() => void playNow()}>
              {t('open.play')}
            </Button>
          )}
        </div>
        {hasFailed && (
          <p role="status" className="text-label font-bold text-marquee">
            {t('open.failed')}
          </p>
        )}
        {!rooms && !hasFailed && (
          <div aria-busy="true" className="flex flex-col gap-3">
            <div className="h-24 animate-pulse rounded-card bg-ink-soft motion-reduce:animate-none" />
            <div className="h-24 animate-pulse rounded-card bg-ink-soft motion-reduce:animate-none" />
          </div>
        )}
        {rooms?.length === 0 && <NoRooms />}
        {rooms && rooms.length > 0 && (
          <ul className="flex flex-col gap-3">
            {rooms.map((room) => (
              <RoomRow key={room.code} room={room} />
            ))}
          </ul>
        )}
      </div>
    </StageFrame>
  )
}
