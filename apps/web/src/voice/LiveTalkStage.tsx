import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '../app/i18n.ts'
import { CoinEnergyBar } from '../components/CoinEnergyBar.tsx'
import { CoinShopModal } from '../components/CoinShopModal.tsx'
import { DualToneText } from '../components/DualToneText.tsx'
import { PromoCodeModal } from '../components/PromoCodeModal.tsx'
import type {
  BillingCurrency,
  BillingErrorCode,
  CatalogResponse,
  PackId,
  WalletView,
} from '../lib/billing.ts'
import { play } from '../sfx/sfx.ts'
import { Sticker } from '../ui/Sticker.tsx'
import {
  countTotalUnreadDms,
  type DmChatMessage,
  type DmContactThread,
  InGamePhoneDrawer,
  sanitizeDmMessage,
  sliceByCodePoints,
} from './InGamePhoneDrawer.tsx'
import type { PromoRedeemResult } from './useCoinWallet.ts'

export type LiveInputMode = 'voice' | 'text' | 'choice'

export interface LiveChoiceOption {
  id: string
  label: string
  tone?: 'sweet' | 'playful' | 'risky'
}

export interface LiveMeterChip {
  id: string
  label: string
  value: number
  max: number
  tone: 'saved' | 'onair' | 'chaos' | 'drama' | 'logic'
}

export interface LiveChallengeCard {
  title: string
  rule: string
  bonusLabel?: string
}

export interface LiveTalkBilling {
  wallet: WalletView | null
  catalog: CatalogResponse | null
  currency: BillingCurrency
  coinShopOpen: boolean
  billingError: BillingErrorCode | null
  isClaimingDaily: boolean
  checkoutPackId: PackId | null
  topupSucceeded: boolean
  voiceNoteStatus: Readonly<Record<string, 'loading' | 'error'>>
  setCurrency: (currency: BillingCurrency) => void
  openCoinShop: () => void
  closeCoinShop: () => void
  claimDailyCheckin: () => void
  startCheckout: (packId: PackId, currency: BillingCurrency) => void
  dismissTopupSuccess: () => void
  promoModalOpen: boolean
  openPromoModal: () => void
  closePromoModal: () => void
  redeemPromoCode: (code: string) => Promise<PromoRedeemResult>
  onRequestVoiceNote: (message: DmChatMessage, targetCharacterId: string) => void
}

export interface LiveTalkStageProps {
  sceneTitle: string
  beatLabel: string
  backgroundUrl?: string | null
  characterName: string
  characterPortraitUrl?: string | null
  characterLine: string
  /** Fills `{{player}}` in AI lines; saved in localStorage `ep:playerName`. */
  playerName?: string | null
  liveTranscript?: string
  isConnected: boolean
  isAiSpeaking: boolean
  isUserSpeaking: boolean
  activeSpeakerName?: string | null
  canSpeak: boolean
  meters: readonly LiveMeterChip[]
  activeChallenge?: LiveChallengeCard | null
  choices: readonly LiveChoiceOption[]
  whispersRemaining: number
  maxWhispers: number
  suspicionRisk: number
  jealousyAlert?: string | null
  dmThreads: readonly DmContactThread[]
  isSendingDm?: boolean
  onToggleTalk: () => void
  onBargeIn?: () => void
  onSendTypedTurn: (text: string) => void
  onPickChoice: (choice: LiveChoiceOption) => void
  onSendDm: (payload: {
    targetCharacterId: string
    message: string
    requestVoiceNote: boolean
  }) => void
  onPlayVoiceNote?: (message: DmChatMessage) => void
  billing?: LiveTalkBilling | null
}

const MAX_TYPED_TURN_CHARS = 140
const LOW_COIN_BANNER_THRESHOLD = 20
const TOPUP_TOAST_MS = 5_000

export function getLiveInputMultiplier(mode: LiveInputMode): number {
  if (mode === 'voice') return 1.0
  if (mode === 'text') return 0.9
  return 0.6
}

