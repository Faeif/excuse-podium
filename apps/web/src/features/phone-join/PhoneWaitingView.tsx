import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { Player, RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button, Sticker } from '../../ui/index.ts'

export interface PhoneWaitingViewProps {
  roomCode: string
  stageTitle: string
  snapshot: RoomSnapshot | null
  player: Player
  fallbackAvatarId: AssetId
  onLeave: () => void
}

export function PhoneWaitingView({
  roomCode,
  stageTitle,
  snapshot,
  player,
  fallbackAvatarId,
  onLeave,
}: PhoneWaitingViewProps) {
  const { t } = useTranslation('lobby')
  const playerCount = snapshot?.players.filter((p) => p.role !== 'host').length ?? 1
  const recordSeconds = snapshot?.rules.seconds.record ?? 15
  const sabotageLimit = snapshot?.rules.limits.sabotagePerJuror ?? 2
  const isDefendant = player.role === 'defendant'
  const avatarId = (player.avatarId ?? fallbackAvatarId) as AssetId
  const avatarUrl = hasAsset(avatarId) ? assetUrl(avatarId, 256) : null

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
              ? t('phone.defendantHeading', { seat: player.seat })
              : t('phone.juryHeading')}
          </h1>
        </div>

        {isDefendant ? (
          <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-pill border-4 border-chaos bg-cream shadow-stage">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={player.displayName}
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

        <p data-testid="phone-joined-name" className="font-display text-body font-bold text-saved">
          {t('phone.yourName', { name: player.displayName })}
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

        {!isDefendant && player.wantsStage && (
          <p className="text-label font-bold text-marquee">{t('phone.stageQueue')}</p>
        )}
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
        <Button size="sm" variant="ghost" onClick={onLeave}>
          {t('phone.leaveSeat')}
        </Button>
      </div>
    </div>
  )
}
