import { assetUrl, hasAsset } from '@ep/assets'
import type { CreatedStory } from '@ep/contracts'
import { type CSSProperties, type FormEvent, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RichRoleplayText } from '../features/chat/RichRoleplayText.tsx'
import { SoloAnswer } from '../features/solo/SoloAnswer.tsx'
import { SoloEnding } from '../features/solo/SoloEnding.tsx'
import { StoryTeller } from '../features/solo/StoryTeller.tsx'
import {
  advancePreviewChoice,
  advancePreviewFreeText,
  advancePreviewMechanic,
  buildLocalPreviewTurn,
  initialPreviewState,
  isBlankPreviewDraft,
  type LocalPreviewState,
} from '../features/studio/previewRuntime.ts'
import { IconSend, IconSparkles } from '../ui/StudioIcons.tsx'

interface PreviewSyncPayload {
  type: 'ep:preview:sync'
  story: CreatedStory
  focusSceneId?: string | undefined
  focusBeatIndex?: number | undefined
  pickMode?: boolean | undefined
  resetSeq?: number | undefined
  muted?: boolean | undefined
  frameMode?: 'iphone' | 'desktop' | undefined
}

/**
 * Chromeless 1:1 WYSIWYG Player Sandbox mounted inside the Studio's pixel-locked
 * iPhone (390x844) and Desktop (1280x720) device preview iframes.
 * Renders the EXACT published `StoryTeller` + `SoloAnswer` + `SoloEnding` components
 * with safe-area padding, external mute control, and interactive 0-coin free-text reply.
 */