export function getMicLockLabel(params: {
  isConnected?: boolean
  canSpeak: boolean
  isUserSpeaking: boolean
  isAiSpeaking: boolean
  canBargeIn?: boolean
  activeSpeakerName?: string | null
}): string {
  if (params.isConnected === false) return i18n.t('voice.live.micConnecting')
  if (params.isUserSpeaking) return i18n.t('voice.live.micListening')
  if (params.isAiSpeaking) {
    return params.canBargeIn
      ? i18n.t('voice.live.micAiBargeIn')
      : i18n.t('voice.live.micAiSpeaking')
  }
  if (!params.canSpeak) {
    return params.activeSpeakerName
      ? i18n.t('voice.live.micLockedBy', { name: params.activeSpeakerName })
      : i18n.t('voice.live.micLockedWait')
  }
  return i18n.t('voice.live.micReady')
}

const METER_FILL_CLASS: Record<LiveMeterChip['tone'], string> = {
  saved: 'bg-saved',
  onair: 'bg-onair',
  chaos: 'bg-chaos',
  drama: 'bg-drama',
  logic: 'bg-logic',
}

const CHOICE_TONE_CONFIG: Record<
  NonNullable<LiveChoiceOption['tone']>,
  { key: 'voice.live.toneSweet' | 'voice.live.tonePlayful' | 'voice.live.toneRisky'; cls: string }
> = {
  sweet: { key: 'voice.live.toneSweet', cls: 'bg-drama text-ink' },
  playful: { key: 'voice.live.tonePlayful', cls: 'bg-marquee text-ink' },
  risky: { key: 'voice.live.toneRisky', cls: 'bg-onair text-cream' },
}

function useIsDesktopLayout(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return isDesktop
}

