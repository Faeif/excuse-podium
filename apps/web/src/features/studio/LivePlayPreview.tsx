import { assetUrl, hasAsset } from '@ep/assets'
import type { CreatedStory } from '@ep/contracts'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  IconCrosshair,
  IconDesktopFrame,
  IconPhoneFrame,
  IconRefresh,
} from '../../ui/StudioIcons.tsx'

/**
 * Persistent Live Playable Preview Pane (Lovable / Frontia right-side live simulator).
 * - Supports Mobile (9:16) and Desktop (16:9) viewports
 * - Supports Drama (VN), Novel (Webtoon scroll), Chat-RP (Soul), and Game-Stage views
 * - 0-coin instant scripted playback + Point-and-Edit element picking into AI Co-Director
 */
export function LivePlayPreview({
  story,
  focusSceneId,
  onPickTarget,
}: {
  story: CreatedStory
  focusSceneId?: string | undefined
  onPickTarget?: ((promptHint: string) => void) | undefined
}) {
  const { t } = useTranslation('studio')
  const [viewport, setViewport] = useState<'mobile' | 'desktop'>('mobile')
  const [pickMode, setPickMode] = useState(false)
  const [sceneId, setSceneId] = useState(focusSceneId || story.scenes[0]?.id || '')
  const [lineIdx, setLineIdx] = useState(0)
  const [meterValues, setMeterValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(story.meters.map((m) => [m.id, m.start])),
  )
  const [chatReply, setChatReply] = useState('')
  const [freeMessages, setFreeMessages] = useState<
    Array<{ id: string; who: string; text: string }>
  >([])

  useEffect(() => {
    if (focusSceneId && story.scenes.some((s) => s.id === focusSceneId)) {
      setSceneId(focusSceneId)
      setLineIdx(0)
    }
  }, [focusSceneId, story.scenes])

  const activeScene = useMemo(
    () => story.scenes.find((s) => s.id === sceneId) ?? story.scenes[0],
    [story.scenes, sceneId],
  )
  const viewMode = story.presentation?.viewMode ?? 'drama'
  const showHud = story.presentation?.hudPreset !== 'clean' && story.meters.length > 0
  const lines = activeScene?.lines ?? []
  const currentLine = lines[Math.min(lineIdx, Math.max(0, lines.length - 1))]
  const speakerCast = useMemo(
    () => story.cast.find((c) => c.id === currentLine?.who) ?? story.cast[0],
    [story.cast, currentLine?.who],
  )
  const bgUrl =
    activeScene?.backdrop && hasAsset(activeScene.backdrop)
      ? assetUrl(activeScene.backdrop, 1024)
      : undefined
  const portraitUrl =
    speakerCast?.portrait && hasAsset(speakerCast.portrait)
      ? assetUrl(speakerCast.portrait, 512)
      : undefined

  const resetPreview = () => {
    setSceneId(story.scenes[0]?.id ?? '')
    setLineIdx(0)
    setMeterValues(Object.fromEntries(story.meters.map((m) => [m.id, m.start])))
    setFreeMessages([])
  }

  const pickElement = (label: string) => {
    if (!pickMode || !onPickTarget) return
    onPickTarget(label)
    setPickMode(false)
  }

  const handleChoice = (nextId: string, change?: Record<string, number>) => {
    if (change) {
      setMeterValues((prev) => {
        const next = { ...prev }
        for (const [k, delta] of Object.entries(change)) {
          next[k] = (next[k] ?? 0) + delta
        }
        return next
      })
    }
    if (nextId === 'finish') {
      resetPreview()
      return
    }
    if (story.scenes.some((s) => s.id === nextId)) {
      setSceneId(nextId)
      setLineIdx(0)
    }
  }

  const options = activeScene?.after.kind === 'ask' ? activeScene.after.options : []

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink">
      {/* Compact Preview Toolbar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cream/[0.08] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-caption font-semibold text-cream/85">
            {t('v4.preview.title')}
          </span>
          <select
            aria-label={t('v4.preview.jumpScene')}
            value={activeScene?.id ?? ''}
            onChange={(e) => {
              setSceneId(e.target.value)
              setLineIdx(0)
            }}
            className="max-w-36 truncate rounded-sm bg-cream/[0.06] px-2 py-1 text-micro text-cream/80 focus:outline-none"
          >
            {story.scenes.map((sc, i) => (
              <option key={sc.id} value={sc.id} className="bg-ink text-cream">
                {i + 1}. {sc.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="inline-flex rounded-sm bg-cream/[0.05] p-0.5">
            <button
              type="button"
              aria-label={t('v4.preview.mobile')}
              onClick={() => setViewport('mobile')}
              className={`cursor-pointer rounded-tail p-1 transition-colors ${
                viewport === 'mobile'
                  ? 'bg-cream/[0.14] text-cream'
                  : 'text-cream/45 hover:text-cream'
              }`}
            >
              <IconPhoneFrame size={14} />
            </button>
            <button
              type="button"
              aria-label={t('v4.preview.desktop')}
              onClick={() => setViewport('desktop')}
              className={`cursor-pointer rounded-tail p-1 transition-colors ${
                viewport === 'desktop'
                  ? 'bg-cream/[0.14] text-cream'
                  : 'text-cream/45 hover:text-cream'
              }`}
            >
              <IconDesktopFrame size={14} />
            </button>
          </div>

          {onPickTarget && (
            <button
              type="button"
              onClick={() => setPickMode((v) => !v)}
              title={t('v4.preview.pointEditHint')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-sm px-2 py-1 text-micro font-medium transition-colors ${
                pickMode ? 'bg-marquee text-ink' : 'bg-cream/[0.06] text-cream/70 hover:text-cream'
              }`}
            >
              <IconCrosshair size={13} />
              <span className="hidden xl:inline">{t('v4.preview.pointEdit')}</span>
            </button>
          )}

          <button
            type="button"
            aria-label={t('v4.preview.reset')}
            onClick={resetPreview}
            className="cursor-pointer rounded-sm bg-cream/[0.06] p-1.5 text-cream/65 transition-colors hover:text-cream"
          >
            <IconRefresh size={13} />
          </button>
        </div>
      </div>

      {/* Interactive Preview Stage */}
      <div className="flex flex-1 items-center justify-center overflow-auto p-3">
        <div
          className={`relative flex flex-col overflow-hidden rounded-card border border-cream/[0.12] bg-ink-soft shadow-float transition-all ${
            viewport === 'mobile'
              ? 'aspect-[9/16] max-h-full w-full max-w-[320px]'
              : 'aspect-[16/10] max-h-full w-full'
          } ${pickMode ? 'ring-2 ring-marquee/80' : ''}`}
        >
          {/* Background Layer */}
          {bgUrl && viewMode !== 'chat-rp' && (
            <button
              type="button"
              disabled={!pickMode}
              onClick={() =>
                pickElement(t('v4.preview.editBackdropPrompt', { scene: activeScene?.name ?? '' }))
              }
              className={`absolute inset-0 size-full ${pickMode ? 'cursor-crosshair' : 'pointer-events-none'}`}
            >
              <img
                src={bgUrl}
                alt=""
                className={`size-full object-cover ${viewMode === 'novel' ? 'opacity-25 blur-sm' : 'opacity-75'}`}
              />
              <span className="absolute inset-0 bg-gradient-to-t from-ink via-ink/35 to-ink/20" />
            </button>
          )}

          {/* Top HUD */}
          <div className="relative z-10 flex items-center justify-between gap-2 px-3 py-2.5">
            <span className="truncate rounded-pill bg-ink/70 px-2.5 py-0.5 text-micro font-medium text-cream/90 backdrop-blur-sm">
              {activeScene?.name || story.title}
            </span>
            {showHud && (
              <div className="flex items-center gap-1.5">
                {story.meters.slice(0, 2).map((m) => (
                  <span
                    key={m.id}
                    className="rounded-pill bg-ink/75 px-2 py-0.5 text-micro text-marquee backdrop-blur-sm tabular-nums"
                  >
                    {m.label} {meterValues[m.id] ?? m.start}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Mode: Novel (Webtoon vertical scroll) or Chat-RP (Soul 1:1) */}
          {viewMode === 'novel' || viewMode === 'chat-rp' ? (
            <div className="relative z-10 flex flex-1 flex-col gap-2.5 overflow-y-auto px-3 pb-3 [scrollbar-width:thin]">
              {portraitUrl && (
                <button
                  type="button"
                  disabled={!pickMode}
                  onClick={() =>
                    pickElement(t('v4.preview.editCastPrompt', { name: speakerCast?.name ?? '' }))
                  }
                  className="mx-auto my-1 h-40 w-32 overflow-hidden rounded-md border border-cream/15 bg-ink/50"
                >
                  <img src={portraitUrl} alt="" className="size-full object-cover object-top" />
                </button>
              )}
              {lines.map((ln) => {
                const who = story.cast.find((c) => c.id === ln.who)
                return (
                  <button
                    key={`${activeScene?.id ?? 's'}-${ln.who ?? 'narrator'}-${ln.say}`}
                    type="button"
                    disabled={!pickMode}
                    onClick={() =>
                      pickElement(
                        t('v4.preview.editLinePrompt', {
                          scene: activeScene?.name ?? '',
                          line: ln.say.slice(0, 40),
                        }),
                      )
                    }
                    className={`rounded-md px-3 py-2 text-left text-caption leading-relaxed ${
                      who ? 'bg-ink/80 text-cream' : 'bg-transparent text-cream/70 italic'
                    } ${pickMode ? 'cursor-crosshair ring-1 ring-marquee/50' : ''}`}
                  >
                    {who && (
                      <span className="mb-0.5 block text-micro font-semibold text-marquee">
                        {who.name}
                      </span>
                    )}
                    {ln.say}
                  </button>
                )
              })}
              {freeMessages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-md px-3 py-2 text-caption ${
                    m.who === 'user'
                      ? 'self-end bg-marquee text-ink'
                      : 'self-start bg-cream/[0.08] text-cream'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>
          ) : (
            /* Mode: Drama (Full-screen VN) / Game-Stage */
            <div className="relative z-10 flex flex-1 flex-col justify-end p-3">
              {portraitUrl && (
                <button
                  type="button"
                  disabled={!pickMode}
                  onClick={() =>
                    pickElement(t('v4.preview.editCastPrompt', { name: speakerCast?.name ?? '' }))
                  }
                  className={`mx-auto mb-2 max-h-[56%] w-auto ${pickMode ? 'cursor-crosshair rounded-md ring-2 ring-marquee/60' : ''}`}
                >
                  <img
                    src={portraitUrl}
                    alt=""
                    className="mx-auto max-h-56 object-contain drop-shadow-lg"
                  />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (pickMode) {
                    pickElement(
                      t('v4.preview.editLinePrompt', {
                        scene: activeScene?.name ?? '',
                        line: currentLine?.say.slice(0, 40) ?? '',
                      }),
                    )
                    return
                  }
                  if (lineIdx < lines.length - 1) setLineIdx((i) => i + 1)
                }}
                className={`w-full cursor-pointer rounded-md border border-cream/[0.12] bg-ink/88 p-3 text-left backdrop-blur-md transition-colors ${
                  pickMode ? 'ring-1 ring-marquee' : 'hover:border-cream/25'
                }`}
              >
                {currentLine?.who && speakerCast && (
                  <span className="mb-1 block text-micro font-semibold text-marquee">
                    {speakerCast.name}
                  </span>
                )}
                <p className="text-caption leading-relaxed text-cream">
                  {currentLine?.say || story.tagline || t('v4.preview.emptyLine')}
                </p>
                {lineIdx < lines.length - 1 && (
                  <span className="mt-1.5 block text-right text-micro text-cream/45">
                    {lineIdx + 1}/{lines.length} →
                  </span>
                )}
              </button>
            </div>
          )}

          {/* Choices or Soul Chat Input Footer */}
          <div className="relative z-10 flex shrink-0 flex-col gap-1.5 border-t border-cream/[0.08] bg-ink/90 p-2.5 backdrop-blur-md">
            {viewMode === 'chat-rp' ? (
              <form
                className="flex gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!chatReply.trim()) return
                  const msg = chatReply.trim()
                  setChatReply('')
                  const ts = Date.now().toString(36)
                  setFreeMessages((prev) => [
                    ...prev,
                    { id: `u-${ts}`, who: 'user', text: msg },
                    {
                      id: `a-${ts}`,
                      who: 'ai',
                      text: speakerCast?.about
                        ? `${speakerCast.name}: ...`
                        : t('v4.preview.sampleReply'),
                    },
                  ])
                }}
              >
                <input
                  value={chatReply}
                  onChange={(e) => setChatReply(e.target.value)}
                  placeholder={t('v4.preview.chatPlaceholder')}
                  className="h-9 flex-1 rounded-sm bg-cream/[0.06] px-2.5 text-caption text-cream placeholder:text-cream/40 focus:outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-sm bg-marquee px-3 text-caption font-semibold text-ink"
                >
                  →
                </button>
              </form>
            ) : options.length > 0 ? (
              options.slice(0, 3).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChoice(opt.next, opt.change)}
                  className="w-full cursor-pointer rounded-sm border border-cream/[0.12] bg-cream/[0.05] px-2.5 py-1.5 text-left text-caption text-cream transition-colors hover:border-marquee/60 hover:bg-cream/[0.1]"
                >
                  {opt.label}
                </button>
              ))
            ) : activeScene?.after.kind === 'go' && activeScene.after.next !== 'finish' ? (
              <button
                type="button"
                onClick={() =>
                  handleChoice(activeScene.after.kind === 'go' ? activeScene.after.next : 'finish')
                }
                className="w-full cursor-pointer rounded-sm bg-marquee py-1.5 text-center text-caption font-semibold text-ink"
              >
                {t('v4.preview.nextScene')} →
              </button>
            ) : (
              <span className="text-center text-micro text-cream/45">
                {t('v4.preview.freeSandboxBadge')}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
