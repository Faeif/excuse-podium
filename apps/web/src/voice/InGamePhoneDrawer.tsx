import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DualToneText } from '../components/DualToneText.tsx'
import { play } from '../sfx/sfx.ts'

export interface DmContactThread {
  characterId: string
  characterName: string
  roleLabel: string
  avatarUrl?: string | null
  unreadCount: number
  isGossipRisk?: boolean
  turnsUsed: number
  maxTurns: number
  quickReplies: readonly string[]
  unlockedCardTitle?: string | null
  messages: readonly DmChatMessage[]
}

export interface DmChatMessage {
  id: string
  sender: 'player' | 'npc'
  text: string
  voiceNoteLabel?: string | null
  voiceNoteUrl?: string | null
}

export interface InGamePhoneDrawerProps {
  open: boolean
  layout?: 'mobile' | 'desktop'
  leadCharacterName: string
  playerName?: string | null
  sceneActivityLabel?: string
  whispersRemaining: number
  maxWhispers: number
  suspicionRisk: number
  jealousyAlert?: string | null
  isSending?: boolean
  threads: readonly DmContactThread[]
  activeCharacterId: string
  onSelectThread: (characterId: string) => void
  onSendMessage: (payload: {
    targetCharacterId: string
    message: string
    requestVoiceNote: boolean
  }) => void
  onPlayVoiceNote?: (message: DmChatMessage) => void
  onRequestVoiceNote?: (message: DmChatMessage) => void
  voiceNoteStatus?: Readonly<Record<string, 'loading' | 'error'>>
  voiceNoteCost?: number | null
  onUseUnlockedCard?: (cardTitle: string) => void
  onClose: () => void
}

const MAX_DM_CHARS = 240
/** Turns with one contact before the lead starts to notice; a nudge, never a lock. */
const CHATTY_RISK_TURNS = 3

export function countTotalUnreadDms(
  threads: readonly Pick<DmContactThread, 'unreadCount'>[],
): number {
  return threads.reduce((sum, t) => sum + Math.max(0, t.unreadCount), 0)
}

export function canSendToThread(
  thread: Pick<DmContactThread, 'turnsUsed' | 'maxTurns'>,
  whispersRemaining: number,
): boolean {
  if (thread.turnsUsed >= thread.maxTurns) return false
  if (thread.turnsUsed === 0 && whispersRemaining <= 0) return false
  return true
}

export function isChattyRisk(thread: Pick<DmContactThread, 'turnsUsed' | 'isGossipRisk'>): boolean {
  return (
    thread.turnsUsed >= CHATTY_RISK_TURNS || (thread.turnsUsed > 0 && Boolean(thread.isGossipRisk))
  )
}

export function sliceByCodePoints(raw: string, maxCodePoints: number): string {
  return [...raw].slice(0, maxCodePoints).join('')
}

