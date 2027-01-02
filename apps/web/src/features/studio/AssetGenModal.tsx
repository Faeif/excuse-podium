import { assetUrl, hasAsset } from '@ep/assets'
import {
  type CreatedStory,
  drawCoins,
  type MatrixEmotionId,
  ownAsset,
  type PictureKind,
} from '@ep/contracts'
import { type ClipboardEvent, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MakerLogo } from '../../ui/Logo.tsx'
import { makerOf } from '../../ui/makers.ts'
import {
  IconCoin,
  IconPalette,
  IconPlus,
  IconSparkles,
  IconUpload,
  IconWand,
  IconX,
} from '../../ui/StudioIcons.tsx'
import { analyzeReferenceFile, bulkUploadCreatorAssets } from '../create/buildApi.ts'
import { placeOrder, useDrawModels } from '../library/useDrawing.ts'

export interface AssetGenTarget {
  kind: PictureKind
  slotLabel: string
  defaultName: string
  defaultWish: string
  initialRefs: string[]
  /** Initial tab when opened from Upload-first flows. */
  initialTab?: 'ai' | 'upload' | undefined
  /** Existing image in this slot (enables Clear Slot button). */
  existingAssetId?: string | undefined
  /** When generating for an existing character outfit × emotion cell. */
  castId?: string | undefined
  outfitKey?: string | undefined
  emotion?: MatrixEmotionId | undefined
  /** Bucket destination when kind === 'place'. */
  bucket?: 'backdrop' | 'situation_cg' | 'cover' | undefined
}

function resolveThumb(assetId: string | undefined): string | undefined {
  if (!assetId) return undefined
  if (assetId.startsWith('cas.') || assetId.startsWith('/api/')) {
    return assetId.startsWith('/') ? assetId : `/api/assets/${assetId}`
  }
  if (hasAsset(assetId)) return assetUrl(assetId, 512)
  return undefined
}

/**
 * Purist / Frontia-style Reference-Locked Image Studio Modal directly inside Studio:
 * - Tab 1: Generate with AI using up to 4 Reference Anchors (locks character face & Style Bible)
 *          via real `/api/library/draw` models & transparent coin pricing.
 * - Tab 2: Direct file upload / Ctrl+V drop into this exact Matrix cell or Media slot.
 * - Tab 3: Switch directly to the 535-item Free Curated Library.
 */
