import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import {
  DISPLAY_NAME_MAX_CHARS,
  DISPLAY_NAME_MIN_CHARS,
  JoinRoomResponse,
  type Player,
  type RoomSnapshot,
} from '@ep/contracts'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { BrandLogo } from '../../ui/BrandLogo.tsx'
import { Input } from '../../ui/Field.tsx'
import { Button, buttonClass, Card, Sticker } from '../../ui/index.ts'
import { deviceId } from '../apart/deviceId.ts'
import { PhoneWaitingView } from './PhoneWaitingView.tsx'

export interface PhoneJoinViewProps {
  roomCode: string
  stageTitle: string
  snapshot: RoomSnapshot | null
  fakeMode: boolean
  apiBaseUrl?: string
  externalManagedReconnect?: boolean
  externalPlayer?: Player | null
  externalReconnecting?: boolean
  externalErrorCode?: string | null
  onJoined: (result: { player: Player; playerToken: string; snapshot: RoomSnapshot }) => void
  onLeave?: () => void
}

const AVATAR_POOL: readonly AssetId[] = [
  'avatar.f1-creator',
  'avatar.m1-eng',
  'avatar.f2-cafe',
  'avatar.m2-street',
  'avatar.f3-scholar',
  'avatar.m3-sporty',
  'avatar.f4-chaotic',
  'avatar.m4-biz',
  'avatar.u1-highschool',
  'avatar.u2-sleepy',
  'avatar.x1-cat',
  'avatar.x2-bot',
]

const ROOM_CHECK_TIMEOUT_MS = 5000

const KNOWN_ERROR_CODES = new Set([
  'ROOM_FULL',
  'ROOM_LOCKED',
  'ROOM_KICKED',
  'ROOM_NOT_FOUND',
  'RATE_LIMITED',
  'BAD_REQUEST',
  'INVALID_PHASE',
  'INVALID_ROOM_TOKEN',
])

/** Unified sessionStorage key shared with PhoneJoinPage, StageFrame, and VoiceCloneStudio. */
export function getRoomTokenStorageKey(roomCode: string): string {
  return `ep:roomToken:${roomCode.toUpperCase()}`
}

function readStoredToken(roomCode: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage.getItem(getRoomTokenStorageKey(roomCode))
  } catch {
    return null
  }
}

