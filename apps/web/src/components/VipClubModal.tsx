import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { VipTierView, WalletVipView } from '../lib/billing.ts'

export interface VipClubModalProps {
  open: boolean
  vip: WalletVipView | null
  tiers: readonly VipTierView[]
  onClose: () => void
}

export function VipClubModal({ open, vip, tiers, onClose }: VipClubModalProps) {
  const { t, i18n } = useTranslation()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const currentLevel = vip?.level ?? 0
  const lifetimePoints = vip?.lifetimePoints ?? 0
  const visibleTiers = tiers.filter((tier) => tier.level > 0)
  const nextPoints =
    vip?.nextLevelPoints ??
    visibleTiers.find((tier) => tier.level === currentLevel + 1)?.minPoints ??
    null
  const pct = nextPoints
    ? Math.min(100, Math.round((lifetimePoints / nextPoints) * 100))
    : currentLevel > 0
      ? 100
      : 0

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label={t('common.closeDialog')}
        onClick={onClose}
        className="absolute inset-0 cursor-pointer bg-ink/75"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('voice.vip.title')}
        className="relative flex max-h-[90dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-lg border-3 border-marquee bg-ink p-4 text-cream shadow-float sm:rounded-lg"
      >
        <header className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-title font-black text-marquee">
              {t('voice.vip.title')}
            </h2>
            <p className="text-caption text-cream-dim">{t('voice.vip.subtitle')}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-pill border-2 border-ink-soft bg-ink-soft font-display text-label font-black text-cream"
          >
            ✕
          </button>
        </header>

        {/* Current Rank & Progress */}
        <section className="flex flex-col gap-2 rounded-card border-2 border-marquee bg-ink-soft p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-label font-black text-cream">
              {t(`voice.vip.rankName.lv${currentLevel}` as 'voice.vip.rankName.lv0')}
            </span>
            <span
              className={`rounded-pill px-2.5 py-0.5 font-display text-caption font-extrabold ${
                vip?.isActive ? 'bg-saved text-ink' : 'bg-ink text-cream-dim'
              }`}
            >
              {vip?.isActive && vip.activeUntil
                ? t('voice.vip.activeUntil', {
                    date: new Date(vip.activeUntil).toLocaleDateString(i18n.language),
                  })
                : t('voice.vip.inactiveBadge')}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-pill bg-ink">
            <div
              className="h-full bg-marquee transition-all duration-normal"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-caption text-cream-dim">
            <span>{t('voice.vip.pointsCount', { pts: lifetimePoints })}</span>
            <span>
              {nextPoints
                ? t('voice.vip.pointsToNext', { need: Math.max(0, nextPoints - lifetimePoints) })
                : t('voice.vip.maxRankReached')}
            </span>
          </div>
        </section>

        {/* 6-Rank Ladder */}
        <ul className="flex flex-col gap-2.5">
          {visibleTiers.map((tier) => {
            const unlocked = currentLevel >= tier.level
            const current = currentLevel === tier.level
            const badgeId = tier.badgeAssetId as AssetId | null
            const badgeUrl = badgeId && hasAsset(badgeId) ? assetUrl(badgeId, 256) : null
            return (
              <li
                key={tier.level}
                aria-current={current || undefined}
                className={`flex items-start gap-3 rounded-card border-2 p-3 ${
                  current
                    ? 'border-marquee bg-ink-soft shadow-offset-marquee'
                    : unlocked
                      ? 'border-saved bg-ink-soft'
                      : 'border-ink-soft bg-ink-soft/60'
                }`}
              >
                {badgeUrl ? (
                  <img
                    src={badgeUrl}
                    alt={t(`voice.vip.rankName.lv${tier.level}` as 'voice.vip.rankName.lv1')}
                    className="size-14 shrink-0 object-contain"
                  />
                ) : (
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-pill bg-ink font-display text-lead font-black text-marquee">
                    {tier.level}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-label font-black text-cream">
                      {t(`voice.vip.rankName.lv${tier.level}` as 'voice.vip.rankName.lv1')}
                    </span>
                    <span className="rounded-pill bg-ink px-2 py-0.5 font-display text-caption font-bold text-marquee tabular-nums">
                      {t('voice.vip.minPointsBadge', { pts: tier.minPoints })}
                    </span>
                  </div>
                  <p className="mt-1 text-caption text-saved">
                    {t(`voice.vip.permPerk.lv${tier.level}` as 'voice.vip.permPerk.lv1', {
                      bonus: tier.rankUpBonusCoins,
                      slots: tier.maxClonedVoices,
                    })}
                  </p>
                  <p className="mt-0.5 text-caption text-cream-dim">
                    {t(`voice.vip.activePerk.lv${tier.level}` as 'voice.vip.activePerk.lv1', {
                      vnCost: tier.activeVoiceNoteCost,
                      cloneCost: tier.activeVoiceCloneCost,
                      checkinPct: tier.activeCheckinBonusPct,
                    })}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>

        <p className="text-center text-caption text-cream-dim">
          {t('voice.vip.hybridRuleFootnote')}
        </p>
      </div>
    </div>
  )
}
