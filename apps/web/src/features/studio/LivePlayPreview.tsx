import type { CreatedStory } from '@ep/contracts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ObsidianSelect } from '../../ui/ObsidianSelect.tsx'
import {
  IconCrosshair,
  IconExpand,
  IconExternal,
  IconMonitor,
  IconRefresh,
  IconSmartphone,
  IconVolumeOff,
  IconVolumeOn,
  IconX,
} from '../../ui/StudioIcons.tsx'

type DeviceMode = 'iphone' | 'desktop'

const PREVIEW_MUTE_KEY = 'ep:studio-preview:muted:v1'

function loadPreviewMuted(): boolean {
  try {
    return window.localStorage.getItem(PREVIEW_MUTE_KEY) === '1'
  } catch {
    return false
  }
}

const DEVICE_DIMS: Record<DeviceMode, { w: number; h: number; label: string }> = {
  iphone: { w: 390, h: 844, label: 'iPhone 16 Pro · 390×844' },
  desktop: { w: 1280, h: 720, label: 'Desktop 16:9 · 1280×720' },
}

/**
 * 1:1 True WYSIWYG Live Playable Preview:
 * - Renders the REAL published player (`StoryTeller` + `SoloStage` + `SoloHud` + `SoloReader` + `SoloAnswer`)
 *   inside a pixel-locked same-origin `/studio-preview` iframe at exact native dimensions
 *   (iPhone 16 Pro `390×844` or Desktop `1280×720`) so all CSS @media queries, HUD bars, typography,
 *   stage framing, and choices match live published play 100%.
 * - Auto-scales smoothly via ResizeObserver + CSS transform without distorting layout.
 * - Includes an interactive Fullscreen Expand theater mode (100% scale Desktop/iPhone).
 */