export function LiveTalkStage({
  sceneTitle,
  beatLabel,
  backgroundUrl = null,
  characterName,
  characterPortraitUrl = null,
  characterLine,
  playerName = null,
  liveTranscript = '',
  isConnected,
  isAiSpeaking,
  isUserSpeaking,
  activeSpeakerName = null,
  canSpeak,
  meters,
  activeChallenge = null,
  choices,
  whispersRemaining,
  maxWhispers,
  suspicionRisk,
  jealousyAlert = null,
  dmThreads,
  isSendingDm = false,
  onToggleTalk,
  onBargeIn,
  onSendTypedTurn,
  onPickChoice,
  onSendDm,
  onPlayVoiceNote,
  billing = null,
}: LiveTalkStageProps) {
  const { t } = useTranslation()
  const isDesktop = useIsDesktopLayout()
  const [phoneOpen, setPhoneOpen] = useState(false)
  const [activeThreadId, setActiveThreadId] = useState(dmThreads[0]?.characterId ?? '')
  const [showTyping, setShowTyping] = useState(false)
  const [typedDraft, setTypedDraft] = useState('')

  // Sync activeThreadId whenever dmThreads updates asynchronously or changes across scenes
  useEffect(() => {
    if (dmThreads.length === 0) {
      if (activeThreadId !== '') setActiveThreadId('')
      return
    }
    const stillExists = dmThreads.some((t) => t.characterId === activeThreadId)
    if (!stillExists) {
      setActiveThreadId(dmThreads[0]?.characterId ?? '')
    }
  }, [dmThreads, activeThreadId])

  const unreadDms = countTotalUnreadDms(dmThreads)
  const canBargeIn = Boolean(isAiSpeaking && onBargeIn)
  const primaryDisabled = !isConnected || (!canSpeak && !canBargeIn)
  const sanitizedTyped = sanitizeDmMessage(typedDraft)
  const clampedRisk = Math.max(0, Math.min(100, Math.round(suspicionRisk)))
  const wallet = billing?.wallet ?? null
  const showLowCoinBanner = wallet !== null && wallet.totalBalance < LOW_COIN_BANNER_THRESHOLD
  const dismissTopup = billing?.dismissTopupSuccess
  const topupSucceeded = billing?.topupSucceeded ?? false

  useEffect(() => {
    if (!topupSucceeded || !dismissTopup) return
    const timer = window.setTimeout(dismissTopup, TOPUP_TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [topupSucceeded, dismissTopup])

  const micStatus = getMicLockLabel({
    isConnected,
    canSpeak,
    isUserSpeaking,
    isAiSpeaking,
    canBargeIn,
    activeSpeakerName,
  })

  const handlePrimaryVoiceTap = () => {
    if (primaryDisabled) return
    play('tap')
    if (canBargeIn && onBargeIn) {
      onBargeIn()
      return
    }
    if (canSpeak) {
      onToggleTalk()
    }
  }

  const handleTypedSubmit = () => {
    if (!isConnected) return
    const clean = sliceByCodePoints(sanitizedTyped, MAX_TYPED_TURN_CHARS)
    if (!clean) {
      setTypedDraft('')
      return
    }
    play('tap')
    onSendTypedTurn(clean)
    setTypedDraft('')
    setShowTyping(false)
  }

  return (
    <section
      aria-label={t('voice.live.stageAria')}
      className="relative flex min-h-dvh w-full flex-col justify-between overflow-hidden bg-ink text-cream"
    >
      {/* Full-bleed edge-to-edge scene backdrop (matching Purist Node-P8do1ls / 6-11) */}
      {backgroundUrl && (
        <img
          src={backgroundUrl}
          alt={sceneTitle}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-75"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/65 via-transparent to-ink/95" />

      {/* Top HUD: LIVE badge + Scene pill + Consistent Secret Phone Entry */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-4 pt-4">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`shrink-0 rounded-pill border-2 border-ink px-3 py-1 font-display text-caption font-extrabold ${
              isConnected ? 'bg-onair text-cream' : 'bg-ink-soft text-cream-dim'
            }`}
          >
            {isConnected ? t('voice.live.badgeLive') : t('voice.live.badgeConnecting')}
          </span>
          <span className="hidden min-w-0 truncate rounded-pill border-2 border-cream/30 bg-ink/80 px-3 py-1 sm:inline font-display text-caption font-bold text-cream">
            {sceneTitle} · {beatLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {billing && wallet && (
            <CoinEnergyBar
              totalCoins={wallet.totalBalance}
              liveMinutes={wallet.liveMinutesRemaining}
              canClaimDaily={wallet.canClaimDaily}
              onOpenShop={billing.openCoinShop}
            />
          )}
          {billing && (
            <button
              type="button"
              onClick={billing.openPromoModal}
              aria-label={t('promo.title')}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-pill border-2 border-marquee bg-ink/80 px-2 font-display text-label font-extrabold text-marquee"
            >
              <Sticker id="sticker.ticket" size="sm" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              play('tap')
              setPhoneOpen(true)
            }}
            className="relative flex min-h-11 shrink-0 items-center gap-2 rounded-pill border-3 border-ink bg-marquee px-4 py-1.5 font-display text-label font-extrabold text-ink shadow-offset-onair"
          >
            <span>{t('voice.live.secretChatBtn')}</span>
            {unreadDms > 0 && (
              <span className="rounded-pill bg-onair px-2 py-0.5 text-micro font-black text-cream">
                {unreadDms}
              </span>
            )}
          </button>
        </div>
      </header>

      {billing && wallet && showLowCoinBanner && (
        <div
          role="status"
          className={`relative z-10 mx-4 mt-2 flex items-center justify-between gap-2 rounded-md border-2 border-ink px-3 py-1.5 ${
            wallet.totalBalance === 0 ? 'bg-onair text-cream' : 'bg-drama text-ink'
          }`}
        >
          <span className="font-display text-caption font-extrabold">
            {wallet.totalBalance === 0
              ? t('voice.billing.emptyBanner')
              : t('voice.billing.lowBanner', { minutes: wallet.liveMinutesRemaining })}
          </span>
          <button
            type="button"
            onClick={() => {
              play('tap')
              billing.openCoinShop()
            }}
            className="min-h-11 shrink-0 rounded-pill border-2 border-ink bg-marquee px-3 py-1 font-display text-caption font-extrabold text-ink shadow-offset-onair"
          >
            {t('voice.billing.topupCta')}
          </button>
        </div>
      )}

      {billing?.topupSucceeded && (
        <div
          role="status"
          className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md items-center justify-between gap-2 rounded-card border-3 border-ink bg-saved px-4 py-3 text-ink shadow-stage motion-safe:animate-bounce"
        >
          <span className="font-display text-label font-black">
            {t('voice.billing.topupSuccess')}
          </span>
          <button
            type="button"
            aria-label={t('common.dismissToast')}
            onClick={billing.dismissTopupSuccess}
            className="flex size-11 shrink-0 items-center justify-center rounded-pill border-2 border-ink bg-paper font-display font-black"
          >
            ✕
          </button>
        </div>
      )}

      {/* Visual Progress Meters + Main-Stage Suspicion Pill + Active Challenge Card */}
      <div className="relative z-10 mt-2 flex flex-col gap-2 px-4">
        <div className="flex flex-wrap items-center gap-2">
          {meters.map((m) => {
            const pct =
              m.max > 0 ? Math.max(0, Math.min(100, Math.round((m.value / m.max) * 100))) : 0
            return (
              <div
                key={m.id}
                className="flex items-center gap-2 rounded-pill border-2 border-ink bg-ink/85 px-3 py-1"
              >
                <span className="font-display text-micro font-extrabold text-cream">
                  {m.label} {m.value}/{m.max}
                </span>
                <div className="h-2 w-16 overflow-hidden rounded-pill bg-ink-soft">
                  <div
                    className={`h-full transition-all duration-normal motion-reduce:transition-none ${METER_FILL_CLASS[m.tone]}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )
          })}

          {(clampedRisk > 0 || jealousyAlert) && (
            <span className="rounded-pill border-2 border-ink bg-onair px-3 py-1 font-display text-micro font-extrabold text-cream">
              {t('voice.live.suspicionPill', { risk: clampedRisk })}
            </span>
          )}
        </div>

        {activeChallenge && (
          <div className="mx-auto w-full max-w-xl rounded-md border-2 border-ink bg-marquee px-3 py-2 text-ink shadow-offset-onair">
            <p className="font-display text-caption font-extrabold">
              🃏 {activeChallenge.title}
              {activeChallenge.bonusLabel ? ` · ${activeChallenge.bonusLabel}` : ''}
            </p>
            <p className="text-micro font-semibold text-ink">{activeChallenge.rule}</p>
          </div>
        )}
      </div>

      {/* Center Stage Portrait + Live Character Dialogue */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-2xl flex-col items-center gap-3 px-4 py-4">
        {characterPortraitUrl && (
          <img
            src={characterPortraitUrl}
            alt={characterName}
            className="max-h-96 object-contain drop-shadow-lg"
          />
        )}

        <div
          aria-live="polite"
          className="w-full max-w-xl rounded-card border-3 border-ink bg-paper p-4 text-ink shadow-stage"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-pill bg-drama px-3 py-0.5 font-display text-caption font-extrabold text-ink">
              {characterName}
            </span>
            {isAiSpeaking && (
              <span className="font-display text-micro font-bold text-onair">
                {t('voice.live.aiSpeaking')}
              </span>
            )}
          </div>
          <DualToneText
            text={characterLine}
            surface="paper"
            playerName={playerName}
            className="mt-2 font-display text-lead"
          />
          {liveTranscript && (
            <p className="mt-2 rounded-md bg-ink px-3 py-1.5 text-small text-marquee">
              {t('voice.live.youLabel', { text: liveTranscript })}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Controls: 3 Quick Choices + Full-Duplex Voice Button + Typing Drawer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 pb-6">
        {choices.length > 0 && !showTyping && (
          <div className={isDesktop ? 'grid grid-cols-3 gap-2' : 'flex flex-col gap-2'}>
            {choices.slice(0, 3).map((choice) => {
              const toneMeta = choice.tone ? CHOICE_TONE_CONFIG[choice.tone] : null
              return (
                <button
                  key={choice.id}
                  type="button"
                  disabled={!isConnected}
                  onClick={() => {
                    play('tap')
                    onPickChoice(choice)
                  }}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-card border-2 border-cream/30 bg-ink-soft/90 px-4 py-2 text-left text-small font-semibold text-cream hover:border-marquee disabled:opacity-50"
                >
                  <span className="flex items-center gap-2">
                    {toneMeta && (
                      <span
                        className={`shrink-0 rounded-pill px-2 py-0.5 font-display text-micro font-extrabold ${toneMeta.cls}`}
                      >
                        {t(toneMeta.key)}
                      </span>
                    )}
                    <span>{choice.label}</span>
                  </span>
                  <span className="shrink-0 rounded-pill bg-ink px-2 py-0.5 font-display text-micro text-cream-dim">
                    {t('voice.live.scoreMultiplier', { mult: getLiveInputMultiplier('choice') })}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {showTyping ? (
          <div className="flex flex-col gap-1">
            <div className="flex gap-2">
              <input
                type="text"
                value={typedDraft}
                disabled={!isConnected}
                onChange={(e) =>
                  setTypedDraft(sliceByCodePoints(e.target.value, MAX_TYPED_TURN_CHARS))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleTypedSubmit()
                  }
                }}
                placeholder={t('voice.live.typedPlaceholder')}
                className="min-h-11 flex-1 rounded-pill border-2 border-marquee bg-ink px-4 py-2 text-small text-cream placeholder:text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={handleTypedSubmit}
                disabled={!isConnected || !sanitizedTyped}
                className="min-h-11 rounded-pill border-2 border-ink bg-saved px-4 py-2 font-display text-label font-extrabold text-ink disabled:opacity-50"
              >
                {t('common.send')}
              </button>
              <button
                type="button"
                onClick={() => setShowTyping(false)}
                className="min-h-11 rounded-pill border-2 border-muted bg-ink-soft px-3 py-2 text-caption text-cream-dim"
              >
                {t('common.cancel')}
              </button>
            </div>
            <p className="text-right text-micro text-cream-dim">
              {t('common.charsCount', {
                count: [...typedDraft].length,
                max: MAX_TYPED_TURN_CHARS,
              })}
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={primaryDisabled}
              onClick={handlePrimaryVoiceTap}
              className={`min-h-12 flex-1 rounded-pill border-3 border-ink px-5 py-3 font-display text-lead font-extrabold shadow-offset-marquee transition-transform duration-fast ease-pop active:translate-x-press active:translate-y-press active:shadow-none disabled:opacity-55 ${
                isUserSpeaking
                  ? 'bg-onair text-cream'
                  : canBargeIn
                    ? 'bg-chaos text-ink'
                    : 'bg-saved text-ink'
              }`}
            >
              {micStatus}
            </button>

            <button
              type="button"
              disabled={!isConnected}
              onClick={() => setShowTyping(true)}
              className="min-h-12 shrink-0 rounded-pill border-2 border-cream/40 bg-ink-soft px-4 py-3 font-display text-caption font-bold text-cream disabled:opacity-50"
            >
              {t('voice.live.typeBtn', { mult: getLiveInputMultiplier('text') })}
            </button>
          </div>
        )}
      </footer>

      <InGamePhoneDrawer
        open={phoneOpen}
        layout={isDesktop ? 'desktop' : 'mobile'}
        leadCharacterName={characterName}
        playerName={playerName}
        sceneActivityLabel={`${sceneTitle} · ${beatLabel}`}
        whispersRemaining={whispersRemaining}
        maxWhispers={maxWhispers}
        suspicionRisk={suspicionRisk}
        jealousyAlert={jealousyAlert}
        isSending={isSendingDm}
        threads={dmThreads}
        activeCharacterId={activeThreadId}
        onSelectThread={setActiveThreadId}
        onSendMessage={onSendDm}
        onPlayVoiceNote={onPlayVoiceNote}
        onRequestVoiceNote={
          billing ? (msg) => billing.onRequestVoiceNote(msg, activeThreadId) : undefined
        }
        voiceNoteStatus={billing?.voiceNoteStatus}
        voiceNoteCost={billing?.catalog?.costs.voiceNote ?? null}
        onUseUnlockedCard={(cardTitle) => {
          setShowTyping(true)
          setTypedDraft(
            sliceByCodePoints(
              t('voice.live.secretCardPrefix', { title: cardTitle }),
              MAX_TYPED_TURN_CHARS,
            ),
          )
        }}
        onClose={() => setPhoneOpen(false)}
      />

      {billing && (
        <CoinShopModal
          open={billing.coinShopOpen}
          wallet={wallet}
          liveTalkEnabled
          catalog={billing.catalog}
          currency={billing.currency}
          onCurrencyChange={billing.setCurrency}
          isClaimingDaily={billing.isClaimingDaily}
          onClaimDaily={billing.claimDailyCheckin}
          checkoutPackId={billing.checkoutPackId}
          errorCode={billing.billingError}
          onBuy={(packId) => billing.startCheckout(packId, billing.currency)}
          onOpenPromo={billing.openPromoModal}
          onClose={billing.closeCoinShop}
        />
      )}
      {billing && (
        <PromoCodeModal
          open={billing.promoModalOpen}
          onRedeem={billing.redeemPromoCode}
          onClose={billing.closePromoModal}
        />
      )}
    </section>
  )
}
