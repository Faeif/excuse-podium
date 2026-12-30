import { assetUrl, hasAsset } from '@ep/assets'
import {
  type FrameClipItem,
  type ResolvedSagaFrame,
  SAGA_LIMITS,
  SAGA_MODEL_DISPLAY,
  SAGA_MODEL_TIERS,
  type SagaModelTier,
  type SagaPersona,
} from '@ep/contracts'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { IconPause, IconPlay, IconX } from '../../ui/ExploreIcons.tsx'
import { Button } from '../../ui/index.ts'
import { type PublicSagaSpec, publishFrameClip } from './sagaApi.ts'

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-3 backdrop-blur-md sm:p-5"
    >
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative z-10 flex max-h-[88dvh] w-full max-w-3xl flex-col gap-4 overflow-hidden rounded-card border-2 border-cream/20 bg-ink-soft shadow-offset-onair">
        <header className="flex items-start justify-between gap-3 border-b border-cream/10 px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-title font-black text-cream">{title}</h2>
            {subtitle && <p className="mt-0.5 text-caption text-cream-dim">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-pill border border-cream/15 bg-ink text-cream-dim hover:border-marquee hover:text-cream"
          >
            <IconX size={16} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 pb-5 [scrollbar-width:thin]">{children}</div>
      </div>
    </div>
  )
}