export function LivePlayPreview({
  story,
  storyId,
  focusSceneId,
  focusBeatIndex,
  isDraggingPane = false,
  onSelectScene,
  onPickTarget,
}: {
  story: CreatedStory
  storyId?: string | undefined
  focusSceneId?: string | undefined
  focusBeatIndex?: number | undefined
  isDraggingPane?: boolean | undefined
  onSelectScene?: ((sceneId: string) => void) | undefined
  onPickTarget?: ((promptHint: string) => void) | undefined
}) {
  const { t } = useTranslation('studio')
  const [device, setDevice] = useState<DeviceMode>('iphone')
  const [pickMode, setPickMode] = useState(false)
  const [muted, setMuted] = useState<boolean>(() => loadPreviewMuted())
  const [selectedSceneId, setSelectedSceneId] = useState(focusSceneId || story.scenes[0]?.id || '')
  const [resetSeq, setResetSeq] = useState(0)
  const [expanded, setExpanded] = useState(false)

  const sceneOptions = useMemo(
    () =>
      story.scenes.map((sc, i) => ({
        value: sc.id,
        label: `${i + 1}. ${sc.name}`,
      })),
    [story.scenes],
  )

  const activeSceneId = selectedSceneId || story.scenes[0]?.id || ''

  const outgoingTargets = useMemo(() => {
    const out: Array<{ id: string; label: string }> = []
    const seen = new Set<string>()
    if (story.saga?.eventGraph.edges) {
      for (const edge of story.saga.eventGraph.edges) {
        if (edge.from !== activeSceneId || seen.has(edge.to)) continue
        const targetNode = story.saga.eventGraph.nodes.find((n) => n.id === edge.to)
        const targetScene = story.scenes.find((s) => s.id === edge.to)
        if (targetNode || targetScene) {
          seen.add(edge.to)
          out.push({ id: edge.to, label: targetNode?.title ?? targetScene?.name ?? edge.to })
        }
      }
    }
    const curScene = story.scenes.find((s) => s.id === activeSceneId)
    if (curScene) {
      if (curScene.after.kind === 'go') {
        const nextId = curScene.after.next
        if (nextId !== 'finish' && !seen.has(nextId)) {
          const nextSc = story.scenes.find((s) => s.id === nextId)
          if (nextSc) {
            seen.add(nextSc.id)
            out.push({ id: nextSc.id, label: nextSc.name })
          }
        }
      } else if (curScene.after.kind === 'ask') {
        for (const opt of curScene.after.options) {
          if (opt.next !== 'finish' && !seen.has(opt.next)) {
            const nextSc = story.scenes.find((s) => s.id === opt.next)
            if (nextSc) {
              seen.add(nextSc.id)
              out.push({ id: nextSc.id, label: nextSc.name })
            }
          }
        }
      }
    }
    return out.slice(0, 4)
  }, [story.saga, story.scenes, activeSceneId])

  const jumpToScene = (id: string) => {
    setSelectedSceneId(id)
    onSelectScene?.(id)
  }

  const toggleMuted = () => {
    setMuted((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(PREVIEW_MUTE_KEY, next ? '1' : '0')
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  useEffect(() => {
    if (focusSceneId && story.scenes.some((s) => s.id === focusSceneId)) {
      setSelectedSceneId(focusSceneId)
    }
  }, [focusSceneId, story.scenes])

  return (
    <div className="@container flex h-full min-h-0 flex-col bg-ink">
      {/* Container-Aware Device & Scene Toolbar (adapts to pane width, never squishes on narrow panes) */}
      <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-cream/[0.08] px-2.5 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="hidden truncate text-caption font-semibold text-cream/85 @min-[420px]:inline">
            {t('v4.preview.title')}
          </span>
          <div className="min-w-0 flex-1 @min-[360px]:max-w-40">
            <ObsidianSelect
              ariaLabel={t('v4.preview.jumpScene')}
              compact
              value={activeSceneId}
              options={sceneOptions}
              onChange={jumpToScene}
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="inline-flex rounded-sm bg-cream/[0.05] p-0.5">
            <button
              type="button"
              aria-label={t('v4.preview.mobile')}
              title={DEVICE_DIMS.iphone.label}
              onClick={() => setDevice('iphone')}
              className={`cursor-pointer rounded-tail p-1 transition-colors ${
                device === 'iphone'
                  ? 'bg-cream/[0.16] text-cream'
                  : 'text-cream/45 hover:text-cream'
              }`}
            >
              <IconSmartphone size={14} />
            </button>
            <button
              type="button"
              aria-label={t('v4.preview.desktop')}
              title={DEVICE_DIMS.desktop.label}
              onClick={() => setDevice('desktop')}
              className={`cursor-pointer rounded-tail p-1 transition-colors ${
                device === 'desktop'
                  ? 'bg-cream/[0.16] text-cream'
                  : 'text-cream/45 hover:text-cream'
              }`}
            >
              <IconMonitor size={14} />
            </button>
          </div>

          {onPickTarget && (
            <button
              type="button"
              onClick={() => setPickMode((v) => !v)}
              title={t('v4.preview.pointEditHint')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-sm px-1.5 py-1 text-micro font-medium transition-colors @min-[460px]:px-2 ${
                pickMode
                  ? 'bg-marquee text-ink'
                  : 'bg-cream/[0.06] text-cream/70 hover:bg-cream/[0.12] hover:text-cream'
              }`}
            >
              <IconCrosshair size={13} />
              <span className="hidden @min-[460px]:inline">{t('v4.preview.pointEdit')}</span>
            </button>
          )}

          <button
            type="button"
            aria-label={t(muted ? 'v4.preview.unmute' : 'v4.preview.mute')}
            title={t(muted ? 'v4.preview.unmute' : 'v4.preview.mute')}
            aria-pressed={muted}
            onClick={toggleMuted}
            className={`cursor-pointer rounded-sm p-1 transition-colors ${
              muted
                ? 'bg-onair/20 text-onair hover:bg-onair/30'
                : 'text-cream/60 hover:bg-cream/[0.08] hover:text-cream'
            }`}
          >
            {muted ? <IconVolumeOff size={14} /> : <IconVolumeOn size={14} />}
          </button>

          <button
            type="button"
            aria-label={t('v4.preview.expand')}
            title={t('v4.preview.expand')}
            onClick={() => setExpanded(true)}
            className="cursor-pointer rounded-sm p-1 text-cream/55 transition-colors hover:bg-cream/[0.08] hover:text-cream"
          >
            <IconExpand size={14} />
          </button>

          <button
            type="button"
            aria-label={t('v4.preview.reset')}
            title={t('v4.preview.reset')}
            onClick={() => setResetSeq((n) => n + 1)}
            className="cursor-pointer rounded-sm p-1 text-cream/55 transition-colors hover:bg-cream/[0.08] hover:text-cream"
          >
            <IconRefresh size={14} />
          </button>

          {storyId && (
            <a
              href={`/create/${encodeURIComponent(storyId)}/play`}
              target="_blank"
              rel="noreferrer"
              title={t('v6.previewTestPlayReal')}
              className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-marquee/15 px-1.5 py-1 text-micro font-medium text-marquee transition-colors hover:bg-marquee/25 @min-[520px]:px-2"
            >
              <IconExternal size={12} />
              <span className="hidden @min-[520px]:inline">{t('v6.previewTestPlayReal')}</span>
            </a>
          )}
        </div>
      </div>

      {/* Auto-Scaled Pixel-Locked Device Stage */}
      <ScaledDeviceViewport
        device={device}
        story={story}
        focusSceneId={activeSceneId}
        focusBeatIndex={focusBeatIndex}
        pickMode={pickMode}
        muted={muted}
        resetSeq={resetSeq}
        isDraggingPane={isDraggingPane}
        onPicked={(prompt) => {
          setPickMode(false)
          onPickTarget?.(prompt)
        }}
      />

      {/* Frontia-Style Outgoing Edge Jump Bar ("ดูต่อ → เหตุการณ์ถัดไป") */}
      {outgoingTargets.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-cream/[0.08] bg-ink-soft/40 px-3 py-2">
          <span className="text-micro font-semibold text-cream/45">
            {t('v6.previewContinueHeading')}
          </span>
          {outgoingTargets.map((target) => (
            <button
              key={target.id}
              type="button"
              onClick={() => jumpToScene(target.id)}
              className="max-w-44 cursor-pointer truncate rounded-pill border border-cream/[0.12] bg-ink px-2.5 py-0.5 text-micro font-medium text-cream/85 transition-colors hover:border-marquee/60 hover:text-marquee"
            >
              → {target.label}
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen Theater Expand Modal (True 100% / Full Viewport Preview) */}
      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('v4.preview.title')}
          className="fixed inset-0 z-50 flex flex-col bg-ink/95 backdrop-blur-md"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-cream/[0.1] px-5 py-3">
            <div className="flex items-center gap-3">
              <strong className="text-small font-semibold text-cream">
                {t('v4.preview.title')} · {DEVICE_DIMS[device].label}
              </strong>
              <div className="inline-flex rounded-sm bg-cream/[0.06] p-0.5">
                <button
                  type="button"
                  onClick={() => setDevice('iphone')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-tail px-2.5 py-1 text-micro font-medium ${
                    device === 'iphone' ? 'bg-cream text-ink' : 'text-cream/65 hover:text-cream'
                  }`}
                >
                  <IconSmartphone size={13} />
                  iPhone 390×844
                </button>
                <button
                  type="button"
                  onClick={() => setDevice('desktop')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-tail px-2.5 py-1 text-micro font-medium ${
                    device === 'desktop' ? 'bg-cream text-ink' : 'text-cream/65 hover:text-cream'
                  }`}
                >
                  <IconMonitor size={13} />
                  Desktop 1280×720
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={muted}
                onClick={toggleMuted}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-caption transition-colors ${
                  muted
                    ? 'bg-onair/20 text-onair hover:bg-onair/30'
                    : 'bg-cream/[0.08] text-cream hover:bg-cream/[0.14]'
                }`}
              >
                {muted ? <IconVolumeOff size={13} /> : <IconVolumeOn size={13} />}
                {t(muted ? 'v4.preview.unmute' : 'v4.preview.mute')}
              </button>
              <button
                type="button"
                onClick={() => setResetSeq((n) => n + 1)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cream/[0.08] px-3 py-1.5 text-caption text-cream hover:bg-cream/[0.14]"
              >
                <IconRefresh size={13} />
                {t('v4.preview.reset')}
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cream px-3 py-1.5 text-caption font-semibold text-ink hover:opacity-90"
              >
                <IconX size={14} />
                {t('close')}
              </button>
            </div>
          </div>
          <ScaledDeviceViewport
            device={device}
            story={story}
            focusSceneId={activeSceneId}
            focusBeatIndex={focusBeatIndex}
            pickMode={false}
            muted={muted}
            resetSeq={resetSeq}
            isDraggingPane={false}
            padding={24}
          />
        </div>
      )}
    </div>
  )
}

function ScaledDeviceViewport({
  device,
  story,
  focusSceneId,
  focusBeatIndex,
  pickMode,
  muted,
  resetSeq,
  isDraggingPane,
  padding = 16,
  onPicked,
}: {
  device: DeviceMode
  story: CreatedStory
  focusSceneId?: string | undefined
  focusBeatIndex?: number | undefined
  pickMode: boolean
  muted: boolean
  resetSeq: number
  isDraggingPane: boolean
  padding?: number
  onPicked?: ((prompt: string) => void) | undefined
}) {
  const { t } = useTranslation('studio')
  const hostRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [iframeReady, setIframeReady] = useState(false)
  const [scale, setScale] = useState(0.5)

  const dims = DEVICE_DIMS[device]
  // Outer bezel frame dimensions around the exact full-bleed logical screen
  const framePadX = device === 'iphone' ? 24 : 4
  const framePadTop = device === 'iphone' ? 12 : 36
  const framePadBottom = device === 'iphone' ? 12 : 4
  const outerW = dims.w + framePadX
  const outerH = dims.h + framePadTop + framePadBottom

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const update = () => {
      const availW = Math.max(180, el.clientWidth - padding * 2)
      const availH = Math.max(200, el.clientHeight - padding * 2 - 24)
      const nextScale = Math.min(1, availW / outerW, availH / outerH)
      setScale(Math.max(0.2, Number(nextScale.toFixed(4))))
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  }, [outerW, outerH, padding])

  const syncToIframe = useCallback(() => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    win.postMessage(
      {
        type: 'ep:preview:sync',
        story,
        focusSceneId,
        focusBeatIndex,
        pickMode,
        muted,
        frameMode: device,
        resetSeq,
      },
      window.location.origin,
    )
  }, [story, focusSceneId, focusBeatIndex, pickMode, muted, device, resetSeq])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.source !== iframeRef.current?.contentWindow) return
      const data = event.data as { type?: string; prompt?: string } | null
      if (data?.type === 'ep:preview:ready') {
        setIframeReady(true)
        syncToIframe()
      } else if (data?.type === 'ep:preview:pick' && data.prompt) {
        onPicked?.(data.prompt)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [syncToIframe, onPicked])

  useEffect(() => {
    if (!iframeReady) return
    const timer = window.setTimeout(syncToIframe, 35)
    return () => window.clearTimeout(timer)
  }, [iframeReady, syncToIframe])

  const scaledW = Math.round(outerW * scale)
  const scaledH = Math.round(outerH * scale)
  const pct = Math.round(scale * 100)

  return (
    <div
      ref={hostRef}
      className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-ink p-3"
    >
      {/* Scaled Wrapper matching exact visual footprint */}
      <div className="relative shrink-0" style={{ width: scaledW, height: scaledH }}>
        <div
          style={{
            width: outerW,
            height: outerH,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            ...(device === 'iphone' ? { borderRadius: 54 } : {}),
          }}
          className={
            device === 'iphone'
              ? 'relative flex flex-col items-center justify-center border-4 border-cream/25 bg-ink-soft shadow-stage ring-1 ring-cream/10'
              : 'relative flex flex-col overflow-hidden rounded-card border border-cream/20 bg-ink-soft shadow-stage'
          }
        >
          {/* Authentic Hardware Chrome */}
          {device === 'iphone' ? (
            <>
              {/* Titanium Side Action, Volume & Power Buttons */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-28 -left-1.5 h-7 w-1 rounded-l-sm bg-cream/25"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-40 -left-1.5 h-12 w-1 rounded-l-sm bg-cream/25"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-56 -left-1.5 h-12 w-1 rounded-l-sm bg-cream/25"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-44 -right-1.5 h-16 w-1 rounded-r-sm bg-cream/25"
              />
              {/* Inner iPhone Screen: Full-Bleed Edge-to-Edge 390×844 (NO opaque black top strip!) */}
              <div
                style={{ width: dims.w, height: dims.h, borderRadius: 44 }}
                className="relative overflow-hidden bg-ink ring-1 ring-cream/10"
              >
                <iframe
                  ref={iframeRef}
                  title={DEVICE_DIMS.iphone.label}
                  src="/studio-preview"
                  style={{ width: dims.w, height: dims.h }}
                  className={`block border-0 bg-ink ${isDraggingPane ? 'pointer-events-none' : ''}`}
                />

                {/* Floating Translucent iOS Status Bar + Dynamic Island directly over full-bleed stage */}
                <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex h-12 items-center justify-between bg-gradient-to-b from-ink/55 via-ink/20 to-transparent px-7 pt-1 text-micro font-semibold text-cream">
                  <span className="tabular-nums drop-shadow">9:41</span>
                  <span className="flex h-7 w-[114px] items-center justify-end rounded-pill bg-ink pr-2.5 ring-1 ring-cream/10">
                    <span className="size-2.5 rounded-pill bg-ink-soft ring-1 ring-cream/15" />
                  </span>
                  <span className="flex items-center gap-1.5 drop-shadow">
                    <svg
                      aria-hidden="true"
                      width="14"
                      height="10"
                      viewBox="0 0 14 10"
                      fill="currentColor"
                    >
                      <rect x="0" y="6" width="2.2" height="4" rx="0.6" />
                      <rect x="3.5" y="4" width="2.2" height="6" rx="0.6" />
                      <rect x="7" y="2" width="2.2" height="8" rx="0.6" />
                      <rect x="10.5" y="0" width="2.2" height="10" rx="0.6" />
                    </svg>
                    <svg aria-hidden="true" width="18" height="10" viewBox="0 0 18 10" fill="none">
                      <rect
                        x="0.7"
                        y="1"
                        width="14"
                        height="8"
                        rx="2"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      <rect x="2.2" y="2.5" width="10.5" height="5" rx="1" fill="currentColor" />
                      <rect x="15.5" y="3.5" width="1.6" height="3" rx="0.5" fill="currentColor" />
                    </svg>
                  </span>
                </div>

                {/* iOS Home Indicator */}
                <div className="pointer-events-none absolute inset-x-0 bottom-2 z-40 flex justify-center">
                  <span className="h-1 w-32 rounded-pill bg-cream/70 drop-shadow" />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Realistic macOS Browser Bar */}
              <div className="flex h-9 shrink-0 items-center justify-between border-b border-cream/[0.08] bg-ink-soft px-3">
                <div className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-pill bg-onair/70" />
                  <span className="size-2.5 rounded-pill bg-marquee/70" />
                  <span className="size-2.5 rounded-pill bg-saved/70" />
                </div>
                <span className="rounded-sm bg-ink/80 px-4 py-0.5 font-mono text-micro text-cream/55">
                  excuse-podium / preview (1280×720)
                </span>
                <span className="w-10" />
              </div>
              <iframe
                ref={iframeRef}
                title={DEVICE_DIMS.desktop.label}
                src="/studio-preview"
                style={{ width: dims.w, height: dims.h }}
                className={`block border-0 bg-ink ${isDraggingPane ? 'pointer-events-none' : ''}`}
              />
            </>
          )}
        </div>
      </div>

      {/* Single-line Container-Aware Scale Footer */}
      <div className="mt-2 flex max-w-full shrink-0 items-center justify-center gap-1.5 overflow-hidden text-micro text-cream/45 tabular-nums">
        <span className="truncate">{dims.label}</span>
        <span>·</span>
        <span className="shrink-0">{pct}%</span>
        <span className="hidden @min-[360px]:inline">·</span>
        <span className="hidden truncate @min-[360px]:inline">
          {t('v4.preview.freeSandboxBadge')}
        </span>
      </div>
    </div>
  )
}