function writeStoredToken(roomCode: string, token: string | null): void {
  if (typeof window === 'undefined') return
  try {
    const key = getRoomTokenStorageKey(roomCode)
    if (token) window.sessionStorage.setItem(key, token)
    else window.sessionStorage.removeItem(key)
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function PhoneJoinView({
  roomCode,
  stageTitle,
  snapshot,
  fakeMode,
  apiBaseUrl = '',
  externalManagedReconnect = false,
  externalPlayer = null,
  externalReconnecting = false,
  externalErrorCode = null,
  onJoined,
  onLeave,
}: PhoneJoinViewProps) {
  const { t } = useTranslation('lobby')
  const [nickname, setNickname] = useState('')
  const [preferredRole, setPreferredRole] = useState<'defendant' | 'jury'>('defendant')
  const [consentChecked, setConsentChecked] = useState(true)
  const [avatarIdx, setAvatarIdx] = useState(() => Math.floor(Math.random() * AVATAR_POOL.length))
  const [joinedPlayer, setJoinedPlayer] = useState<Player | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [closedDoor, setClosedDoor] = useState<string | null>(null)

  const activePlayer = externalManagedReconnect ? (externalPlayer ?? joinedPlayer) : joinedPlayer
  const isReconnecting = externalManagedReconnect ? externalReconnecting : reconnecting
  const activeErrorCode = errorCode ?? externalErrorCode

  const base = apiBaseUrl.replace(/\/$/, '')
  const selectedAvatarId = AVATAR_POOL[avatarIdx % AVATAR_POOL.length] ?? 'avatar.f1-creator'
  const selectedAvatarUrl = hasAsset(selectedAvatarId) ? assetUrl(selectedAvatarId, 256) : null
  const codeTiles = [
    { pos: 'c1', ch: roomCode[0] ?? '' },
    { pos: 'c2', ch: roomCode[1] ?? '' },
    { pos: 'c3', ch: roomCode[2] ?? '' },
    { pos: 'c4', ch: roomCode[3] ?? '' },
  ]

  useEffect(() => {
    if (fakeMode || externalManagedReconnect) return
    const savedToken = readStoredToken(roomCode)
    if (!savedToken) return

    let cancelled = false
    setReconnecting(true)
    void fetch(`${base}/api/rooms/${encodeURIComponent(roomCode)}/join`, {
      method: 'POST',
      headers: { authorization: `Bearer ${savedToken}` },
    })
      .then(async (res) => {
        if (cancelled) return
        if (!res.ok) {
          writeStoredToken(roomCode, null)
          const body = (await res.json().catch(() => ({}))) as { error?: string }
          setErrorCode(body.error ?? 'INVALID_ROOM_TOKEN')
          return
        }
        const parsed = JoinRoomResponse.safeParse(await res.json())
        if (!parsed.success) return
        writeStoredToken(roomCode, parsed.data.playerToken)
        setJoinedPlayer(parsed.data.player)
        onJoined(parsed.data)
      })
      .catch(() => {
        if (!cancelled) setErrorCode('UNKNOWN')
      })
      .finally(() => {
        if (!cancelled) setReconnecting(false)
      })

    return () => {
      cancelled = true
    }
  }, [roomCode, fakeMode, externalManagedReconnect, base, onJoined])

  useEffect(() => {
    if (fakeMode || readStoredToken(roomCode)) return
    const controller = new AbortController()
    const giveUp = setTimeout(() => controller.abort(), ROOM_CHECK_TIMEOUT_MS)
    setClosedDoor(null)
    fetch(`${base}/api/rooms/${encodeURIComponent(roomCode)}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return
        if (res.status === 404) setClosedDoor('ROOM_NOT_FOUND')
        if (res.status === 409) setClosedDoor('INVALID_PHASE')
      })
      .catch(() => {
        // The join request itself reports a connection problem.
      })
    return () => {
      clearTimeout(giveUp)
      controller.abort()
    }
  }, [roomCode, fakeMode, base])

  const resolveErrorText = (code: string): string => {
    const safeCode = KNOWN_ERROR_CODES.has(code) ? code : 'UNKNOWN'
    return t(`phone.errors.${safeCode}` as 'phone.errors.UNKNOWN')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || !consentChecked) return

    if (fakeMode) {
      const mockPlayer: Player = {
        id: 'fake-phone-player',
        seat: preferredRole === 'defendant' ? 2 : 4,
        role: preferredRole,
        displayName: nickname.trim() || 'Player',
        connected: true,
        avatarId: selectedAvatarId,
      }
      setJoinedPlayer(mockPlayer)
      if (snapshot) onJoined({ player: mockPlayer, playerToken: 'fake-room-token', snapshot })
      return
    }

    setSubmitting(true)
    setErrorCode(null)
    try {
      const res = await fetch(`${base}/api/rooms/${encodeURIComponent(roomCode)}/join`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          displayName: nickname.trim(),
          preferredRole,
          avatarId: selectedAvatarId,
          deviceId: deviceId(),
        }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        setErrorCode(body.error ?? 'UNKNOWN')
        return
      }
      const parsed = JoinRoomResponse.safeParse(await res.json())
      if (!parsed.success) {
        setErrorCode('UNKNOWN')
        return
      }
      writeStoredToken(roomCode, parsed.data.playerToken)
      setJoinedPlayer(parsed.data.player)
      onJoined(parsed.data)
    } catch {
      setErrorCode('UNKNOWN')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLeave = () => {
    writeStoredToken(roomCode, null)
    setJoinedPlayer(null)
    onLeave?.()
  }

  if (isReconnecting) {
    return (
      <Card variant="stage" className="flex flex-col items-center gap-3 p-6 text-center">
        <Sticker id="sticker.hourglass" size="md" />
        <p className="font-display text-lead font-bold text-marquee">{t('phone.reconnecting')}</p>
      </Card>
    )
  }

  if (activePlayer) {
    return (
      <PhoneWaitingView
        roomCode={roomCode}
        stageTitle={stageTitle}
        snapshot={snapshot}
        player={activePlayer}
        fallbackAvatarId={selectedAvatarId}
        onLeave={handleLeave}
      />
    )
  }

  const shut = closedDoor ?? (activeErrorCode === 'ROOM_KICKED' ? activeErrorCode : null)
  if (shut) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <Sticker id="sticker.search" size="lg" />
        <p className="font-display text-hero font-black tracking-widest text-marquee">{roomCode}</p>
        <h1 role="alert" className="font-display text-title font-bold text-balance text-cream">
          {resolveErrorText(shut)}
        </h1>
        {shut === 'ROOM_KICKED' && (
          <Link href="/rooms" className={buttonClass('primary', 'lg')}>
            {t('open.home')}
          </Link>
        )}
        <Link
          href="/"
          className={buttonClass(shut === 'ROOM_KICKED' ? 'secondary' : 'primary', 'lg')}
        >
          {t('phone.changeCode')}
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col justify-between gap-6 py-3">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <BrandLogo size="sm" />
          <h1 className="font-display text-display leading-none font-black italic text-cream">
            {t('phone.joinTitle')}
          </h1>
          <p className="text-small text-cream-dim">{t('phone.joinSubtitle')}</p>
        </div>

        <div className="grid grid-cols-4 gap-3">
          {codeTiles.map(({ pos, ch }) => (
            <div
              key={pos}
              className="flex aspect-square items-center justify-center rounded-card border-3 border-ink bg-cream font-display text-display font-black tabular-nums text-ink shadow-stage"
            >
              {ch}
            </div>
          ))}
        </div>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center self-start text-label font-bold text-cream-dim underline"
        >
          {t('phone.changeCode')}
        </Link>

        <form
          id="phone-join-form"
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-4"
        >
          <label htmlFor="join-name" className="flex flex-col gap-2">
            <span className="font-display text-label font-bold text-cream-dim">
              {t('phone.nicknameLabel')}
            </span>
            <Input
              id="join-name"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={t('phone.nicknamePlaceholder')}
              minLength={DISPLAY_NAME_MIN_CHARS}
              maxLength={DISPLAY_NAME_MAX_CHARS}
              required
              autoComplete="nickname"
              data-testid="phone-nickname-input"
            />
          </label>

          <label htmlFor="join-consent" className="flex min-h-11 cursor-pointer items-start gap-3">
            <Input
              id="join-consent"
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
            />
            <span className="text-caption leading-relaxed text-cream-dim">
              {t('phone.consentText')}
            </span>
          </label>

          <div className="flex items-center justify-between gap-3 rounded-card border-2 border-cream/15 bg-ink-soft p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-pill border-3 border-marquee bg-cream">
                {selectedAvatarUrl ? (
                  <img
                    src={selectedAvatarUrl}
                    alt={t('phone.avatarTitle')}
                    loading="eager"
                    decoding="sync"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Sticker id="sticker.mic" size="sm" />
                )}
              </div>
              <div>
                <p className="font-display text-body font-bold text-cream">
                  {t('phone.avatarTitle')}
                </p>
                <p className="text-caption text-cream-dim">{t('phone.avatarSub')}</p>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => setAvatarIdx((i) => (i + 1) % AVATAR_POOL.length)}
              data-testid="phone-avatar-random"
              variant="secondary"
              size="sm"
            >
              <Sticker id="sticker.dice" size="sm" />
              <span>{t('phone.avatarRandom')}</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              size="sm"
              variant={preferredRole === 'defendant' ? 'primary' : 'secondary'}
              className="w-full"
              onClick={() => setPreferredRole('defendant')}
              data-testid="phone-role-defendant"
            >
              {t('phone.roleDefendant')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={preferredRole === 'jury' ? 'saved' : 'secondary'}
              className="w-full"
              onClick={() => setPreferredRole('jury')}
              data-testid="phone-role-jury"
            >
              {t('phone.roleJury')}
            </Button>
          </div>
          <p className="-mt-1 text-center text-small text-cream-dim">
            {t(`phone.roleHint.${preferredRole}`)}
          </p>

          {activeErrorCode && (
            <p
              role="alert"
              className="rounded-card border-2 border-onair bg-onair/15 px-4 py-3 text-center font-display text-label font-bold text-cream"
            >
              {resolveErrorText(activeErrorCode)}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="mt-2 w-full"
            disabled={
              submitting || !consentChecked || nickname.trim().length < DISPLAY_NAME_MIN_CHARS
            }
            data-testid="phone-join-submit"
          >
            {submitting ? t('phone.joining') : t('phone.joinCta')}
          </Button>
        </form>
      </div>
    </div>
  )
}
