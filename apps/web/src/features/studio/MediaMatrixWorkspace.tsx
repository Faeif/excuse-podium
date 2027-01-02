import { assetUrl, audioAssetUrl, hasAsset, hasAudioAsset } from '@ep/assets'
import {
  type ActorVisual,
  type CreatedStory,
  DEFAULT_ACTOR_VISUALS,
  MATRIX_EMOTION_IDS,
  type MatrixEmotionId,
  type StoryMediaAsset,
} from '@ep/contracts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldHelpTip } from '../../ui/FieldHelpTip.tsx'
import {
  IconFolder,
  IconImage,
  IconMusic,
  IconPlus,
  IconSparkles,
  IconUpload,
  IconWand,
} from '../../ui/StudioIcons.tsx'
import {
  bulkUploadCreatorAssets,
  type FreeCatalogItem,
  fetchFreeAssetCatalog,
} from '../create/buildApi.ts'
import { AssetGenModal, type AssetGenTarget } from './AssetGenModal.tsx'
import { BatchEmotionModal } from './BatchEmotionModal.tsx'
import { CastVoice } from './CastVoice.tsx'
import { PuristMediaBoard } from './PuristMediaBoard.tsx'
import { useStudioContext } from './studioContext.ts'

const ACTOR_RENDERER_KINDS: readonly ActorVisual['kind'][] = [
  'portrait',
  'living-portrait',
  'stickman-2d',
  'pixel-2d',
  'blocky-3d',
  'custom-2d',
  'model-3d',
]

function resolveAssetSrc(assetId: string | undefined): string | undefined {
  if (!assetId) return undefined
  if (assetId.startsWith('cas.')) return `/api/assets/${assetId}`
  if (assetId.startsWith('/')) return assetId
  return hasAsset(assetId) ? assetUrl(assetId, 512) : undefined
}

/**
 * Automatically maps all built-in poses from catalog-meta.json (e.g. Astra Vivienne, Selena, Ajarn Pae)
 * into the 8-Emotion Matrix slots so picking a character gives ALL its existing expressions instantly.
 */
function mapCatalogPosesToMatrix(
  primaryId: string,
  poses?: Record<string, string>,
): Record<string, string[]> {
  const row: Record<string, string[]> = { neutral: [primaryId] }
  if (!poses) return row
  const assign = (slot: MatrixEmotionId, assetId: string | undefined) => {
    if (!assetId) return
    if (!row[slot] || row[slot].length === 0) row[slot] = [assetId]
  }
  for (const [poseKey, assetId] of Object.entries(poses)) {
    const k = poseKey.toLowerCase()
    if (k === 'neutral') assign('neutral', assetId)
    else if (k === 'happy' || k === 'teasing' || k === 'roast-laugh' || k === 'smile')
      assign('happy', assetId)
    else if (k === 'blush' || k === 'shy') assign('blush', assetId)
    else if (k === 'thinking' || k === 'serious') assign('thinking', assetId)
    else if (k === 'sad' || k === 'facepalm-done') assign('sad', assetId)
    else if (k === 'angry') assign('angry', assetId)
    else if (k === 'shocked' || k === 'shocked-rage') assign('shocked', assetId)
    else if (k === 'smirk') assign('smirk', assetId)
  }
  return row
}

function guessEmotionFromFilename(filename: string): string {
  const lower = filename.toLowerCase()
  for (const em of MATRIX_EMOTION_IDS) {
    if (lower.includes(em)) return em
  }
  if (lower.includes('smile') || lower.includes('joy')) return 'happy'
  if (lower.includes('shy') || lower.includes('love')) return 'blush'
  if (lower.includes('mad') || lower.includes('rage')) return 'angry'
  if (lower.includes('cry') || lower.includes('tear')) return 'sad'
  if (lower.includes('surprise') || lower.includes('gasp')) return 'shocked'
  return 'neutral'
}

/**
 * Tab 2: Frontia-grade Character 2D Matrix (Outfit x 8 Emotions) + Event-Scoped Media Library + Bulk Upload.
 * Performance: renders ONLY the active character's matrix cells, uses 256w thumbnails, and audio preload="none".
 */
