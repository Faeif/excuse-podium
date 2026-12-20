import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { JoinRoomResponse, type Player, type RoomSnapshot } from '@ep/contracts'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, Sticker, Toast } from '../../ui/index.ts'

export interface PhoneJoinViewProps {
  roomCode: string
  stageTitle: string
  snapshot: RoomSnapshot | null
  fakeMode: boolean
  apiBaseUrl?: string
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

const KNOWN_ERROR_CODES = new Set([
  'ROOM_FULL',
  'ROOM_NOT_FOUND',
  'RATE_LIMITED',
  'BAD_REQUEST',
  'INVALID_PHASE',
  'INVALID_ROOM_TOKEN',
])

export function getRoomTokenStorageKey(roomCode: string): string {
  return `ep:room:${roomCode.toUpperCase()}:token`
}

function readStoredToken(roomCode: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(getRoomTokenStorageKey(roomCode))
  } catch {
    return null
  }
}

function writeStoredToken(roomCode: string, token: string | null): void {
  if (typeof window === 'undefined') return
  try {
    const key = getRoomTokenStorageKey(roomCode)
    if (token) window.localStorage.setItem(key, token)
    else window.localStorage.removeItem(key)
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
  onJoined,
  onLeave,
}: PhoneJoinViewProps) {
  const { t } = useTranslation('lobby')
  const [nickname, setNickname] = useState('')
  const [preferredRole, setPreferredRole] = useState<'defendant' | 'jury'>('defendant')
  const [consentChecked, setConsentChecked] = useState(true)
  const [avatarIdx, setAvatarIdx] = useState(0)
  const [joinedPlayer, setJoinedPlayer] = useState<Player | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)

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
    if (fakeMode) return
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
  }, [roomCode, fakeMode, base, onJoined])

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

  if (reconnecting) {
    return (
      <Card variant="stage" className="flex flex-col items-center gap-3 p-6 text-center">
        <Sticker id="sticker.hourglass" size="md" />
        <p className="font-display text-lead font-bold text-marquee">{t('phone.reconnecting')}</p>
      </Card>
    )
  }

  // Waiting Screen matching Purist 7-11-waiting-player (Defendant) & 7-02-waiting (Jury)
  if (joinedPlayer) {
    const playerCount = snapshot?.players.filter((p) => p.role !== 'host').length ?? 1
    const recordSeconds = snapshot?.rules.seconds.record ?? 15
    const sabotageLimit = snapshot?.rules.limits.sabotagePerJuror ?? 2
    const isDefendant = joinedPlayer.role === 'defendant'

    return (
      <div
        className="flex flex-1 flex-col items-center justify-between gap-6 py-4 text-center"
        data-testid="phone-waiting-card"
      >
        <div className="flex w-full flex-col items-center gap-4">
          <p className="font-display text-small font-bold text-cream-dim">
            {isDefendant
              ? t('phone.topMetaStage', { code: roomCode, stage: stageTitle })
              : t('phone.topMetaCount', { code: roomCode, count: playerCount })}
          </p>

          <div className="flex flex-col items-center gap-1">
            <p className="font-display text-lead font-bold text-marquee">
              {isDefendant ? t('phone.defendantEyebrow') : t('phone.juryEyebrow')}
            </p>
            <h1 className="font-display text-hero leading-none font-black italic text-cream">
              {isDefendant
                ? t('phone.defendantHeading', { seat: joinedPlayer.seat })
                : t('phone.juryHeading')}
            </h1>
          </div>

          {isDefendant ? (
            <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-pill border-4 border-chaos bg-cream shadow-stage">
              {selectedAvatarUrl ? (
                <img
                  src={selectedAvatarUrl}
                  alt={joinedPlayer.displayName}
                  loading="eager"
                  decoding="sync"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Sticker id="sticker.mic" size="lg" />
              )}
            </div>
          ) : (
            <div className="py-2">
              <Sticker id="sticker.fire" size="lg" />
            </div>
          )}

          <p
            data-testid="phone-joined-name"
            className="font-display text-body font-bold text-saved"
          >
            {t('phone.yourName', { name: joinedPlayer.displayName })}
          </p>

          <div className="w-full rounded-card border border-cream/15 bg-ink-soft p-5 text-left">
            {isDefendant ? (
              <ol className="flex flex-col gap-3.5 text-label leading-snug text-cream">
                {[
                  t('phone.defendantStep1'),
                  t('phone.defendantStep2'),
                  t('phone.defendantStep3', { seconds: recordSeconds }),
                ].map((step, i) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-pill bg-marquee font-display text-caption font-black text-ink">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <ul className="flex flex-col gap-3 text-label leading-snug text-cream">
                {[
                  t('phone.juryRule1'),
                  t('phone.juryRule2', { limit: sabotageLimit }),
                  t('phone.juryRule3'),
                  t('phone.juryRule4'),
                ].map((rule) => (
                  <li key={rule} className="flex items-start gap-3">
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-pill bg-marquee" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {isDefendant && (
            <p className="text-caption text-cream-dim">{t('phone.defendantMicHint')}</p>
          )}
        </div>

        <div className="flex flex-col items-center gap-2 pt-2">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-pill bg-marquee" />
            <span className="font-display text-body font-bold text-cream">
              {t('phone.waitingHost')}
            </span>
          </div>
          <Button size="sm" variant="ghost" onClick={handleLeave}>
            {t('phone.leaveSeat')}
          </Button>
        </div>
      </div>
    )
  }

  // Join Form matching Purist 7-01-join
  return (
    <div className="flex flex-1 flex-col justify-between gap-6 py-3">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <p className="font-display text-lead font-black italic">
            <span className="text-marquee">EXCUSE </span>
            <span className="text-cream">PODIUM</span>
          </p>
          <h1 className="font-display text-display leading-none font-black italic text-cream">
            {t('phone.joinTitle')}
          </h1>
          <p className="text-small text-cream-dim">{t('phone.joinSubtitle')}</p>
        </div>

        {/* 4-Tile Room Code display matching Purist 7-01-join */}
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

        <Toast
          message={errorCode ? resolveErrorText(errorCode) : null}
          tone="error"
          onDismiss={() => setErrorCode(null)}
        />

        <form
          id="phone-join-form"
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-2">
            <span className="font-display text-label font-bold text-cream-dim">
              {t('phone.nicknameLabel')}
            </span>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={t('phone.nicknamePlaceholder')}
              minLength={2}
              maxLength={16}
              required
              autoComplete="nickname"
              data-testid="phone-nickname-input"
              className="min-h-14 rounded-card border-2 border-cream/20 bg-ink-soft px-4 py-3 font-body text-lead font-bold text-cream placeholder:text-cream-dim/50 focus:border-marquee focus:outline-none"
            />
          </label>

          {/* PDPA Consent Checkbox matching Purist 7-01-join */}
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-saved"
            />
            <span className="text-caption leading-relaxed text-cream-dim">
              {t('phone.consentText')}
            </span>
          </label>

          {/* Avatar Picker Card matching Purist 7-01-join */}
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
            <button
              type="button"
              onClick={() => setAvatarIdx((i) => (i + 1) % AVATAR_POOL.length)}
              data-testid="phone-avatar-random"
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-pill border-2 border-marquee bg-ink px-4 py-2 font-display text-label font-bold text-marquee transition-colors hover:bg-marquee hover:text-ink"
            >
              <Sticker id="sticker.dice" size="sm" />
              <span>{t('phone.avatarRandom')}</span>
            </button>
          </div>

          {/* Role Picker */}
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

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="mt-2 w-full"
            disabled={submitting || !consentChecked || nickname.trim().length < 2}
            data-testid="phone-join-submit"
          >
            {submitting ? t('phone.joining') : t('phone.joinCta')}
          </Button>
        </form>
      </div>
    </div>
  )
}