/** Interactive 60-Node Event-Graph DAG Modal ("เหตุการณ์ X/60"). */
export function EventGraphModal({
  saga,
  unlockedNodes,
  currentNodeId,
  onClose,
}: {
  saga: PublicSagaSpec
  unlockedNodes: readonly string[]
  currentNodeId: string
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  const unlocked = useMemo(() => new Set(unlockedNodes), [unlockedNodes])

  const groups = useMemo(() => {
    const byGroup = new Map<string, typeof saga.eventGraph.nodes>()
    for (const node of saga.eventGraph.nodes) {
      const key =
        node.kind === 'side' ? 'side' : node.kind === 'ending' ? 'ending' : String(node.act)
      const list = byGroup.get(key) ?? []
      list.push(node)
      byGroup.set(key, list)
    }
    const order = ['0', '1', '2', '3', '4', '5', 'side', 'ending']
    return order
      .map((key) => ({ key, nodes: byGroup.get(key) ?? [] }))
      .filter((g) => g.nodes.length > 0)
  }, [saga.eventGraph.nodes])

  return (
    <ModalShell
      title={t('saga.eventGraphTitle')}
      subtitle={t('saga.eventGraphHint', {
        unlocked: unlocked.size,
        total: saga.eventGraph.nodes.length,
      })}
      onClose={onClose}
    >
      <div className="flex flex-col gap-5 pt-2">
        {groups.map(({ key, nodes }) => {
          const groupUnlocked = nodes.filter((n) => unlocked.has(n.id)).length
          return (
            <section key={key} className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between border-b border-cream/10 pb-1">
                <h3 className="font-display text-label font-black text-marquee">
                  {t(`saga.acts.${key as '0' | '1' | '2' | '3' | '4' | '5' | 'side' | 'ending'}`)}
                </h3>
                <span className="font-mono text-micro text-cream-dim tabular-nums">
                  {groupUnlocked}/{nodes.length}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {nodes.map((node, idx) => {
                  const isOpen = unlocked.has(node.id)
                  const isCurrent = node.id === currentNodeId
                  const outgoingCount = saga.eventGraph.edges.filter(
                    (e) => e.from === node.id,
                  ).length
                  return (
                    <div
                      key={node.id}
                      className={`relative flex flex-col justify-between gap-1 rounded-xl border p-2.5 transition-colors ${
                        isCurrent
                          ? 'border-marquee bg-marquee/15 shadow-float'
                          : isOpen
                            ? 'border-saved/45 bg-ink/80'
                            : 'border-cream/10 bg-ink/40 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-micro font-bold text-cream-dim tabular-nums">
                          #{String(idx + 1).padStart(2, '0')}
                        </span>
                        {isCurrent ? (
                          <span className="size-2 animate-pulse rounded-pill bg-marquee" />
                        ) : isOpen ? (
                          <span className="size-2 rounded-pill bg-saved" />
                        ) : null}
                      </div>
                      <p className="line-clamp-2 font-display text-caption font-bold text-cream">
                        {isOpen || node.kind === 'prologue' ? node.title : t('saga.lockedNode')}
                      </p>
                      {isOpen && node.summary && (
                        <p className="line-clamp-2 text-micro text-cream-dim">{node.summary}</p>
                      )}
                      {outgoingCount > 0 && (
                        <span className="text-micro text-cream-dim/70 tabular-nums">
                          → {outgoingCount}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </ModalShell>
  )
}

/** Collectible Media Gallery Modal ("มีเดีย X/Y"). */
export function MediaGalleryModal({
  saga,
  unlockedAssetIds,
  onClose,
}: {
  saga: PublicSagaSpec
  unlockedAssetIds: readonly string[]
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  const [tab, setTab] = useState<'all' | 'character' | 'situation' | 'backdrop'>('all')
  const unlocked = useMemo(() => new Set(unlockedAssetIds), [unlockedAssetIds])

  const catalog = useMemo(() => {
    const items: Array<{
      assetId: string
      category: 'character' | 'situation' | 'backdrop'
      label: string
    }> = []
    const seen = new Set<string>()
    for (const cg of saga.eventCgs) {
      if (seen.has(cg.assetId)) continue
      seen.add(cg.assetId)
      items.push({ assetId: cg.assetId, category: 'situation', label: cg.caption })
    }
    for (const c of Object.values(saga.castVoices)) {
      for (const [expr, aid] of Object.entries(c.expressionAssets)) {
        if (seen.has(aid)) continue
        seen.add(aid)
        items.push({ assetId: aid, category: 'character', label: `${c.name} · ${expr}` })
      }
    }
    for (const node of saga.eventGraph.nodes) {
      if (seen.has(node.defaultBackdrop)) continue
      seen.add(node.defaultBackdrop)
      items.push({ assetId: node.defaultBackdrop, category: 'backdrop', label: node.title })
    }
    return items
  }, [saga])

  const filtered = tab === 'all' ? catalog : catalog.filter((i) => i.category === tab)

  return (
    <ModalShell
      title={`${t('saga.mediaGalleryTitle')} (${unlocked.size}/${catalog.length})`}
      onClose={onClose}
    >
      <div className="mb-4 flex flex-wrap gap-1.5 pt-2">
        {(['all', 'situation', 'character', 'backdrop'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`cursor-pointer rounded-pill px-3 py-1.5 font-display text-caption font-bold transition-colors ${
              tab === k
                ? 'bg-marquee text-ink'
                : 'border border-cream/15 bg-ink text-cream-dim hover:text-cream'
            }`}
          >
            {t(`saga.mediaTabs.${k}`)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {filtered.map((item) => {
          const isOpen = unlocked.has(item.assetId)
          const src = hasAsset(item.assetId) ? assetUrl(item.assetId, 512) : undefined
          return (
            <div
              key={item.assetId}
              className="relative overflow-hidden rounded-xl border border-cream/15 bg-ink"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-ink-soft">
                {src && (
                  <img
                    src={src}
                    alt={isOpen ? item.label : t('saga.lockedNode')}
                    loading="lazy"
                    className={`size-full transition-all ${
                      item.category === 'character' ? 'object-contain object-top' : 'object-cover'
                    } ${isOpen ? '' : 'scale-105 opacity-25 blur-md grayscale'}`}
                  />
                )}
                {!isOpen && (
                  <span className="absolute inset-0 flex items-center justify-center font-display text-caption font-black text-cream/80">
                    {t('saga.lockedNode')}
                  </span>
                )}
              </div>
              <p className="truncate px-2.5 py-2 text-micro font-bold text-cream-dim">
                {isOpen ? item.label : t('saga.lockedNode')}
              </p>
            </div>
          )
        })}
      </div>
    </ModalShell>
  )
}

/** Protagonist Persona & Pinned Memory Note Editor. */
export function PersonaModal({
  initialPersona,
  initialMemoryNote,
  onSave,
  onClose,
}: {
  initialPersona: SagaPersona
  initialMemoryNote: string
  onSave: (persona: SagaPersona, memoryNote: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  const [name, setName] = useState(initialPersona.name)
  const [role, setRole] = useState(initialPersona.role ?? '')
  const [memoryNote, setMemoryNote] = useState(initialMemoryNote)

  return (
    <ModalShell title={t('saga.personaTitle')} onClose={onClose}>
      <form
        className="flex flex-col gap-4 pt-2"
        onSubmit={(e) => {
          e.preventDefault()
          const trimmed = name.trim() || initialPersona.name
          onSave(
            {
              name: trimmed.slice(0, 36),
              ...(role.trim() && { role: role.trim().slice(0, 120) }),
              ...(initialPersona.portrait && { portrait: initialPersona.portrait }),
            },
            memoryNote.trim().slice(0, SAGA_LIMITS.memoryNote),
          )
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="font-display text-caption font-bold text-cream-dim">
            {t('saga.personaName')}
          </span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={36}
            className="min-h-11 rounded-xl border border-cream/20 bg-ink px-3.5 text-body text-cream focus-visible:border-marquee focus-visible:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-display text-caption font-bold text-cream-dim">
            {t('saga.personaRole')}
          </span>
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            maxLength={120}
            className="min-h-11 rounded-xl border border-cream/20 bg-ink px-3.5 text-body text-cream focus-visible:border-marquee focus-visible:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-display text-caption font-bold text-cream-dim">
            {t('saga.memoryNote')}
          </span>
          <textarea
            rows={4}
            value={memoryNote}
            onChange={(e) => setMemoryNote(e.target.value)}
            maxLength={SAGA_LIMITS.memoryNote}
            placeholder={t('saga.memoryNotePlaceholder')}
            className="rounded-xl border border-cream/20 bg-ink p-3 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
          />
        </label>
        <Button type="submit" variant="primary" className="w-full">
          {t('saga.savePersona')}
        </Button>
      </form>
    </ModalShell>
  )
}

/** Multi-Tier AI Director Selector (Spark / Aurora / Stella). */
export function ModelTierModal({
  currentTier,
  onSelect,
  onClose,
}: {
  currentTier: SagaModelTier
  onSelect: (tier: SagaModelTier) => void
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  return (
    <ModalShell title={t('saga.modelTitle')} onClose={onClose}>
      <div className="flex flex-col gap-2.5 pt-2">
        {SAGA_MODEL_TIERS.map((tier) => {
          const active = tier === currentTier
          const meta = SAGA_MODEL_DISPLAY[tier]
          return (
            <button
              key={tier}
              type="button"
              onClick={() => {
                onSelect(tier)
                onClose()
              }}
              className={`flex cursor-pointer flex-col gap-1.5 rounded-xl border-2 p-4 text-left transition-colors ${
                active
                  ? 'border-marquee bg-marquee/15'
                  : 'border-cream/15 bg-ink hover:border-cream/40'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-cream/20 bg-ink-soft px-2 py-0.5 font-mono text-micro font-bold text-cream-dim">
                    {meta.provider}
                  </span>
                  <strong className="font-display text-lead font-black text-cream">
                    {t(`saga.tiers.${tier}.name`)}
                  </strong>
                  {meta.recommended && (
                    <span className="rounded-pill bg-saved/20 px-2 py-0.5 font-display text-micro font-black text-saved">
                      {t('saga.recommended')}
                    </span>
                  )}
                </div>
                <span className="rounded-pill bg-marquee px-2.5 py-0.5 font-display text-micro font-black text-ink">
                  {t(`saga.tiers.${tier}.cost`)}
                </span>
              </div>
              <p className="font-novel text-caption text-cream-dim">
                {t(`saga.tiers.${tier}.desc`)}
              </p>
            </button>
          )
        })}
      </div>
    </ModalShell>
  )
}

/** Pro Visual Clip Studio Modal: Embedded Mini-Stage Player + Frame Filmstrip + Cover Picker. */
export function MakeClipModal({
  sessionId,
  frames,
  currentFrameIndex,
  onPublished,
  onClose,
}: {
  sessionId: string
  frames: readonly ResolvedSagaFrame[]
  currentFrameIndex: number
  onPublished: (clip: FrameClipItem) => void
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  const maxFrame = frames.at(-1)?.frameIndex ?? 1
  const defaultEnd = Math.min(maxFrame, Math.max(SAGA_LIMITS.clipMinFrames, currentFrameIndex))
  const defaultStart = Math.max(1, defaultEnd - 9)
  const [startFrame, setStartFrame] = useState(defaultStart)
  const [endFrame, setEndFrame] = useState(defaultEnd)
  const [coverOffset, setCoverOffset] = useState(0)
  const [previewIdx, setPreviewIdx] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const clipFrames = useMemo(
    () => frames.filter((f) => f.frameIndex >= startFrame && f.frameIndex <= endFrame),
    [frames, startFrame, endFrame],
  )
  const selectedCount = clipFrames.length
  const safePreviewIdx = clipFrames.length > 0 ? previewIdx % clipFrames.length : 0
  const previewFrame = clipFrames[safePreviewIdx] ?? clipFrames[0]
  const safeCoverIdx = Math.min(Math.max(0, coverOffset), Math.max(0, clipFrames.length - 1))

  useEffect(() => {
    if (!playing || clipFrames.length <= 1) return
    const timer = window.setInterval(() => {
      setPreviewIdx((i) => (i + 1) % clipFrames.length)
    }, 2100)
    return () => window.clearInterval(timer)
  }, [playing, clipFrames.length])

  const valid =
    selectedCount >= SAGA_LIMITS.clipMinFrames &&
    selectedCount <= SAGA_LIMITS.clipMaxFrames &&
    title.trim().length > 0

  function applyRange(nextStart: number, nextEnd: number) {
    const s = Math.max(1, Math.min(maxFrame, nextStart))
    const e = Math.max(s, Math.min(maxFrame, nextEnd))
    setStartFrame(s)
    setEndFrame(e)
    setPreviewIdx(0)
    setCoverOffset(0)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid || saving) return
    setSaving(true)
    setFailed(false)
    const clip = await publishFrameClip({
      sessionId,
      startFrame,
      endFrame,
      title: title.trim().slice(0, 60),
      caption: caption.trim().slice(0, 500),
      coverFrameIndex: safeCoverIdx,
      isPublic: true,
    })
    setSaving(false)
    if (!clip) {
      setFailed(true)
      return
    }
    onPublished(clip)
    onClose()
  }

  return (
    <ModalShell title={t('saga.clipTitle')} subtitle={t('saga.clipHint')} onClose={onClose}>
      <form className="flex flex-col gap-4 pt-2" onSubmit={(e) => void submit(e)}>
        <div className="grid gap-4 md:grid-cols-[13.5rem_1fr]">
          {/* Embedded Mini-Stage Live Preview Player */}
          <div className="flex flex-col gap-2">
            <div className="relative mx-auto aspect-[9/14] w-52 overflow-hidden rounded-card border-2 border-cream/20 bg-ink shadow-float">
              {previewFrame?.media.cgUrl ? (
                <img
                  src={previewFrame.media.cgUrl}
                  alt=""
                  className="absolute inset-0 size-full object-cover"
                />
              ) : (
                <>
                  {previewFrame?.media.backdropUrl && (
                    <img
                      src={previewFrame.media.backdropUrl}
                      alt=""
                      className="absolute inset-0 size-full object-cover"
                    />
                  )}
                  {previewFrame?.media.speakerUrl && (
                    <img
                      src={previewFrame.media.speakerUrl}
                      alt=""
                      className="absolute bottom-0 left-1/2 h-[72%] -translate-x-1/2 object-contain object-bottom"
                    />
                  )}
                </>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-ink/50" />
              <div className="relative z-10 flex gap-0.5 p-2">
                {clipFrames.slice(0, 24).map((f, i) => (
                  <span
                    key={f.frameIndex}
                    className={`h-0.5 flex-1 rounded-pill ${
                      i <= safePreviewIdx ? 'bg-marquee' : 'bg-cream/25'
                    }`}
                  />
                ))}
              </div>
              <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-1 p-3">
                {previewFrame?.beat.speakerName && (
                  <span className="w-fit rounded-pill bg-ink/80 px-2 py-0.5 font-display text-micro font-black text-marquee">
                    {previewFrame.beat.speakerName}
                  </span>
                )}
                <p className="line-clamp-3 font-novel text-micro leading-snug text-cream">
                  {previewFrame ? keepThaiWords(previewFrame.beat.text) : ''}
                </p>
                <span className="self-end font-mono text-micro tracking-[0.2em] text-cream/20 uppercase select-none">
                  EXCUSE PODIUM
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-pill border border-cream/20 bg-ink px-2.5 py-1 font-display text-micro font-bold text-cream hover:border-marquee"
              >
                {playing ? <IconPause size={12} /> : <IconPlay size={12} />}
                {playing ? t('saga.clipPause') : t('saga.clipPlay')}
              </button>
              <button
                type="button"
                onClick={() => setCoverOffset(safePreviewIdx)}
                className={`cursor-pointer rounded-pill border px-2.5 py-1 font-display text-micro font-bold ${
                  safeCoverIdx === safePreviewIdx
                    ? 'border-marquee bg-marquee text-ink'
                    : 'border-cream/20 bg-ink text-cream-dim hover:border-marquee hover:text-cream'
                }`}
              >
                {t('saga.clipSetCover')}
              </button>
            </div>
          </div>

          {/* Right: Quick Presets, Range, Title & Caption */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyRange(Math.max(1, maxFrame - 9), maxFrame)}
                className="cursor-pointer rounded-pill border border-cream/20 bg-ink px-2.5 py-1 font-display text-micro font-bold text-cream-dim hover:border-marquee hover:text-cream"
              >
                {t('saga.clipPresetLast10')}
              </button>
              <button
                type="button"
                onClick={() => applyRange(Math.max(1, maxFrame - 19), maxFrame)}
                className="cursor-pointer rounded-pill border border-cream/20 bg-ink px-2.5 py-1 font-display text-micro font-bold text-cream-dim hover:border-marquee hover:text-cream"
              >
                {t('saga.clipPresetLast20')}
              </button>
              <button
                type="button"
                onClick={() =>
                  applyRange(
                    Math.max(1, currentFrameIndex - 4),
                    Math.min(maxFrame, currentFrameIndex + 5),
                  )
                }
                className="cursor-pointer rounded-pill border border-cream/20 bg-ink px-2.5 py-1 font-display text-micro font-bold text-cream-dim hover:border-marquee hover:text-cream"
              >
                {t('saga.clipPresetCurrent')}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-micro font-bold text-cream-dim">{t('saga.clipStart')}</span>
                <input
                  type="number"
                  min={1}
                  max={maxFrame}
                  value={startFrame}
                  onChange={(e) => applyRange(Number(e.target.value), endFrame)}
                  className="min-h-10 rounded-xl border border-cream/20 bg-ink px-3 font-mono text-small text-cream"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-micro font-bold text-cream-dim">{t('saga.clipEnd')}</span>
                <input
                  type="number"
                  min={1}
                  max={maxFrame}
                  value={endFrame}
                  onChange={(e) => applyRange(startFrame, Number(e.target.value))}
                  className="min-h-10 rounded-xl border border-cream/20 bg-ink px-3 font-mono text-small text-cream"
                />
              </label>
            </div>

            <p className="text-caption font-bold text-marquee tabular-nums">
              {t('saga.clipFramesCount', { count: selectedCount })}
            </p>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              placeholder={t('saga.clipNamePlaceholder')}
              className="min-h-11 rounded-xl border border-cream/20 bg-ink px-3.5 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
            />
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={500}
              placeholder={t('saga.clipCaptionPlaceholder')}
              className="rounded-xl border border-cream/20 bg-ink p-3 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
            />
          </div>
        </div>

        {/* Visual Frame Filmstrip Picker */}
        <div className="flex gap-2 overflow-x-auto rounded-xl border border-cream/10 bg-ink/80 p-2 [scrollbar-width:thin]">
          {frames.slice(-40).map((f) => {
            const inRange = f.frameIndex >= startFrame && f.frameIndex <= endFrame
            const rangeOffset = f.frameIndex - startFrame
            const isCover = inRange && rangeOffset === safeCoverIdx
            const thumb = f.media.cgUrl ?? f.media.backdropUrl
            return (
              <button
                key={f.frameIndex}
                type="button"
                onClick={() => {
                  if (inRange) {
                    setPreviewIdx(Math.max(0, rangeOffset))
                    setPlaying(false)
                  } else if (f.frameIndex < startFrame) {
                    applyRange(f.frameIndex, endFrame)
                  } else {
                    applyRange(startFrame, f.frameIndex)
                  }
                }}
                className={`relative h-20 w-14 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-all ${
                  isCover
                    ? 'border-saved ring-2 ring-saved/40'
                    : inRange
                      ? 'border-marquee'
                      : 'border-cream/15 opacity-55 hover:opacity-90'
                }`}
              >
                {thumb && <img src={thumb} alt="" className="size-full object-cover" />}
                <span className="absolute right-0.5 bottom-0.5 rounded bg-ink/85 px-1 font-mono text-micro font-bold text-cream">
                  {f.frameIndex}
                </span>
                {isCover && (
                  <span className="absolute top-0.5 left-0.5 rounded bg-saved px-1 font-display text-micro font-black text-ink">
                    {t('saga.clipCoverBadge')}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {failed && <p className="text-caption font-bold text-onair">{t('saga.clipNeedSignIn')}</p>}
        <Button type="submit" variant="primary" disabled={!valid || saving} className="w-full">
          {t('saga.clipPublish')}
        </Button>
      </form>
    </ModalShell>
  )
}

/** Hook-First Guest Sign-In Gate Modal (triggered after scripted opening before live AI turn). */
export function SignInToContinueModal({
  onSignIn,
  onClose,
}: {
  onSignIn: () => void
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  return (
    <ModalShell title={t('saga.signInGateTitle')} onClose={onClose}>
      <div className="flex flex-col gap-4 pt-2">
        <p className="font-novel text-body leading-relaxed text-cream-dim">
          {t('saga.signInGateBody')}
        </p>
        <Button variant="primary" size="lg" className="w-full" onClick={onSignIn}>
          {t('saga.signInGateCta')}
        </Button>
      </div>
    </ModalShell>
  )
}

/** FronTia-style Out-of-Coins Sheet reusing CoinShopModal + Daily Check-in + Fast GPT fallback. */
export function OutOfCoinsModal({
  canClaimDaily,
  isClaimingDaily,
  currentTier,
  onOpenShop,
  onClaimDaily,
  onSwitchFast,
  onClose,
}: {
  canClaimDaily: boolean
  isClaimingDaily: boolean
  currentTier: SagaModelTier
  onOpenShop: () => void
  onClaimDaily: () => void
  onSwitchFast: () => void
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  return (
    <ModalShell title={t('saga.outOfCoinsTitle')} onClose={onClose}>
      <div className="flex flex-col gap-3 pt-2">
        <p className="font-novel text-body leading-relaxed text-cream-dim">
          {t('saga.outOfCoinsBody')}
        </p>
        <Button variant="primary" size="lg" className="w-full" onClick={onOpenShop}>
          {t('saga.outOfCoinsTopup')}
        </Button>
        {canClaimDaily && (
          <Button
            variant="secondary"
            size="lg"
            disabled={isClaimingDaily}
            className="w-full"
            onClick={onClaimDaily}
          >
            {t('saga.outOfCoinsClaimDaily')}
          </Button>
        )}
        {currentTier !== 'spark' && (
          <Button variant="ghost" size="lg" className="w-full" onClick={onSwitchFast}>
            {t('saga.outOfCoinsSwitchFast')}
          </Button>
        )}
      </div>
    </ModalShell>
  )
}