export function AssetGenModal({
  story,
  target,
  onApplyAsset,
  onSavePrompt,
  onClearAsset,
  onOpenFreeLibrary,
  onClose,
}: {
  story: CreatedStory
  target: AssetGenTarget
  onApplyAsset: (assetId: string, label: string) => void
  onSavePrompt?: ((promptText: string) => void) | undefined
  onClearAsset?: (() => void) | undefined
  onOpenFreeLibrary: () => void
  onClose: () => void
}) {
  const { t } = useTranslation('studio')
  const drawCatalog = useDrawModels()
  const models = Array.isArray(drawCatalog) ? drawCatalog : []
  const [tab, setTab] = useState<'ai' | 'upload'>(target.initialTab ?? 'ai')
  const [selectedModel, setSelectedModel] = useState<string>('')
  const [name, setName] = useState(target.defaultName)
  const [wish, setWish] = useState(target.defaultWish)
  const emotionChips = useMemo(() => {
    if (!target.emotion) return [] as string[]
    const raw = t(`v7.cast.chips.${target.emotion}`, { returnObjects: true })
    return Array.isArray(raw) ? raw.map(String).filter(Boolean) : []
  }, [target.emotion, t])
  const [refs, setRefs] = useState<Array<{ id: string; preview: string }>>(() =>
    target.initialRefs
      .slice(0, 4)
      .map((id) => ({ id, preview: resolveThumb(id) ?? '' }))
      .filter((r) => Boolean(r.id)),
  )
  const [busy, setBusy] = useState(false)
  const [errMsg, setErrMsg] = useState<string | null>(null)
  const refInput = useRef<HTMLInputElement>(null)
  const uploadInput = useRef<HTMLInputElement>(null)

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModel) ?? models[0],
    [models, selectedModel],
  )
  const validDrawRefCount = refs.filter((r) => !r.id.startsWith('cas.')).length
  const coinCost = activeModel
    ? drawCoins(activeModel, target.kind, validDrawRefCount)
    : drawCatalog === 'loading'
      ? null
      : 15

  const addRefFile = async (file: File | undefined) => {
    if (!file?.type.startsWith('image/')) return
    const localPreview = URL.createObjectURL(file)
    setBusy(true)
    setErrMsg(null)
    try {
      const analyzed = await analyzeReferenceFile(file)
      setRefs((prev) => [
        ...prev.filter((r) => r.id !== analyzed.assetId).slice(-3),
        { id: analyzed.assetId, preview: localPreview },
      ])
    } catch {
      setErrMsg(t('v4.launcher.refError'))
    } finally {
      setBusy(false)
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
    if (file) {
      e.preventDefault()
      void addRefFile(file)
    }
  }

  const handleGenerate = async () => {
    if (!wish.trim() || !activeModel) return
    setBusy(true)
    setErrMsg(null)
    try {
      // Only pass draw-eligible asset refs (own.* or built-in manifest assets) into `/api/library/draw`
      const validDrawRefs = refs
        .map((r) => r.id)
        .filter((id) => !id.startsWith('cas.'))
        .slice(0, 4)

      const styleNote = story.styleBible?.visualDna
        ? `Style: ${story.styleBible.visualDna.artStyle}, ${story.styleBible.visualDna.lighting}. `
        : ''
      const finalWish = `${styleNote}${wish.trim()}`.slice(0, 395)

      const outcome = await placeOrder(
        'draw',
        {
          what: 'new',
          kind: target.kind,
          name: (name.trim() || target.defaultName).slice(0, 40),
          wish: finalWish,
          model: activeModel.id,
          refs: validDrawRefs,
        },
        crypto.randomUUID(),
      )

      if (typeof outcome === 'string') {
        setErrMsg(
          outcome === 'no-coins'
            ? t('v4.launcher.needCoins', { coins: coinCost ?? 15 })
            : t('v4.assetGen.drawFailed'),
        )
        return
      }
      const assetId = ownAsset(outcome.id, target.kind)
      onSavePrompt?.(wish.trim())
      onApplyAsset(assetId, name.trim() || target.defaultName)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const handleDirectUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setBusy(true)
    setErrMsg(null)
    try {
      const uploaded = await bulkUploadCreatorAssets(Array.from(files).slice(0, 1), 'post-image')
      const first = uploaded[0]
      if (!first) {
        setErrMsg(t('v4.launcher.refError'))
        return
      }
      onApplyAsset(first.assetId, first.name.replace(/\.[^.]+$/, '') || target.defaultName)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('v4.assetGen.heading')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-panel border border-cream/15 bg-ink-soft shadow-stage">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-cream/[0.08] px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-small font-semibold text-cream">
              {t('v4.assetGen.heading')} · {target.slotLabel}
            </h3>
            <p className="truncate text-micro text-cream/55">{t('v4.assetGen.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="cursor-pointer rounded-sm p-1.5 text-cream/60 hover:bg-cream/[0.08] hover:text-cream"
          >
            <IconX size={16} />
          </button>
        </div>

        {/* 3 Mode Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream/[0.08] px-5 py-2.5">
          <div className="inline-flex rounded-md bg-cream/[0.05] p-0.5">
            <button
              type="button"
              onClick={() => setTab('ai')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-3 py-1 text-caption font-medium ${
                tab === 'ai' ? 'bg-cream text-ink' : 'text-cream/65 hover:text-cream'
              }`}
            >
              <IconWand size={13} />
              {t('v4.assetGen.tabAi')}
            </button>
            <button
              type="button"
              onClick={() => setTab('upload')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-3 py-1 text-caption font-medium ${
                tab === 'upload' ? 'bg-cream text-ink' : 'text-cream/65 hover:text-cream'
              }`}
            >
              <IconUpload size={13} />
              {t('v4.assetGen.tabUpload')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenFreeLibrary()
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cream/[0.06] px-2.5 py-1 text-caption text-cream/85 hover:bg-cream/[0.12]"
          >
            <IconPalette size={13} />
            {t('v4.assetGen.tabFree')}
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5 [scrollbar-width:thin]">
          {tab === 'ai' ? (
            <>
              {/* Reference Anchors Row (Purist-style Ref Locking) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-caption font-medium text-cream/80">
                    {t('v4.assetGen.refsLabel')} ({refs.length}/4)
                  </span>
                  <button
                    type="button"
                    onClick={() => refInput.current?.click()}
                    disabled={busy || refs.length >= 4}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-cream/[0.06] px-2.5 py-1 text-micro text-cream/80 hover:bg-cream/[0.12] disabled:opacity-40"
                  >
                    <IconPlus size={12} />
                    {t('v4.assetGen.addRef')}
                  </button>
                  <input
                    ref={refInput}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void addRefFile(e.target.files?.[0])}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {refs.map((r) => (
                    <div
                      key={r.id}
                      className="group relative h-20 w-16 overflow-hidden rounded-sm border border-marquee/40 bg-ink"
                    >
                      {r.preview && (
                        <img src={r.preview} alt="" className="size-full object-cover object-top" />
                      )}
                      <button
                        type="button"
                        onClick={() => setRefs((prev) => prev.filter((x) => x.id !== r.id))}
                        aria-label={t('close')}
                        className="absolute top-0.5 right-0.5 flex size-4 cursor-pointer items-center justify-center rounded-pill bg-ink/80 text-cream opacity-0 group-hover:opacity-100"
                      >
                        <IconX size={10} />
                      </button>
                    </div>
                  ))}
                  {refs.length < 4 && (
                    <button
                      type="button"
                      onClick={() => refInput.current?.click()}
                      className="flex h-20 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-cream/20 bg-ink/60 text-micro text-cream/45 hover:border-marquee/60 hover:text-cream"
                    >
                      <IconPlus size={14} />
                      Ref
                    </button>
                  )}
                </div>
              </div>

              {/* Model Picker */}
              {models.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-caption font-medium text-cream/80">
                    {t('v4.assetGen.modelLabel')}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {models.slice(0, 4).map((m) => {
                      const active = activeModel?.id === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedModel(m.id)}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-caption transition-colors ${
                            active
                              ? 'bg-cream/[0.12] text-cream ring-1 ring-marquee'
                              : 'bg-ink/70 text-cream/70 ring-1 ring-cream/[0.08] hover:text-cream'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <MakerLogo
                              maker={makerOf({ id: m.id, name: m.name })}
                              className="size-4 shrink-0"
                            />
                            <span className="truncate font-medium">{m.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-micro text-marquee tabular-nums">
                            {drawCoins(m, target.kind, validDrawRefCount)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Name + Per-Emotion Prompt + Quick Detail Chips */}
              <div className="flex flex-col gap-1.5">
                <span className="text-caption font-medium text-cream/80">
                  {target.emotion ? t('v7.cast.emotionPromptLabel') : t('v4.assetGen.promptLabel')}
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  className="h-9 rounded-sm bg-ink px-3 text-caption text-cream ring-1 ring-cream/[0.1] focus:ring-marquee focus:outline-none"
                />
                {emotionChips.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-micro text-cream/45">
                      {t('v7.cast.quickChipsLabel')}:
                    </span>
                    {emotionChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setWish((prev) =>
                            prev.includes(chip)
                              ? prev
                              : `${prev.trim()}${prev.trim() ? ', ' : ''}${chip}`.slice(0, 390),
                          )
                        }
                        className="cursor-pointer rounded-pill bg-cream/[0.06] px-2.5 py-0.5 text-micro text-cream/80 transition-colors hover:bg-marquee/20 hover:text-marquee"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                )}
                <textarea
                  rows={4}
                  value={wish}
                  onChange={(e) => setWish(e.target.value)}
                  onPaste={handlePaste}
                  maxLength={390}
                  placeholder={
                    target.emotion
                      ? t('v7.cast.emotionPromptPlaceholder')
                      : t('v4.assetGen.promptPlaceholder')
                  }
                  className="resize-y rounded-sm bg-ink p-3 text-caption leading-relaxed text-cream ring-1 ring-cream/[0.1] placeholder:text-cream/35 focus:ring-marquee focus:outline-none"
                />
              </div>

              {errMsg && <p className="text-caption text-onair">{errMsg}</p>}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div>
                  {target.existingAssetId && onClearAsset && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onClearAsset()
                        onClose()
                      }}
                      className="h-9 cursor-pointer rounded-pill bg-onair/15 px-3.5 text-caption font-medium text-onair hover:bg-onair/25 disabled:opacity-40"
                    >
                      {t('v7.cast.clearSlot')}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 cursor-pointer rounded-pill bg-cream/[0.08] px-4 text-caption text-cream hover:bg-cream/[0.14]"
                  >
                    {t('close')}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !wish.trim() || !activeModel}
                    onClick={() => void handleGenerate()}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-5 text-caption font-semibold text-ink transition-opacity hover:opacity-95 disabled:opacity-40"
                  >
                    <IconSparkles size={14} />
                    <span>{busy ? t('v4.assetGen.generating') : t('v4.assetGen.generateBtn')}</span>
                    {coinCost !== null && (
                      <span className="inline-flex items-center gap-1 rounded-pill bg-ink/15 px-2 py-0.5 font-mono text-micro tabular-nums">
                        <IconCoin size={11} />
                        {coinCost}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-4 py-6 text-center">
              <input
                ref={uploadInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleDirectUpload(e.target.files)}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => uploadInput.current?.click()}
                className="flex h-44 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed border-cream/25 bg-ink/70 text-small text-cream/80 transition-colors hover:border-marquee hover:text-cream"
              >
                <IconUpload size={24} className="text-marquee" />
                <span>{busy ? t('v4.media.uploading') : t('v4.assetGen.uploadDrop')}</span>
                <span className="text-micro text-cream/45">PNG, JPG, WebP (auto WebP 1280px)</span>
              </button>
              {errMsg && <p className="text-caption text-onair">{errMsg}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