export function StudioPreviewSandboxPage() {
  const { t } = useTranslation('studio')
  const [story, setStory] = useState<CreatedStory | null>(null)
  const [focusSceneId, setFocusSceneId] = useState<string | undefined>(undefined)
  const [pickMode, setPickMode] = useState(false)
  const [muted, setMuted] = useState(false)
  const [frameMode, setFrameMode] = useState<'iphone' | 'desktop'>('iphone')
  const [resetSeq, setResetSeq] = useState(0)
  const [sim, setSim] = useState<LocalPreviewState | null>(null)
  const [beat, setBeat] = useState(0)
  const [freeText, setFreeText] = useState('')
  const [sendingPreview, setSendingPreview] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [soulMessages, setSoulMessages] = useState<
    Array<{ id: string; sender: 'character' | 'player'; text: string }>
  >([])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const data = event.data as PreviewSyncPayload | null
      if (data?.type !== 'ep:preview:sync' || !data.story) return
      setStory(data.story)
      setPickMode(Boolean(data.pickMode))
      if (typeof data.muted === 'boolean') setMuted(data.muted)
      if (data.frameMode === 'iphone' || data.frameMode === 'desktop') {
        setFrameMode(data.frameMode)
      }
      setFocusSceneId((prevFocus) => {
        if (data.focusSceneId && data.focusSceneId !== prevFocus) {
          setSim(initialPreviewState(data.story, data.focusSceneId))
          setBeat(typeof data.focusBeatIndex === 'number' ? Math.max(0, data.focusBeatIndex) : 0)
        }
        return data.focusSceneId
      })
      if (typeof data.focusBeatIndex === 'number' && Number.isFinite(data.focusBeatIndex)) {
        setBeat(Math.max(0, Math.floor(data.focusBeatIndex)))
      }
      if (typeof data.resetSeq === 'number') {
        setResetSeq((prevSeq) => {
          if (data.resetSeq !== prevSeq) {
            setSim(initialPreviewState(data.story, data.focusSceneId))
            setBeat(0)
            setFreeText('')
            setSoulMessages([])
          }
          return data.resetSeq ?? prevSeq
        })
      }
      setSim((prev) => prev ?? initialPreviewState(data.story, data.focusSceneId))
    }
    window.addEventListener('message', onMessage)
    window.parent?.postMessage({ type: 'ep:preview:ready' }, window.location.origin)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const activeSim = useMemo(() => {
    if (!story) return null
    if (!sim) return initialPreviewState(story, focusSceneId)
    if (!sim.endingId && !story.scenes.some((s) => s.id === sim.sceneId)) {
      return initialPreviewState(story, focusSceneId)
    }
    return sim
  }, [story, sim, focusSceneId])

  const turn = useMemo(() => {
    if (!story || !activeSim) return null
    return buildLocalPreviewTurn(story, activeSim, t('v4.preview.emptyLine'))
  }, [story, activeSim, t])

  const clampedBeat = turn ? Math.min(beat, Math.max(0, turn.beats.length - 1)) : 0

  const sendPick = (prompt: string) => {
    window.parent?.postMessage({ type: 'ep:preview:pick', prompt }, window.location.origin)
  }

  const safeStyle = {
    '--ep-safe-top': frameMode === 'iphone' ? '44px' : '0px',
    '--ep-safe-bottom': frameMode === 'iphone' ? '18px' : '0px',
  } as CSSProperties

  const isSoulPreview = Boolean(
    story &&
      (story.format === 'chat-rp' ||
        story.presentation?.viewMode === 'chat-rp' ||
        story.presentation?.isSoulOnly),
  )

  if (story && isSoulPreview) {
    const lead = story.cast[0]
    const resolvePic = (id?: string) =>
      !id ? '' : hasAsset(id) ? assetUrl(id) : id.startsWith('cas.') ? `/api/assets/${id}` : ''
    const portraitUrl = resolvePic(lead?.portrait)
    const backdropUrl = resolvePic(story.scenes[0]?.backdrop)
    const openingGreeting =
      story.soulConfig?.openingScenes?.[0]?.greeting?.trim() ||
      story.scenes[0]?.lines?.[0]?.say?.trim() ||
      story.tagline?.trim() ||
      t('v4.preview.emptyLine')
    const statusLine = story.tagline?.trim() || lead?.about?.slice(0, 72) || story.title
    const displayed = [
      { id: 'opening', sender: 'character' as const, text: openingGreeting },
      ...soulMessages,
    ]
    const sendSoulTest = async (e: FormEvent) => {
      e.preventDefault()
      const q = freeText.trim()
      if (!q || sendingPreview) return
      setPreviewError(null)
      const nextHistory = [
        ...soulMessages,
        { id: `p-${Date.now()}`, sender: 'player' as const, text: q },
      ]
      setSoulMessages(nextHistory)
      setFreeText('')
      setSendingPreview(true)
      try {
        const bioParts = [
          lead?.about,
          lead?.secret,
          story.soulConfig?.description,
          story.soulConfig?.bio,
          story.synopsis,
        ].filter(Boolean)
        const res = await fetch('/api/my-stories/preview-reply', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            locale: story.locale,
            threadKind: 'soul_rp',
            storyTitle: story.title || 'Soul Preview',
            characterName: lead?.name || story.title || 'Character',
            characterBio: bioParts.join('\n\n').slice(0, 3900),
            reduceProtagonistSpeech: story.presentation?.reduceProtagonistSpeech ?? true,
            oocDirectives: story.soulConfig?.oocDirectives?.slice(0, 8),
            lorebook: story.soulConfig?.lorebook?.slice(0, 100),
            history: [
              { sender: 'character', body: openingGreeting.slice(0, 750) },
              ...soulMessages.slice(-7).map((m) => ({
                sender: m.sender,
                body: m.text.slice(0, 750),
              })),
            ],
            playerText: q.slice(0, 400),
          }),
        })
        if (!res.ok) {
          setPreviewError(res.status === 429 ? t('v6.previewRateLimit') : t('v6.previewAiError'))
          return
        }
        const data = (await res.json()) as { bubbles?: string[] }
        const bubbles = Array.isArray(data.bubbles) ? data.bubbles.filter(Boolean) : []
        if (bubbles.length === 0) {
          setPreviewError(t('v6.previewAiError'))
          return
        }
        setSoulMessages((prev) => [
          ...prev,
          ...bubbles.map((text, idx) => ({
            id: `c-${Date.now()}-${idx}`,
            sender: 'character' as const,
            text,
          })),
        ])
      } catch {
        setPreviewError(t('v6.previewAiError'))
      } finally {
        setSendingPreview(false)
      }
    }

    return (
      <div
        key={resetSeq}
        style={safeStyle}
        className="relative flex min-h-dvh w-full flex-col overflow-hidden bg-ink pt-[var(--ep-safe-top,0px)] pb-[var(--ep-safe-bottom,0px)]"
      >
        {/* Full-Bleed Atmospheric Character Backdrop */}
        {(portraitUrl || backdropUrl) && (
          <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
            <img
              src={portraitUrl || backdropUrl}
              alt=""
              className="h-full w-full object-cover object-top opacity-45"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/55 to-ink/95" />
          </div>
        )}

        {/* Soul Room Header */}
        <header className="relative z-10 flex shrink-0 items-center gap-3 border-b border-cream/[0.1] bg-ink/60 px-4 py-3 backdrop-blur-md">
          {portraitUrl ? (
            <img
              src={portraitUrl}
              alt={lead?.name ?? story.title}
              className="size-10 shrink-0 rounded-pill border border-cream/20 object-cover object-top"
            />
          ) : (
            <div className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-marquee/20 text-marquee">
              <IconSparkles size={16} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-small font-semibold text-cream">
              {lead?.name || story.title}
            </p>
            <p className="truncate text-micro text-cream/65">{statusLine}</p>
          </div>
          <span className="shrink-0 rounded-pill bg-saved/20 px-2 py-0.5 text-micro font-medium text-saved">
            {t('v6.previewSoulBanner')}
          </span>
        </header>

        {/* Scrollable Soul Chat Stream */}
        <div className="relative z-10 flex flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-4">
          {displayed.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender === 'player' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={
                  msg.sender === 'player'
                    ? 'max-w-[82%] rounded-bubble rounded-br-tail bg-marquee px-3.5 py-2.5 text-small text-ink shadow-note'
                    : 'max-w-[86%] rounded-bubble rounded-bl-tail border border-cream/[0.14] bg-ink/85 px-3.5 py-2.5 text-small text-cream shadow-note backdrop-blur-md'
                }
              >
                <RichRoleplayText
                  text={msg.text}
                  tone={msg.sender === 'player' ? 'player' : 'character'}
                />
              </div>
            </div>
          ))}
          {sendingPreview && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-1.5 rounded-bubble rounded-bl-tail border border-cream/[0.14] bg-ink/85 px-3.5 py-2.5 text-caption text-cream/70 backdrop-blur-md">
                <span className="size-1.5 animate-pulse rounded-pill bg-marquee" />
                <span>{t('v6.previewAiTyping', { name: lead?.name || story.title })}</span>
              </div>
            </div>
          )}
          {previewError && (
            <p className="rounded-md bg-onair/15 px-3 py-2 text-center text-micro text-onair">
              {previewError}
            </p>
          )}
        </div>

        {/* 0-Coin Live Soul Composer */}
        <form
          onSubmit={(e) => void sendSoulTest(e)}
          className="relative z-10 mx-3 mb-3 flex items-center gap-1.5 rounded-pill border border-cream/[0.16] bg-ink/90 px-3 py-1.5 backdrop-blur-md"
        >
          <input
            value={freeText}
            onChange={(e) => setFreeText(e.target.value)}
            maxLength={240}
            disabled={sendingPreview}
            placeholder={t('v4.preview.freeTextPlaceholder')}
            className="min-w-0 flex-1 bg-transparent px-1 text-caption text-cream placeholder:text-cream/45 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!freeText.trim() || sendingPreview}
            aria-label={t('v4.preview.freeTextSend')}
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-pill bg-marquee text-ink transition-opacity hover:opacity-90 disabled:opacity-35"
          >
            <IconSend size={14} />
          </button>
        </form>
      </div>
    )
  }

  if (!story || !turn || !activeSim) {
    return (
      <div
        style={safeStyle}
        className="flex min-h-dvh items-center justify-center bg-ink p-6 text-center font-sans text-caption text-cream/55"
      >
        {t('v4.preview.emptyLine')}
      </div>
    )
  }

  // Frontia-style Clean Dark Starter Preview when the episode draft has no script lines yet
  // (avoids flashing default classroom backdrop, fake meter bar, or empty "(1) ->" choices)
  if (isBlankPreviewDraft(story) && !activeSim.sandboxExchange) {
    const activeScene = story.scenes.find((s) => s.id === activeSim.sceneId) ?? story.scenes[0]
    return (
      <div
        key={resetSeq}
        style={safeStyle}
        className="flex min-h-dvh w-full flex-col justify-between bg-ink px-5 pt-[calc(var(--ep-safe-top,0px)+1.5rem)] pb-[calc(var(--ep-safe-bottom,0px)+1.5rem)] font-sans text-cream"
      >
        <div className="flex flex-col gap-2">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-md border border-cream/[0.08] bg-cream/[0.03] px-3.5 py-2.5 text-caption text-cream/35"
            >
              {t('v4.preview.starterChoiceHint', {
                n: idx,
                defaultValue: `AI Choice Slot ${idx}`,
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2 text-center">
          <span className="rounded-pill border border-cream/[0.12] bg-cream/[0.05] px-3 py-1 text-micro font-medium text-cream/70">
            {activeScene?.name || t('v6.nodeKindPrologue')}
          </span>
          <p className="max-w-xs text-small font-medium text-cream/80">
            {story.title.trim() || activeScene?.name || t('v6.nodeKindPrologue')}
          </p>
          <p className="max-w-xs text-caption text-cream/45">{t('v4.preview.emptyLine')}</p>
        </div>

        <p className="text-center text-micro text-cream/35">
          {t('v4.preview.starterFooter', { defaultValue: 'Interactive AI Episode Preview' })}
        </p>
      </div>
    )
  }

  const currentBeat = turn.beats[clampedBeat]
  const currentSceneName = currentBeat?.place.name ?? story.title
  const currentCastName =
    turn.cast.find((c) => c.id === currentBeat?.who)?.name ?? turn.cast[0]?.name ?? ''

  const restart = () => {
    setSim(initialPreviewState(story, focusSceneId))
    setBeat(0)
    setFreeText('')
  }

  const sendLiveEpisodeReply = async (spoken: string, hush: () => void) => {
    const q = spoken.trim()
    if (!q || sendingPreview) return
    hush()
    setPreviewError(null)
    setSendingPreview(true)
    setFreeText('')
    try {
      const scene = story.scenes.find((s) => s.id === activeSim.sceneId) ?? story.scenes[0]
      const speakerId =
        [...(scene?.lines ?? [])].reverse().find((l) => l.who)?.who ?? story.cast[0]?.id
      const speaker = story.cast.find((c) => c.id === speakerId) ?? story.cast[0]
      const sceneText = (scene?.lines ?? [])
        .map((l) => (l.who ? `${l.who}: ${l.say}` : l.say))
        .join('\n')
        .slice(0, 1400)
      const res = await fetch('/api/my-stories/preview-reply', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale: story.locale,
          threadKind: 'episode_dm',
          storyTitle: story.title || 'Episode Preview',
          characterName: speaker?.name || story.title || 'Character',
          characterBio: [speaker?.about, speaker?.secret, story.synopsis]
            .filter(Boolean)
            .join('\n\n')
            .slice(0, 3900),
          activeSceneText: sceneText,
          reduceProtagonistSpeech: story.presentation?.reduceProtagonistSpeech ?? true,
          oocDirectives: story.soulConfig?.oocDirectives?.slice(0, 8),
          history: activeSim.sandboxExchange
            ? [
                { sender: 'player', body: activeSim.sandboxExchange.playerText.slice(0, 750) },
                { sender: 'character', body: activeSim.sandboxExchange.replyText.slice(0, 750) },
              ]
            : [],
          playerText: q.slice(0, 400),
        }),
      })
      if (!res.ok) {
        setPreviewError(res.status === 429 ? t('v6.previewRateLimit') : t('v6.previewAiError'))
        return
      }
      const data = (await res.json()) as { bubbles?: string[] }
      const reply = (data.bubbles ?? []).join(' ').trim()
      if (!reply) {
        setPreviewError(t('v6.previewAiError'))
        return
      }
      const nextSim = advancePreviewFreeText(story, activeSim, q, () => reply)
      setSim(nextSim)
      const nextTurn = buildLocalPreviewTurn(story, nextSim, t('v4.preview.emptyLine'))
      setBeat(Math.max(0, nextTurn.beats.length - 1))
    } catch {
      setPreviewError(t('v6.previewAiError'))
    } finally {
      setSendingPreview(false)
    }
  }

  const handleFreeTextSubmit = (e: FormEvent, hush: () => void) => {
    e.preventDefault()
    void sendLiveEpisodeReply(freeText, hush)
  }

  return (
    <div
      key={resetSeq}
      style={safeStyle}
      className="relative min-h-dvh w-full bg-ink pb-[var(--ep-safe-bottom,0px)]"
    >
      <StoryTeller
        turn={turn}
        beat={clampedBeat}
        past={[]}
        forceMuted={muted}
        onReadTo={(nextBeat) => {
          if (nextBeat >= turn.beats.length) {
            if (turn.next.kind === 'ending') {
              setBeat(turn.beats.length)
            }
            return
          }
          setBeat(nextBeat)
        }}
        verdict={null}
        ending={
          turn.next.kind === 'ending' && (
            <SoloEnding
              storyId="preview"
              storyTitle={turn.title}
              backdrop={currentBeat?.place.backdrop}
              home="/create"
              isDraft
              ending={turn.next}
              isNew={false}
              onRestart={restart}
              cast={turn.cast}
            />
          )
        }
      >
        {(voice) =>
          turn.next.kind === 'answer' ? (
            <div className="flex w-full max-w-3xl flex-col gap-2.5">
              {(turn.next.options.length > 0 || Boolean(turn.next.challenge)) && (
                <SoloAnswer
                  meters={turn.meters}
                  near={[]}
                  whispering={{
                    storyId: 'preview',
                    turn,
                    onPact: () => undefined,
                    onVoice: () => undefined,
                  }}
                  key={`${activeSim.sceneId}-${activeSim.step}`}
                  story={{ id: 'preview' }}
                  answer={turn.next}
                  sending={false}
                  handsFree={false}
                  onListening={() => undefined}
                  shown={undefined}
                  onShow={() => undefined}
                  onSearch={() => undefined}
                  canSearch={false}
                  onDeal={() => undefined}
                  onMap={() => undefined}
                  evidence={[]}
                  widgets={turn.widgets}
                  onPick={(optionIndex) => {
                    voice.hush()
                    setSim((prev) =>
                      advancePreviewChoice(
                        story,
                        prev ?? initialPreviewState(story, focusSceneId),
                        optionIndex,
                      ),
                    )
                    setBeat(0)
                  }}
                  onInput={() => {
                    voice.hush()
                    setSim((prev) =>
                      advancePreviewMechanic(
                        story,
                        prev ?? initialPreviewState(story, focusSceneId),
                        true,
                      ),
                    )
                    setBeat(0)
                  }}
                  onSlider={() => {
                    voice.hush()
                    setSim((prev) =>
                      advancePreviewMechanic(
                        story,
                        prev ?? initialPreviewState(story, focusSceneId),
                        true,
                      ),
                    )
                    setBeat(0)
                  }}
                  onEvidence={() => {
                    voice.hush()
                    setSim((prev) =>
                      advancePreviewMechanic(
                        story,
                        prev ?? initialPreviewState(story, focusSceneId),
                        true,
                      ),
                    )
                    setBeat(0)
                  }}
                  onMinigame={(won) => {
                    voice.hush()
                    setSim((prev) =>
                      advancePreviewMechanic(
                        story,
                        prev ?? initialPreviewState(story, focusSceneId),
                        Boolean(won),
                      ),
                    )
                    setBeat(0)
                  }}
                  onSay={(spoken) => {
                    void sendLiveEpisodeReply(spoken, voice.hush)
                  }}
                />
              )}

              {/* Always-available 0-coin Interactive Live AI Player Free-Text Reply Bar */}
              {previewError && (
                <p className="rounded-md bg-onair/15 px-3 py-1.5 text-center text-micro text-onair">
                  {previewError}
                </p>
              )}
              <form
                onSubmit={(e) => handleFreeTextSubmit(e, voice.hush)}
                className="flex items-center gap-1.5 rounded-pill border border-cream/[0.14] bg-ink/85 px-2.5 py-1.5 backdrop-blur-md"
              >
                <input
                  value={freeText}
                  onChange={(e) => setFreeText(e.target.value)}
                  maxLength={240}
                  disabled={sendingPreview}
                  placeholder={
                    sendingPreview
                      ? t('v6.previewAiTyping', { name: currentCastName || story.title })
                      : t('v4.preview.freeTextPlaceholder')
                  }
                  className="min-w-0 flex-1 bg-transparent px-1.5 text-caption text-cream placeholder:text-cream/45 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!freeText.trim() || sendingPreview}
                  aria-label={t('v4.preview.freeTextSend')}
                  className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-pill bg-marquee text-ink transition-opacity hover:opacity-90 disabled:opacity-35"
                >
                  <IconSend size={14} />
                </button>
              </form>
            </div>
          ) : null
        }
      </StoryTeller>

      {/* Point-and-Edit Overlay: click backdrop, character, or dialogue to instruct AI Co-Director */}
      {pickMode && (
        <div className="fixed inset-0 z-50 flex flex-col justify-between bg-ink/25 p-4 backdrop-blur-[1px]">
          <div className="flex justify-center">
            <span className="rounded-pill bg-marquee px-3 py-1 text-micro font-semibold text-ink shadow-float">
              {t('v4.preview.pointEditHint')}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() =>
                sendPick(t('v4.preview.editBackdropPrompt', { scene: currentSceneName }))
              }
              className="cursor-pointer rounded-card border border-marquee/70 bg-ink/85 p-3 text-left text-caption font-medium text-cream shadow-float hover:bg-marquee hover:text-ink"
            >
              {t('v4.preview.pickBackdrop')} · {currentSceneName}
            </button>
            {currentCastName && (
              <button
                type="button"
                onClick={() => sendPick(t('v4.preview.editCastPrompt', { name: currentCastName }))}
                className="cursor-pointer rounded-card border border-marquee/70 bg-ink/85 p-3 text-left text-caption font-medium text-cream shadow-float hover:bg-marquee hover:text-ink"
              >
                {t('v4.preview.pickCast')} · {currentCastName}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                sendPick(
                  t('v4.preview.editLinePrompt', {
                    scene: currentSceneName,
                    line: (currentBeat?.say ?? '').slice(0, 48),
                  }),
                )
              }
              className="cursor-pointer rounded-card border border-marquee/70 bg-ink/85 p-3 text-left text-caption font-medium text-cream shadow-float hover:bg-marquee hover:text-ink"
            >
              {t('v4.preview.pickDialogue')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