export function sanitizeDmMessage(raw: string): string {
  const cleaned = raw
    .normalize('NFC')
    .replace(/\u0e4d\u0e32/g, '\u0e33')
    .replace(/[\p{Cc}\p{Cf}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return sliceByCodePoints(cleaned, MAX_DM_CHARS)
}

export function InGamePhoneDrawer({
  open,
  layout = 'mobile',
  leadCharacterName,
  playerName = null,
  sceneActivityLabel,
  whispersRemaining,
  maxWhispers,
  suspicionRisk,
  jealousyAlert = null,
  isSending = false,
  threads,
  activeCharacterId,
  onSelectThread,
  onSendMessage,
  onPlayVoiceNote,
  onRequestVoiceNote,
  voiceNoteStatus = {},
  voiceNoteCost = null,
  onUseUnlockedCard,
  onClose,
}: InGamePhoneDrawerProps) {
  const { t } = useTranslation()
  const [draftsByThread, setDraftsByThread] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  const activeThread =
    threads.find((t) => t.characterId === activeCharacterId) ?? threads[0] ?? null
  const threadKey = activeThread?.characterId ?? ''
  const draft = draftsByThread[threadKey] ?? ''
  const sanitizedDraft = sanitizeDmMessage(draft)
  const canSend =
    Boolean(activeThread) &&
    !isSending &&
    canSendToThread(activeThread ?? { turnsUsed: 0, maxTurns: 0 }, whispersRemaining)
  const clampedRisk = Math.max(0, Math.min(100, Math.round(suspicionRisk)))
  const hasActiveAlert = Boolean(jealousyAlert) || clampedRisk > 0

  const setThreadDraft = (next: string) => {
    const sliced = sliceByCodePoints(next, MAX_DM_CHARS)
    setDraftsByThread((prev) => ({ ...prev, [threadKey]: sliced }))
  }

  const handleSubmit = (rawText: string) => {
    if (!activeThread || !canSend) return
    const clean = sanitizeDmMessage(rawText)
    if (!clean) {
      setThreadDraft('')
      return
    }
    play('tap')
    onSendMessage({
      targetCharacterId: activeThread.characterId,
      message: clean,
      requestVoiceNote: false,
    })
    setThreadDraft('')
  }

  const sheetClass =
    layout === 'desktop'
      ? 'relative z-10 flex h-full w-96 max-w-full flex-col overflow-hidden rounded-lg border-3 border-ink bg-ink text-cream shadow-stage'
      : 'relative z-10 mt-auto flex max-h-[82dvh] min-h-[72dvh] w-full flex-col overflow-hidden rounded-t-lg border-t-3 border-marquee bg-ink text-cream shadow-float'

  const backdropClass =
    layout === 'desktop'
      ? 'fixed inset-y-4 right-4 z-50 flex items-stretch'
      : 'fixed inset-0 z-50 flex flex-col justify-end bg-ink/55'

  return (
    <div className={backdropClass}>
      {layout === 'mobile' && (
        <button
          type="button"
          aria-label={t('voice.phone.backdropBackAria')}
          onClick={() => {
            play('tap')
            onClose()
          }}
          className="h-full w-full flex-1 cursor-pointer bg-transparent"
        />
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('voice.phone.dialogAria')}
        className={sheetClass}
      >
        {/* Top Phone Chrome */}
        <header className="flex items-center justify-between gap-2 border-b-2 border-ink-soft bg-ink-soft px-4 py-3">
          <button
            type="button"
            onClick={() => {
              play('tap')
              onClose()
            }}
            className="min-h-11 rounded-pill border-2 border-ink bg-marquee px-3 py-1.5 font-display text-caption font-extrabold text-ink shadow-offset-onair"
          >
            {t('voice.phone.backToStage')}
          </button>

          <div className="min-w-0 text-right">
            <p className="truncate font-display text-label font-extrabold text-cream">
              {t('voice.phone.title')}
            </p>
            <p className="truncate font-display text-micro text-marquee">
              {t('voice.phone.quotaSummary', {
                remaining: whispersRemaining,
                max: maxWhispers,
                risk: clampedRisk,
              })}
            </p>
          </div>
        </header>

        {/* Jealousy / Suspicion Banner */}
        <div className="border-b-2 border-ink-soft bg-ink px-4 py-2">
          <div
            className={`flex items-center justify-between gap-2 rounded-md border-2 px-3 py-2 ${
              hasActiveAlert
                ? 'border-onair bg-ink-soft text-onair'
                : 'border-ink-soft bg-ink-soft text-cream-dim'
            }`}
          >
            <span className="font-display text-micro font-bold">
              {jealousyAlert
                ? `👀 ${jealousyAlert}`
                : hasActiveAlert
                  ? t('voice.phone.suspicionActive', { lead: leadCharacterName })
                  : t('voice.phone.suspicionPrivate', { lead: leadCharacterName })}
            </span>
            <span
              className={`shrink-0 rounded-pill px-2 py-0.5 font-display text-micro font-extrabold ${
                hasActiveAlert ? 'bg-onair text-cream' : 'bg-ink text-marquee'
              }`}
            >
              {t('voice.phone.suspicionBadge', { risk: clampedRisk })}
            </span>
          </div>
          {sceneActivityLabel && (
            <p className="mt-1 text-micro text-cream-dim">
              {t('voice.phone.sceneLive', { activity: sceneActivityLabel })}
            </p>
          )}
        </div>

        {/* Contact Thread Tabs */}
        <nav
          aria-label={t('voice.phone.contactsAria')}
          className="flex gap-2 overflow-x-auto px-4 py-2"
        >
          {threads.map((thread) => {
            const isActive = activeThread?.characterId === thread.characterId
            return (
              <button
                key={thread.characterId}
                type="button"
                onClick={() => {
                  play('tap')
                  onSelectThread(thread.characterId)
                }}
                className={`flex shrink-0 items-center gap-2 rounded-pill border-2 px-3 py-1.5 font-display text-caption font-bold transition-colors ${
                  isActive
                    ? 'border-ink bg-marquee text-ink shadow-offset-onair'
                    : 'border-ink-soft bg-ink-soft text-cream'
                }`}
              >
                <span>{thread.characterName}</span>
                {thread.isGossipRisk && (
                  <span className="rounded-pill bg-drama px-1.5 py-0.5 text-micro text-ink">
                    {t('voice.phone.gossipBadge')}
                  </span>
                )}
                {thread.unreadCount > 0 && (
                  <span className="rounded-pill bg-onair px-1.5 py-0.5 text-micro font-extrabold text-cream">
                    {thread.unreadCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Active Thread Messages */}
        {activeThread ? (
          <>
            <div className="flex items-center justify-between border-y-2 border-ink-soft bg-ink-soft px-4 py-2">
              <div className="min-w-0">
                <p className="truncate font-display text-label font-extrabold text-cream">
                  {activeThread.characterName}
                </p>
                <p className="truncate text-micro text-cream-dim">{activeThread.roleLabel}</p>
              </div>
              <span className="shrink-0 rounded-pill border-2 border-ink bg-ink px-2.5 py-0.5 font-display text-micro font-bold text-marquee">
                {t('voice.phone.turnsBadge', {
                  used: activeThread.turnsUsed,
                  max: activeThread.maxTurns,
                })}
              </span>
            </div>

            {activeThread.unlockedCardTitle && (
              <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-md border-2 border-saved bg-saved px-3 py-2 text-ink">
                <p className="font-display text-caption font-extrabold">
                  {t('voice.phone.unlockedCard', { title: activeThread.unlockedCardTitle })}
                </p>
                {onUseUnlockedCard && (
                  <button
                    type="button"
                    onClick={() => {
                      play('tap')
                      onUseUnlockedCard(activeThread.unlockedCardTitle ?? '')
                      onClose()
                    }}
                    className="shrink-0 rounded-pill border-2 border-ink bg-marquee px-2.5 py-1 font-display text-micro font-extrabold text-ink"
                  >
                    {t('voice.phone.useCardOnStage')}
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
              {activeThread.messages.length === 0 ? (
                <p className="rounded-md border-2 border-ink-soft bg-ink-soft p-3 text-center text-small text-cream-dim">
                  {t('voice.phone.emptyThread', { lead: leadCharacterName })}
                </p>
              ) : (
                activeThread.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1 ${
                      msg.sender === 'player' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-xs rounded-card border-2 px-3 py-2 text-small ${
                        msg.sender === 'player'
                          ? 'border-ink bg-marquee font-medium text-ink'
                          : 'border-ink-soft bg-ink-soft text-cream'
                      }`}
                    >
                      {msg.sender === 'npc' ? (
                        <DualToneText text={msg.text} surface="dark" playerName={playerName} />
                      ) : (
                        <p className="break-words">{msg.text}</p>
                      )}
                      {msg.voiceNoteUrl && onPlayVoiceNote && (
                        <button
                          type="button"
                          onClick={() => onPlayVoiceNote(msg)}
                          className="mt-2 flex min-h-11 items-center gap-2 rounded-pill border-2 border-ink bg-logic px-3 py-1 font-display text-micro font-bold text-cream"
                        >
                          <span>{t('voice.phone.playVoiceNote')}</span>
                          {msg.voiceNoteLabel && <span>{msg.voiceNoteLabel}</span>}
                        </button>
                      )}
                      {msg.sender === 'npc' &&
                        !msg.voiceNoteUrl &&
                        onRequestVoiceNote &&
                        voiceNoteCost !== null && (
                          <button
                            type="button"
                            disabled={voiceNoteStatus[msg.id] === 'loading'}
                            aria-busy={voiceNoteStatus[msg.id] === 'loading'}
                            onClick={() => {
                              play('tap')
                              onRequestVoiceNote(msg)
                            }}
                            className={`mt-2 flex min-h-11 items-center gap-2 rounded-pill border-2 px-3 py-1 font-display text-micro font-bold disabled:opacity-70 ${
                              voiceNoteStatus[msg.id] === 'error'
                                ? 'border-onair bg-ink text-onair'
                                : 'border-ink bg-marquee text-ink'
                            }`}
                          >
                            {voiceNoteStatus[msg.id] === 'loading'
                              ? t('voice.phone.requestVoiceNoteLoading')
                              : voiceNoteStatus[msg.id] === 'error'
                                ? t('voice.phone.requestVoiceNoteRetry')
                                : t('voice.phone.requestVoiceNote', { cost: voiceNoteCost })}
                          </button>
                        )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Quick Reply Chips: populate draft so a clumsy swipe never burns a whisper quota */}
            {canSend && activeThread.quickReplies.length > 0 && (
              <div className="flex gap-2 overflow-x-auto px-4 pb-2">
                {activeThread.quickReplies.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => {
                      play('tap')
                      setThreadDraft(reply)
                    }}
                    className="shrink-0 rounded-pill border-2 border-marquee bg-ink-soft px-3 py-1.5 font-display text-micro font-bold text-cream"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <footer className="border-t-2 border-ink-soft bg-ink-soft p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-display text-micro font-bold text-drama">
                  {isChattyRisk(activeThread)
                    ? t('voice.phone.chattyRisk', { lead: leadCharacterName })
                    : ''}
                </span>
                <span className="shrink-0 text-micro text-cream-dim">
                  {[...draft].length}/{MAX_DM_CHARS}
                </span>
              </div>

              {canSend ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draft}
                    disabled={isSending}
                    onChange={(e) => setThreadDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleSubmit(draft)
                      }
                    }}
                    placeholder={t('voice.phone.inputPlaceholder', {
                      name: activeThread.characterName,
                    })}
                    className="min-h-11 flex-1 rounded-pill border-2 border-marquee bg-ink px-4 py-2 text-small text-cream placeholder:text-muted focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!sanitizedDraft || isSending}
                    onClick={() => handleSubmit(draft)}
                    className="min-h-11 rounded-pill border-2 border-ink bg-saved px-4 py-2 font-display text-label font-extrabold text-ink disabled:opacity-50"
                  >
                    {isSending ? t('common.sending') : t('common.send')}
                  </button>
                </div>
              ) : (
                <p className="rounded-md border-2 border-ink bg-ink p-2 text-center font-display text-caption font-bold text-marquee">
                  {t('voice.phone.quotaExhausted')}
                </p>
              )}

              <p className="mt-2 text-center text-micro text-cream-dim">
                {t('voice.phone.footerHint', { lead: leadCharacterName })}
              </p>
            </footer>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-center text-small text-cream-dim">
            {t('voice.phone.noContacts')}
          </div>
        )}
      </div>
    </div>
  )
}