export function MediaMatrixWorkspace({
  story,
  initialTab,
  onEdit,
  onAskAi: _onAskAi,
}: {
  story: CreatedStory
  initialTab?: 'cast' | 'board' | 'backdrop' | 'cg' | 'cover' | undefined
  onEdit: (change: (draft: CreatedStory) => CreatedStory) => void
  onAskAi?: ((prompt: string) => void) | null | undefined
}) {
  const { t, i18n } = useTranslation('studio')
  const { goTo } = useStudioContext()
  const isTh = i18n.language.startsWith('th')
  const [subTab, setSubTab] = useState<'cast' | 'board' | 'backdrop' | 'cg' | 'cover'>(
    initialTab ?? 'cast',
  )
  const [showAdvancedRenderer, setShowAdvancedRenderer] = useState(false)
  useEffect(() => {
    if (initialTab) setSubTab(initialTab)
  }, [initialTab])
  const [selectedCastId, setSelectedCastId] = useState(story.cast[0]?.id ?? '')
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null)
  const [uploadingStatus, setUploadingStatus] = useState<string | null>(null)
  const [catalogDrawer, setCatalogDrawer] = useState<'backdrop' | 'bgm' | 'character' | null>(null)
  const [catalogStyle, setCatalogStyle] = useState('all')
  const [catalogQuery, setCatalogQuery] = useState('')
  const [catalogItems, setCatalogItems] = useState<FreeCatalogItem[]>([])
  const [genTarget, setGenTarget] = useState<AssetGenTarget | null>(null)
  const [showAddCastModal, setShowAddCastModal] = useState(false)
  const [newCastName, setNewCastName] = useState('')
  const [newCastLook, setNewCastLook] = useState('')
  const [showBatchEmotions, setShowBatchEmotions] = useState(false)
  const bulkInputRef = useRef<HTMLInputElement>(null)
  const bulkModeRef = useRef<'cast' | 'backdrop' | 'cg'>('backdrop')

  useEffect(() => {
    if (!catalogDrawer) return
    let live = true
    void fetchFreeAssetCatalog({
      bucket: catalogDrawer,
      style: catalogStyle,
      q: catalogQuery,
      limit: 48,
    }).then((items) => {
      if (live) setCatalogItems(items)
    })
    return () => {
      live = false
    }
  }, [catalogDrawer, catalogStyle, catalogQuery])

  const activeCast = useMemo(
    () => story.cast.find((c) => c.id === selectedCastId) ?? story.cast[0],
    [story.cast, selectedCastId],
  )

  const outfitKeys = useMemo(() => {
    const keys = Object.keys(activeCast?.outfitSprites ?? {})
    return keys.length > 0 ? keys : ['default']
  }, [activeCast?.outfitSprites])

  const mediaAssets = story.mediaAssets ?? []
  const aiVisibleCount = mediaAssets.filter((m) => m.aiVisible !== false).length
  const backdropAssets = mediaAssets.filter((m) => m.bucket === 'backdrop' || m.bucket === 'bgm')
  const cgAssets = mediaAssets.filter((m) => m.bucket === 'situation_cg' || m.bucket === 'video')
  const activeMedia = mediaAssets.find((m) => m.id === selectedMediaId) ?? null
  const allEventNodes = story.saga?.eventGraph.nodes ?? []

  const triggerBulkUpload = (mode: 'cast' | 'backdrop' | 'cg') => {
    bulkModeRef.current = mode
    bulkInputRef.current?.click()
  }

  const handleBulkFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const files = Array.from(fileList).slice(0, 24)
    const mode = bulkModeRef.current
    setUploadingStatus(`0/${files.length}`)
    try {
      const uploaded = await bulkUploadCreatorAssets(files, 'post-image', (done, total) => {
        setUploadingStatus(`${done}/${total}`)
      })
      if (mode === 'cast' && activeCast) {
        onEdit((draft) => ({
          ...draft,
          cast: draft.cast.map((member) => {
            if (member.id !== activeCast.id) return member
            const nextMatrix = { ...(member.outfitSprites ?? {}) }
            const defaultRow = { ...(nextMatrix.default ?? {}) }
            for (const item of uploaded) {
              const em = guessEmotionFromFilename(item.name)
              const prev = defaultRow[em] ?? []
              defaultRow[em] = [...prev, item.assetId].slice(0, 6)
            }
            nextMatrix.default = defaultRow
            return { ...member, outfitSprites: nextMatrix }
          }),
        }))
      } else {
        const bucket: StoryMediaAsset['bucket'] = mode === 'cg' ? 'situation_cg' : 'backdrop'
        onEdit((draft) => {
          const prev = draft.mediaAssets ?? []
          const added: StoryMediaAsset[] = uploaded.map((item, i) => ({
            id: `${bucket === 'situation_cg' ? 'cg' : 'bg'}-${Date.now().toString(36)}-${i}`,
            name: item.name.replace(/\.[^.]+$/, '').slice(0, 60) || `Asset ${prev.length + i + 1}`,
            bucket,
            assetId: item.assetId,
            aiVisible: true,
          }))
          return { ...draft, mediaAssets: [...prev, ...added].slice(0, 150) }
        })
      }
    } finally {
      setUploadingStatus(null)
      if (bulkInputRef.current) bulkInputRef.current.value = ''
    }
  }

  const addCatalogItem = (item: FreeCatalogItem) => {
    if (catalogDrawer === 'character') {
      const id = `cast-${story.cast.length + 1}`
      const defaultRow = mapCatalogPosesToMatrix(item.id, item.poses)
      onEdit((draft) => ({
        ...draft,
        cast: [
          ...draft.cast,
          {
            id,
            name: (isTh ? item.labelTh : item.labelEn).slice(0, 36),
            portrait: item.id as CreatedStory['cast'][number]['portrait'],
            about: '',
            outfitSprites: { default: defaultRow },
          },
        ],
      }))
      setSelectedCastId(id)
    } else if (catalogDrawer === 'bgm') {
      if (activeMedia) {
        onEdit((draft) => ({
          ...draft,
          mediaAssets: (draft.mediaAssets ?? []).map((m) =>
            m.id === activeMedia.id ? { ...m, bgmAssetId: item.id } : m,
          ),
        }))
      } else {
        const id = `bgm-${Date.now().toString(36)}`
        onEdit((draft) => ({
          ...draft,
          mediaAssets: [
            ...(draft.mediaAssets ?? []),
            {
              id,
              name: (isTh ? item.labelTh : item.labelEn).slice(0, 60),
              bucket: 'bgm' as const,
              bgmAssetId: item.id,
              aiVisible: true,
            },
          ].slice(0, 150),
        }))
      }
    } else {
      const id = `bg-${Date.now().toString(36)}`
      onEdit((draft) => ({
        ...draft,
        mediaAssets: [
          ...(draft.mediaAssets ?? []),
          {
            id,
            name: (isTh ? item.labelTh : item.labelEn).slice(0, 60),
            bucket: 'backdrop' as const,
            assetId: item.id,
            ...(item.pairedBgmId ? { bgmAssetId: item.pairedBgmId } : {}),
            aiVisible: true,
          },
        ].slice(0, 150),
      }))
    }
    setCatalogDrawer(null)
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-ink">
      <input
        ref={bulkInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleBulkFiles(e.target.files)}
        className="hidden"
      />

      {/* Sub-Nav Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-cream/[0.08] px-4 py-2">
        <div className="inline-flex flex-wrap rounded-md bg-cream/[0.05] p-0.5">
          {(
            [
              ['cast', `${t('v4.media.castTab')} (${story.cast.length})`],
              ['board', t('v4.board.tabLabel')],
              ['backdrop', `${t('v4.media.bgTab')} (${backdropAssets.length})`],
              ['cg', `${t('v4.media.cgTab')} (${cgAssets.length})`],
              ['cover', t('v4.media.coverTab')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`cursor-pointer rounded-sm px-3 py-1.5 text-caption font-medium transition-colors ${
                subTab === id ? 'bg-cream/[0.12] text-cream' : 'text-cream/55 hover:text-cream'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-micro text-cream/55">
          {uploadingStatus && (
            <span className="rounded-pill bg-marquee/20 px-2.5 py-0.5 text-marquee">
              {t('v4.media.uploading')} {uploadingStatus}
            </span>
          )}
          <span className="inline-flex items-center gap-1 tabular-nums">
            {t('v4.media.aiCap', { count: aiVisibleCount, max: 150 })}
            <FieldHelpTip text={t('v4.media.aiCapHelp')} align="right" />
          </span>
        </div>
      </div>

      {/* Sub-Tab: Purist Spatial Media & Video Studio Board */}
      {subTab === 'board' && <PuristMediaBoard onEdit={onEdit} />}

      {/* Sub-Tab 1: 2D Character Expression Matrix */}
      {subTab === 'cast' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[210px_1fr]">
          {/* Cast Sidebar */}
          <div className="flex flex-col gap-1.5 border-r border-cream/[0.08] p-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-caption font-medium text-cream/60">
                {t('v4.media.castList')} ({story.cast.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setNewCastName('')
                  setNewCastLook('')
                  setShowAddCastModal(true)
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-cream/[0.08] px-2 py-1 text-micro text-cream hover:bg-cream/[0.14]"
              >
                <IconPlus size={12} />
                {t('v4.media.addCast')}
              </button>
            </div>
            <div className="flex flex-col gap-1 overflow-y-auto [scrollbar-width:thin]">
              {story.cast.map((member) => {
                const src = resolveAssetSrc(member.portrait)
                const active = member.id === activeCast?.id
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      setSelectedCastId(member.id)
                      goTo({ cast: member.id })
                    }}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'bg-cream/[0.1] text-cream'
                        : 'text-cream/65 hover:bg-cream/[0.05] hover:text-cream'
                    }`}
                  >
                    <span className="size-8 shrink-0 overflow-hidden rounded-pill bg-cream/[0.08]">
                      {src && (
                        <img
                          src={src}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover object-top"
                        />
                      )}
                    </span>
                    <span className="truncate text-small font-medium">{member.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Active Character Profile & 2D Outfit x 8 Emotion Matrix */}
          {activeCast && (
            <div className="flex flex-col gap-5 overflow-y-auto p-5 [scrollbar-width:thin]">
              {/* Frontia-style Cast Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    value={activeCast.name}
                    onChange={(e) => {
                      const val = e.target.value
                      onEdit((draft) => ({
                        ...draft,
                        cast: draft.cast.map((c) =>
                          c.id === activeCast.id ? { ...c, name: val } : c,
                        ),
                      }))
                    }}
                    className="rounded-sm bg-transparent text-lead font-semibold text-cream focus:bg-cream/[0.06] focus:px-2 focus:outline-none"
                  />
                  <FieldHelpTip text={t('v4.media.matrixHelp')} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerBulkUpload('cast')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cream/[0.08] px-3 py-1.5 text-caption font-medium text-cream hover:bg-cream/[0.14]"
                  >
                    <IconUpload size={14} />
                    {t('v4.media.bulkUploadCast')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBatchEmotions(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-marquee/15 px-3 py-1.5 text-caption font-medium text-marquee hover:bg-marquee/25"
                  >
                    <IconSparkles size={14} />
                    {t('v7.cast.batchBtn')}
                  </button>
                </div>
              </div>

              {/* Character Profile */}
              <div className="flex flex-col gap-1.5">
                <span className="text-caption font-medium text-cream/65">
                  {t('v4.media.profileLabel')}
                </span>
                <textarea
                  rows={3}
                  value={activeCast.about}
                  onChange={(e) => {
                    const val = e.target.value
                    onEdit((draft) => ({
                      ...draft,
                      cast: draft.cast.map((c) =>
                        c.id === activeCast.id ? { ...c, about: val.slice(0, 200) } : c,
                      ),
                    }))
                  }}
                  placeholder={t('v4.media.profilePlaceholder')}
                  className="w-full rounded-md bg-cream/[0.05] p-3 text-small text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
                />
              </div>

              {/* Voice Picker + Collapsible Advanced Renderer (Calm Frontia default: 2D Portrait + Voice; 7 Renderers opt-in) */}
              <div className="flex flex-col gap-3 rounded-md border border-cream/[0.08] bg-cream/[0.02] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <CastVoice />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedRenderer((v) => !v)}
                    className="cursor-pointer rounded-pill bg-cream/[0.06] px-2.5 py-1 text-micro font-medium text-cream/65 transition-colors hover:bg-cream/[0.12] hover:text-cream"
                  >
                    {showAdvancedRenderer ||
                    (activeCast.visual?.kind && activeCast.visual.kind !== 'portrait')
                      ? t('v6.hideAdvancedRenderer')
                      : t('v6.showAdvancedRenderer')}
                  </button>
                </div>
                {(showAdvancedRenderer ||
                  (activeCast.visual?.kind && activeCast.visual.kind !== 'portrait')) && (
                  <div className="flex flex-col gap-2 border-t border-cream/[0.07] pt-3">
                    <span className="text-caption font-medium text-cream/75">
                      {t('v4.media.rendererLabel')}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ACTOR_RENDERER_KINDS.map((kind) => {
                        const activeKind = activeCast.visual?.kind ?? 'portrait'
                        const selected = activeKind === kind
                        return (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => {
                              const nextVisual =
                                kind === 'portrait'
                                  ? undefined
                                  : DEFAULT_ACTOR_VISUALS[kind](story.rigs?.[0]?.id)
                              onEdit((draft) => ({
                                ...draft,
                                cast: draft.cast.map((c) => {
                                  if (c.id !== activeCast.id) return c
                                  const { visual: _drop, ...rest } = c
                                  return nextVisual ? { ...rest, visual: nextVisual } : rest
                                }),
                              }))
                            }}
                            className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
                              selected
                                ? 'bg-marquee text-ink'
                                : 'bg-cream/[0.06] text-cream/70 hover:text-cream'
                            }`}
                          >
                            {t(`v4.media.renderer_${kind}`)}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 2D Outfit x 8 Emotions Matrix Table */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-caption font-medium text-cream/75">
                    {t('v4.media.matrixHeading')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextKey = `outfit-${outfitKeys.length + 1}`
                      onEdit((draft) => ({
                        ...draft,
                        cast: draft.cast.map((c) =>
                          c.id === activeCast.id
                            ? {
                                ...c,
                                outfitSprites: { ...(c.outfitSprites ?? {}), [nextKey]: {} },
                              }
                            : c,
                        ),
                      }))
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-cream/[0.06] px-2.5 py-1 text-micro text-cream/80 hover:bg-cream/[0.12]"
                  >
                    <IconPlus size={12} />
                    {t('v4.media.addOutfit')}
                  </button>
                </div>

                <div className="overflow-x-auto rounded-md border border-cream/[0.08] bg-cream/[0.02]">
                  <table className="w-full table-fixed border-collapse text-left">
                    <thead>
                      <tr className="border-b border-cream/[0.08]">
                        <th className="w-20 px-2 py-2 text-micro font-medium text-cream/50">
                          {t('v4.media.outfitCol')}
                        </th>
                        {MATRIX_EMOTION_IDS.map((em) => (
                          <th
                            key={em}
                            className="px-1 py-2 text-center text-micro font-medium text-cream/65"
                          >
                            {t(`v4.emotions.${em}`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {outfitKeys.map((outfit) => (
                        <tr key={outfit} className="border-b border-cream/[0.06] last:border-b-0">
                          <td className="px-2 py-2 text-caption font-medium text-cream/75">
                            {outfit === 'default' ? t('v4.media.defaultOutfit') : outfit}
                          </td>
                          {MATRIX_EMOTION_IDS.map((em) => {
                            const cellIds =
                              activeCast.outfitSprites?.[outfit]?.[em] ??
                              (outfit === 'default' && em === 'neutral'
                                ? [activeCast.portrait]
                                : [])
                            const primarySrc = resolveAssetSrc(cellIds[0])
                            return (
                              <td key={em} className="p-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const savedEmotionDetail =
                                      activeCast.emotionPrompts?.[outfit]?.[em]
                                    const defaultDetail =
                                      savedEmotionDetail ??
                                      `${activeCast.name}, ${em} expression, ${outfit === 'default' ? 'main outfit' : outfit}${activeCast.about ? `. ${activeCast.about}` : ''}`.slice(
                                        0,
                                        360,
                                      )
                                    setGenTarget({
                                      kind: 'character',
                                      slotLabel: `${activeCast.name} · ${t(`v4.emotions.${em}`)}`,
                                      defaultName: `${activeCast.name} (${em})`.slice(0, 40),
                                      defaultWish: defaultDetail,
                                      existingAssetId: cellIds[0],
                                      initialRefs: [
                                        activeCast.portrait,
                                        ...(story.styleBible?.referenceAssetIds ?? []),
                                      ].filter(Boolean),
                                      castId: activeCast.id,
                                      outfitKey: outfit,
                                      emotion: em,
                                    })
                                  }}
                                  className="group relative flex aspect-[3/4] w-full cursor-pointer items-center justify-center overflow-hidden rounded-sm border border-cream/[0.08] bg-ink-soft transition-colors hover:border-marquee/60"
                                >
                                  {primarySrc ? (
                                    <img
                                      src={primarySrc}
                                      alt=""
                                      loading="lazy"
                                      className="size-full object-cover object-top"
                                    />
                                  ) : (
                                    <IconPlus
                                      size={14}
                                      className="text-cream/25 group-hover:text-cream/70"
                                    />
                                  )}
                                </button>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 2: Backgrounds & BGM Library + Event Scope Inspector */}
      {subTab === 'backdrop' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_290px]">
          <div className="flex flex-col gap-3 overflow-y-auto p-4 [scrollbar-width:thin]">
            {/* Frontia 10_editor_bg_assets.png Top Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setGenTarget({
                    kind: 'place',
                    slotLabel: t('v4.media.bgTab'),
                    defaultName: `${story.title || 'Scene'} BG`.slice(0, 40),
                    defaultWish: `Atmospheric background illustration matching ${story.title || 'this world'}`,
                    initialRefs: [...(story.styleBible?.referenceAssetIds ?? [])],
                    bucket: 'backdrop',
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-marquee px-3 py-1.5 text-caption font-semibold text-ink hover:opacity-90"
              >
                <IconWand size={14} />
                {t('v4.assetGen.generateBtn')} (Ref)
              </button>
              <button
                type="button"
                onClick={() => triggerBulkUpload('backdrop')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cream px-3 py-1.5 text-caption font-semibold text-ink hover:opacity-90"
              >
                <IconUpload size={14} />
                {t('v4.media.bulkUploadBg')}
              </button>
              <button
                type="button"
                onClick={() => setCatalogDrawer('backdrop')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cream/[0.08] px-3 py-1.5 text-caption font-medium text-cream hover:bg-cream/[0.14]"
              >
                <IconFolder size={14} />
                {t('v4.media.freeBgLibrary')}
              </button>
              <button
                type="button"
                onClick={() => setCatalogDrawer('bgm')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cream/[0.08] px-3 py-1.5 text-caption font-medium text-cream hover:bg-cream/[0.14]"
              >
                <IconMusic size={14} />
                {t('v4.media.freeBgmLibrary')}
              </button>
              <FieldHelpTip text={t('v4.media.bgLibraryHelp')} />
            </div>

            {backdropAssets.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-card border border-dashed border-cream/15 bg-cream/[0.02] p-10 text-center">
                <IconImage size={24} className="text-cream/35" />
                <p className="text-small text-cream/65">{t('v4.media.emptyBg')}</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {backdropAssets.map((item) => {
                  const src = resolveAssetSrc(item.assetId)
                  const selected = item.id === selectedMediaId
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedMediaId(item.id)}
                      className={`flex cursor-pointer flex-col gap-1.5 text-left transition-opacity ${
                        selected ? 'opacity-100' : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      <span
                        className={`relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-md bg-ink-soft ${
                          selected ? 'ring-2 ring-marquee' : 'ring-1 ring-cream/10'
                        }`}
                      >
                        {src ? (
                          <img src={src} alt="" loading="lazy" className="size-full object-cover" />
                        ) : (
                          <IconMusic size={24} className="text-cream/40" />
                        )}
                        {item.bgmAssetId && (
                          <span className="absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-pill bg-ink/80 text-cream">
                            <IconMusic size={12} />
                          </span>
                        )}
                      </span>
                      <span className="truncate text-caption text-cream/85">{item.name}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right Media Inspector with {bg::...} tag + BGM audio + Event Scope checklist */}
          <aside className="flex flex-col gap-4 border-l border-cream/[0.08] bg-cream/[0.02] p-4">
            {activeMedia ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <span className="text-caption font-medium text-cream/60">
                    {t('v4.media.assetName')}
                  </span>
                  <input
                    value={activeMedia.name}
                    onChange={(e) => {
                      const val = e.target.value
                      onEdit((draft) => ({
                        ...draft,
                        mediaAssets: (draft.mediaAssets ?? []).map((m) =>
                          m.id === activeMedia.id ? { ...m, name: val.slice(0, 64) } : m,
                        ),
                      }))
                    }}
                    className="h-9 rounded-md bg-cream/[0.06] px-3 text-small text-cream focus:outline-none"
                  />
                  <span className="rounded-sm bg-ink px-2.5 py-1.5 font-mono text-micro text-marquee">
                    {`{bg::${activeMedia.name}}`}
                  </span>
                </div>

                {/* Paired BGM Preview (preload="none" for Client perf!) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-caption font-medium text-cream/60">
                      {t('v4.media.pairedBgm')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCatalogDrawer('bgm')}
                      className="cursor-pointer text-micro text-marquee hover:underline"
                    >
                      {t('v4.media.changeBgm')}
                    </button>
                  </div>
                  {activeMedia.bgmAssetId && hasAudioAsset(activeMedia.bgmAssetId) ? (
                    <audio
                      controls
                      preload="none"
                      src={audioAssetUrl(activeMedia.bgmAssetId)}
                      className="h-8 w-full"
                    >
                      <track kind="captions" />
                    </audio>
                  ) : (
                    <span className="text-micro text-cream/40">{t('v4.media.noBgm')}</span>
                  )}
                </div>

                {/* Event Scope Checklist (Frontia 24_ref_hearthouse_bg_inspector.png) */}
                {allEventNodes.length > 0 && (
                  <div className="flex min-h-0 flex-1 flex-col gap-2">
                    <div className="flex items-center gap-1 text-caption font-medium text-cream/70">
                      <span>
                        {t('v4.media.eventScope')} (
                        {activeMedia.eventScope?.length
                          ? `${activeMedia.eventScope.length}/${allEventNodes.length}`
                          : `${allEventNodes.length}/${allEventNodes.length}`}
                        )
                      </span>
                      <FieldHelpTip text={t('v4.media.eventScopeHelp')} align="right" />
                    </div>
                    <div className="flex flex-1 flex-col gap-1 overflow-y-auto [scrollbar-width:thin]">
                      {allEventNodes.map((node) => {
                        const scoped =
                          !activeMedia.eventScope ||
                          activeMedia.eventScope.length === 0 ||
                          activeMedia.eventScope.includes(node.id)
                        return (
                          <label
                            key={node.id}
                            className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-caption text-cream/80 hover:bg-cream/[0.05]"
                          >
                            <input
                              type="checkbox"
                              checked={scoped}
                              onChange={() => {
                                const allIds = allEventNodes.map((n) => n.id)
                                const cur =
                                  activeMedia.eventScope && activeMedia.eventScope.length > 0
                                    ? activeMedia.eventScope
                                    : allIds
                                const next = cur.includes(node.id)
                                  ? cur.filter((x) => x !== node.id)
                                  : [...cur, node.id]
                                onEdit((draft) => ({
                                  ...draft,
                                  mediaAssets: (draft.mediaAssets ?? []).map((m) =>
                                    m.id === activeMedia.id ? { ...m, eventScope: next } : m,
                                  ),
                                }))
                              }}
                              className="accent-marquee"
                            />
                            <span className="truncate">{node.title}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="m-auto text-center text-caption text-cream/45">
                {t('v4.media.selectBgHint')}
              </p>
            )}
          </aside>
        </div>
      )}

      {/* Sub-Tab 3: Event CGs & Video */}
      {subTab === 'cg' && (
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 [scrollbar-width:thin]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-small font-medium text-cream">{t('v4.media.cgTab')}</span>
              <FieldHelpTip text={t('v4.media.cgHelp')} />
            </div>
            <button
              type="button"
              onClick={() => triggerBulkUpload('cg')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cream px-3 py-1.5 text-caption font-semibold text-ink"
            >
              <IconUpload size={14} />
              {t('v4.media.bulkUploadCg')}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {cgAssets.map((cg) => {
              const src = resolveAssetSrc(cg.assetId)
              return (
                <div key={cg.id} className="flex flex-col gap-1.5">
                  <div className="aspect-[3/4] overflow-hidden rounded-md bg-ink-soft ring-1 ring-cream/10">
                    {src && (
                      <img src={src} alt="" loading="lazy" className="size-full object-cover" />
                    )}
                  </div>
                  <span className="truncate text-caption text-cream/80">{cg.name}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Sub-Tab 4: Multi-Cover 3:4 Gallery */}
      {subTab === 'cover' && (
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 overflow-y-auto p-5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-lead font-semibold text-cream">{t('v4.media.coverHeading')}</h3>
            <FieldHelpTip text={t('v4.media.coverHelp')} />
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div className="relative aspect-[3/4] overflow-hidden rounded-card bg-ink-soft ring-2 ring-marquee/60">
              {resolveAssetSrc(story.cover?.backdrop ?? story.scenes[0]?.backdrop) && (
                <img
                  src={resolveAssetSrc(story.cover?.backdrop ?? story.scenes[0]?.backdrop)}
                  alt=""
                  className="size-full object-cover"
                />
              )}
              <span className="absolute bottom-2 left-2 rounded-pill bg-ink/85 px-2.5 py-0.5 text-micro text-marquee">
                {t('v4.media.mainCover')}
              </span>
            </div>
            {(story.galleryCovers ?? []).map((cov) => (
              <div
                key={cov}
                className="aspect-[3/4] overflow-hidden rounded-card bg-ink-soft ring-1 ring-cream/15"
              >
                {resolveAssetSrc(cov) && (
                  <img src={resolveAssetSrc(cov)} alt="" className="size-full object-cover" />
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => setCatalogDrawer('backdrop')}
              className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed border-cream/20 bg-cream/[0.03] text-caption text-cream/65 hover:border-cream/40 hover:text-cream"
            >
              <IconPlus size={20} />
              {t('v4.media.pickCover')}
            </button>
          </div>
        </div>
      )}

      {/* Built-in Free 535-Asset Curated Library Drawer */}
      {catalogDrawer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('v4.media.freeDrawerTitle')}
          className="absolute inset-0 z-30 flex flex-col bg-ink/96 backdrop-blur-md"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-cream/[0.08] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-small font-semibold text-cream">
                {t('v4.media.freeDrawerTitle')} ({catalogItems.length})
              </strong>
              <input
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
                placeholder={t('v4.media.searchCatalog')}
                className="h-8 w-44 rounded-sm bg-cream/[0.06] px-2.5 text-caption text-cream placeholder:text-cream/40 focus:outline-none"
              />
              {(['all', 'manhwa', 'romance', 'campus', 'dark-gothic', 'modern-real'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCatalogStyle(st)}
                    className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro ${
                      catalogStyle === st
                        ? 'bg-cream text-ink'
                        : 'bg-cream/[0.06] text-cream/65 hover:text-cream'
                    }`}
                  >
                    {t(`v4.media.style_${st}` as never)}
                  </button>
                ),
              )}
            </div>
            <button
              type="button"
              onClick={() => setCatalogDrawer(null)}
              className="cursor-pointer rounded-md bg-cream/[0.08] px-3 py-1 text-caption text-cream"
            >
              {t('close')}
            </button>
          </div>
          <div className="grid flex-1 content-start grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-4 md:grid-cols-5 [scrollbar-width:thin]">
            {catalogItems.map((item) => {
              const src = item.bucket === 'bgm' ? undefined : resolveAssetSrc(item.id)
              const poseCount = item.poses ? Object.keys(item.poses).length : 0
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addCatalogItem(item)}
                  className="flex cursor-pointer flex-col gap-1.5 rounded-md bg-cream/[0.03] p-2 text-left transition-colors hover:bg-cream/[0.09]"
                >
                  <span className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-sm bg-ink-soft">
                    {src ? (
                      <img
                        src={src}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover object-top"
                      />
                    ) : (
                      <IconMusic size={22} className="text-marquee" />
                    )}
                    {poseCount > 1 && (
                      <span className="absolute right-1 bottom-1 rounded-pill bg-ink/85 px-1.5 py-0.5 text-micro font-medium text-marquee">
                        {t('v4.media.posesBadge', { count: poseCount })}
                      </span>
                    )}
                  </span>
                  <span className="truncate text-caption text-cream">
                    {isTh ? item.labelTh : item.labelEn}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* 3-Way Add Character Modal (AI Generate / Direct Upload / Free Library) */}
      {showAddCastModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('v7.cast.addModalTitle')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
        >
          <div className="flex w-full max-w-lg flex-col gap-4 rounded-panel border border-cream/[0.15] bg-ink-soft p-5 shadow-stage">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lead font-semibold text-cream">{t('v7.cast.addModalTitle')}</h3>
                <p className="mt-0.5 text-caption text-cream/55">{t('v7.cast.addModalSubtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCastModal(false)}
                className="cursor-pointer rounded-sm px-2 py-1 text-caption text-cream/60 hover:bg-cream/[0.08] hover:text-cream"
              >
                {t('close')}
              </button>
            </div>

            <div className="flex flex-col gap-2.5 rounded-md border border-cream/[0.09] bg-ink/70 p-3.5">
              <input
                value={newCastName}
                onChange={(e) => setNewCastName(e.target.value.slice(0, 36))}
                placeholder={t('v7.cast.namePlaceholder')}
                className="h-10 rounded-sm bg-cream/[0.05] px-3 text-small text-cream placeholder:text-cream/40 focus:ring-1 focus:ring-marquee focus:outline-none"
              />
              <textarea
                rows={2}
                value={newCastLook}
                onChange={(e) => setNewCastLook(e.target.value.slice(0, 200))}
                placeholder={t('v7.cast.lookPlaceholder')}
                className="w-full rounded-sm bg-cream/[0.05] p-2.5 text-caption text-cream placeholder:text-cream/40 focus:ring-1 focus:ring-marquee focus:outline-none"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = `cast-${Date.now().toString(36)}`
                    const name = newCastName.trim() || `Character ${story.cast.length + 1}`
                    const about = newCastLook.trim()
                    onEdit((draft) => ({
                      ...draft,
                      cast: [
                        ...draft.cast,
                        {
                          id,
                          name,
                          about,
                          portrait:
                            'cast.astra.selena.neutral' as CreatedStory['cast'][number]['portrait'],
                          outfitSprites: { default: {} },
                        },
                      ],
                    }))
                    setSelectedCastId(id)
                    setShowAddCastModal(false)
                    setGenTarget({
                      kind: 'character',
                      slotLabel: `${name} · ${t('v4.emotions.neutral')}`,
                      defaultName: name,
                      defaultWish:
                        about || `${name}, upper-body anime portrait, neutral expression`,
                      initialRefs: [...(story.styleBible?.referenceAssetIds ?? [])],
                      castId: id,
                      outfitKey: 'default',
                      emotion: 'neutral',
                    })
                  }}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-4 text-caption font-semibold text-ink hover:opacity-95"
                >
                  <IconWand size={14} />
                  {t('v7.cast.createAndGen')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = `cast-${Date.now().toString(36)}`
                    const name = newCastName.trim() || `Character ${story.cast.length + 1}`
                    const about = newCastLook.trim()
                    onEdit((draft) => ({
                      ...draft,
                      cast: [
                        ...draft.cast,
                        {
                          id,
                          name,
                          about,
                          portrait:
                            'cast.astra.selena.neutral' as CreatedStory['cast'][number]['portrait'],
                          outfitSprites: { default: {} },
                        },
                      ],
                    }))
                    setSelectedCastId(id)
                    setShowAddCastModal(false)
                    setGenTarget({
                      kind: 'character',
                      initialTab: 'upload',
                      slotLabel: `${name} · ${t('v4.emotions.neutral')}`,
                      defaultName: name,
                      defaultWish: about,
                      initialRefs: [],
                      castId: id,
                      outfitKey: 'default',
                      emotion: 'neutral',
                    })
                  }}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-pill bg-cream/[0.1] px-4 text-caption font-medium text-cream hover:bg-cream/[0.16]"
                >
                  <IconUpload size={14} />
                  {t('v7.cast.createAndUpload')}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAddCastModal(false)
                setCatalogDrawer('character')
              }}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-cream/[0.09] bg-cream/[0.03] px-4 py-3 text-left transition-colors hover:border-marquee/50 hover:bg-cream/[0.07]"
            >
              <div>
                <p className="text-small font-semibold text-cream">
                  {t('v7.cast.modeLibraryTitle')}
                </p>
                <p className="text-micro text-cream/55">{t('v7.cast.modeLibraryDesc')}</p>
              </div>
              <IconFolder size={18} className="shrink-0 text-marquee" />
            </button>
          </div>
        </div>
      )}

      {/* Batch Sequential Emotion Generator Modal (Editable Per-Slot Prompts) */}
      {showBatchEmotions && activeCast && (
        <BatchEmotionModal
          story={story}
          castMember={activeCast}
          outfitKey={outfitKeys[0] ?? 'default'}
          onClose={() => setShowBatchEmotions(false)}
          onApplySlot={(em, assetId, promptText) => {
            const targetOutfit = outfitKeys[0] ?? 'default'
            onEdit((draft) => ({
              ...draft,
              cast: draft.cast.map((member) => {
                if (member.id !== activeCast.id) return member
                const nextMatrix = { ...(member.outfitSprites ?? {}) }
                const row = { ...(nextMatrix[targetOutfit] ?? {}) }
                row[em] = [assetId]
                nextMatrix[targetOutfit] = row
                const nextPrompts = { ...(member.emotionPrompts ?? {}) }
                const pRow = { ...(nextPrompts[targetOutfit] ?? {}) }
                if (promptText) pRow[em] = promptText.slice(0, 280)
                nextPrompts[targetOutfit] = pRow
                return {
                  ...member,
                  ...(targetOutfit === 'default' && em === 'neutral'
                    ? { portrait: assetId as CreatedStory['cast'][number]['portrait'] }
                    : {}),
                  outfitSprites: nextMatrix,
                  emotionPrompts: nextPrompts,
                }
              }),
            }))
          }}
        />
      )}

      {/* Purist-Style Reference-Locked AI Asset Generator + Upload Modal */}
      {genTarget && (
        <AssetGenModal
          story={story}
          target={genTarget}
          onOpenFreeLibrary={() =>
            setCatalogDrawer(genTarget.kind === 'character' ? 'character' : 'backdrop')
          }
          onSavePrompt={(promptText) => {
            if (!genTarget.castId || !genTarget.outfitKey || !genTarget.emotion || !promptText) {
              return
            }
            const targetCastId = genTarget.castId
            const targetOutfit = genTarget.outfitKey
            const targetEmotion = genTarget.emotion
            onEdit((draft) => ({
              ...draft,
              cast: draft.cast.map((member) => {
                if (member.id !== targetCastId) return member
                const nextPrompts = { ...(member.emotionPrompts ?? {}) }
                const row = { ...(nextPrompts[targetOutfit] ?? {}) }
                row[targetEmotion] = promptText.slice(0, 280)
                nextPrompts[targetOutfit] = row
                return { ...member, emotionPrompts: nextPrompts }
              }),
            }))
          }}
          onClearAsset={
            genTarget.castId && genTarget.outfitKey && genTarget.emotion
              ? () => {
                  const targetCastId = genTarget.castId
                  const targetOutfit = genTarget.outfitKey
                  const targetEmotion = genTarget.emotion
                  if (!targetCastId || !targetOutfit || !targetEmotion) return
                  onEdit((draft) => ({
                    ...draft,
                    cast: draft.cast.map((member) => {
                      if (member.id !== targetCastId) return member
                      const nextMatrix = { ...(member.outfitSprites ?? {}) }
                      const row = { ...(nextMatrix[targetOutfit] ?? {}) }
                      delete row[targetEmotion]
                      nextMatrix[targetOutfit] = row
                      return { ...member, outfitSprites: nextMatrix }
                    }),
                  }))
                }
              : undefined
          }
          onApplyAsset={(assetId, label) => {
            if (genTarget.castId && genTarget.outfitKey && genTarget.emotion) {
              const targetCastId = genTarget.castId
              const targetOutfit = genTarget.outfitKey
              const targetEmotion = genTarget.emotion
              onEdit((draft) => ({
                ...draft,
                cast: draft.cast.map((member) => {
                  if (member.id !== targetCastId) return member
                  const nextMatrix = { ...(member.outfitSprites ?? {}) }
                  const row = { ...(nextMatrix[targetOutfit] ?? {}) }
                  row[targetEmotion] = [assetId]
                  nextMatrix[targetOutfit] = row
                  return {
                    ...member,
                    ...(targetOutfit === 'default' && targetEmotion === 'neutral'
                      ? { portrait: assetId as CreatedStory['cast'][number]['portrait'] }
                      : {}),
                    outfitSprites: nextMatrix,
                  }
                }),
              }))
            } else if (genTarget.bucket === 'cover') {
              onEdit((draft) => ({
                ...draft,
                cover: {
                  ...(draft.cover ?? {}),
                  backdrop: assetId as CreatedStory['scenes'][number]['backdrop'],
                },
                galleryCovers: [assetId, ...(draft.galleryCovers ?? [])].slice(0, 5),
              }))
            } else {
              const bucket = genTarget.bucket ?? 'backdrop'
              onEdit((draft) => ({
                ...draft,
                mediaAssets: [
                  ...(draft.mediaAssets ?? []),
                  {
                    id: `${bucket === 'situation_cg' ? 'cg' : 'bg'}-${Date.now().toString(36)}`,
                    name: label.slice(0, 60),
                    bucket,
                    assetId,
                    aiVisible: true,
                  },
                ].slice(0, 150),
              }))
            }
          }}
          onClose={() => setGenTarget(null)}
        />
      )}
    </div>
  )
}
