import { assetUrl } from '@ep/assets'
import {
  type CreatedStory,
  drawCoins,
  ownAsset,
  type PictureKind,
  type StoryMediaAsset,
} from '@ep/contracts'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  IconCoin,
  IconFilm,
  IconImage,
  IconSparkles,
  IconWand,
  IconX,
} from '../../ui/StudioIcons.tsx'
import { ownIn } from '../library/libraryApi.ts'
import { placeOrder, useDrawModels } from '../library/useDrawing.ts'
import { clipUrl, useClipModels, useFilming } from '../library/useFilming.ts'
import { useStudioContext } from './studioContext.ts'

/**
 * Purist-Inspired Spatial Media & Video Studio Board:
 * - Left: Visual board of all creator-generated images & clips (sized 384w thumbnails,
 *   `<video preload="none">`) with 1-click actions to assign to Scene, Character, or Iterate as Ref.
 * - Right: Contextual Inspector with searchable Image + Video models (including 8-coin Nano Fast Draft,
 *   Seedream 5.5, Nano Banana 3, GPT Image 2.6, Mischief 1 & Grok Video), up to 4 Reference Anchors,
 *   and instant auto-save to Library.
 */
export function PuristMediaBoard({
  onEdit,
}: {
  onEdit: (change: (draft: CreatedStory) => CreatedStory) => void
}) {
  const { t } = useTranslation('studio')
  const { library, story } = useStudioContext()
  const drawCatalog = useDrawModels()
  const clipCatalog = useClipModels()
  const imageModels = Array.isArray(drawCatalog) ? drawCatalog : []
  const videoModels = Array.isArray(clipCatalog) ? clipCatalog : []

  const [genMode, setGenMode] = useState<'image' | 'video'>('image')
  const [modelQuery, setModelQuery] = useState('')
  const [selectedImageModel, setSelectedImageModel] = useState('')
  const [selectedVideoModel, setSelectedVideoModel] = useState('')
  const [pictureKind, setPictureKind] = useState<PictureKind>('place')
  const [assetName, setAssetName] = useState('')
  const [wish, setWish] = useState('')
  const [refs, setRefs] = useState<Array<{ id: string; label: string }>>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  const filming = useFilming(() => {
    void library.refresh()
    setNotice(t('v4.board.savedToLibrary'))
  })

  const filteredImageModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase()
    if (!q) return imageModels
    return imageModels.filter(
      (m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q),
    )
  }, [imageModels, modelQuery])

  const filteredVideoModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase()
    if (!q) return videoModels
    return videoModels.filter(
      (m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q),
    )
  }, [videoModels, modelQuery])

  const activeImgModel =
    imageModels.find((m) => m.id === selectedImageModel) ?? imageModels[0] ?? null
  const activeVidModel =
    videoModels.find((m) => m.id === selectedVideoModel) ?? videoModels[0] ?? null

  const coinCost =
    genMode === 'image'
      ? activeImgModel
        ? drawCoins(activeImgModel, pictureKind, refs.length)
        : 0
      : (activeVidModel?.coins ?? 0)

  const owned = ownIn(library.state)
  const pictures = owned.pictures
  const clips = owned.clips

  const addRefFromAsset = (id: string, label: string) => {
    setRefs((prev) => (prev.some((r) => r.id === id) ? prev : [...prev.slice(0, 3), { id, label }]))
  }

  const applyAsBackdrop = (assetId: string, label: string) => {
    onEdit((draft) => {
      const nextMedia: StoryMediaAsset[] = [
        ...(draft.mediaAssets ?? []).filter((m) => m.assetId !== assetId),
        {
          id: `media-${Date.now().toString(36)}`,
          name: label.slice(0, 60) || 'Backdrop',
          bucket: 'backdrop',
          assetId,
          aiVisible: true,
        },
      ]
      const scenes = draft.scenes.map((sc, idx) =>
        idx === 0 ? { ...sc, backdrop: assetId as typeof sc.backdrop } : sc,
      )
      return { ...draft, mediaAssets: nextMedia, scenes }
    })
    setNotice(t('v4.board.appliedScene'))
  }

  const applyAsLeadPortrait = (assetId: string) => {
    onEdit((draft) => {
      if (draft.cast.length === 0) return draft
      return {
        ...draft,
        cast: draft.cast.map((c, idx) =>
          idx === 0 ? { ...c, portrait: assetId as typeof c.portrait } : c,
        ),
      }
    })
    setNotice(t('v4.board.appliedCast'))
  }

  const handleGenerate = async () => {
    if (!wish.trim()) return
    setErrMsg(null)
    setNotice(null)
    if (genMode === 'image') {
      if (!activeImgModel) return
      setBusy(true)
      try {
        const res = await placeOrder(
          'draw',
          {
            what: 'new',
            kind: pictureKind,
            name: (assetName.trim() || wish.trim()).slice(0, 40),
            wish: wish.trim().slice(0, 400),
            model: activeImgModel.id,
            refs: refs.map((r) => r.id),
          },
          crypto.randomUUID(),
        )
        if (typeof res === 'string') {
          setErrMsg(t('v4.launcher.startFailed'))
          return
        }
        await library.refresh()
        const id = ownAsset(res.id, pictureKind)
        addRefFromAsset(id, assetName.trim() || wish.trim().slice(0, 24))
        setNotice(t('v4.board.savedToLibrary'))
      } finally {
        setBusy(false)
      }
    } else {
      if (!activeVidModel) return
      const placeRef =
        refs[0]?.id ??
        story.scenes[0]?.backdrop ??
        story.cover?.backdrop ??
        'backdrop.classroom-r301'
      await filming.film({
        place: placeRef,
        name: (assetName.trim() || wish.trim()).slice(0, 40),
        wish: wish.trim().slice(0, 400),
        model: activeVidModel.id,
      })
    }
  }

  const isBusy = busy || filming.stage === 'filming'

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* Left Spatial Asset Board */}
      <div className="flex min-h-0 flex-col gap-5 overflow-y-auto bg-ink p-5 [scrollbar-width:thin]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lead font-semibold text-cream">{t('v4.board.heading')}</h3>
            <p className="text-caption text-cream/55">{t('v4.board.subtitle')}</p>
          </div>
          <span className="rounded-pill bg-cream/[0.06] px-3 py-1 font-mono text-micro text-cream/70 tabular-nums">
            {pictures.length} {t('v4.board.imagesLabel')} · {clips.length}{' '}
            {t('v4.board.clipsLabel')}
          </span>
        </div>

        {notice && (
          <div className="rounded-md border border-saved/30 bg-saved/10 px-3.5 py-2 text-caption text-saved">
            {notice}
          </div>
        )}

        {/* Generated Images Canvas */}
        {pictures.length === 0 && clips.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-card border border-dashed border-cream/15 bg-cream/[0.02] py-16 text-center">
            <IconSparkles size={24} className="text-marquee/70" />
            <p className="text-small font-medium text-cream/80">{t('v4.board.emptyTitle')}</p>
            <p className="max-w-sm text-caption text-cream/50">{t('v4.board.emptyHint')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 2xl:grid-cols-4">
            {pictures.map((pic) => {
              const id = ownAsset(pic.id, pic.kind)
              const thumb = assetUrl(id, 512)
              const isSelectedRef = refs.some((r) => r.id === id)
              return (
                <div
                  key={pic.id}
                  className={`group flex flex-col overflow-hidden rounded-card bg-ink-soft ring-1 transition-all ${
                    isSelectedRef ? 'ring-2 ring-marquee' : 'ring-cream/[0.1] hover:ring-cream/30'
                  }`}
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-ink">
                    <img
                      src={thumb}
                      alt={pic.name}
                      loading="lazy"
                      className="size-full object-cover object-top"
                    />
                    <span className="absolute top-2 left-2 rounded-pill bg-ink/80 px-2 py-0.5 text-micro text-cream/85 backdrop-blur-sm">
                      {pic.kind === 'character'
                        ? t('v4.board.kindCharacter')
                        : t('v4.board.kindPlace')}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2 p-2.5">
                    <span className="truncate text-caption font-medium text-cream">{pic.name}</span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => addRefFromAsset(id, pic.name)}
                        className="cursor-pointer rounded-sm bg-cream/[0.08] px-2 py-1 text-micro text-cream/85 hover:bg-marquee hover:text-ink"
                      >
                        {t('v4.board.useAsRef')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          pic.kind === 'character'
                            ? applyAsLeadPortrait(id)
                            : applyAsBackdrop(id, pic.name)
                        }
                        className="cursor-pointer rounded-sm bg-cream/[0.08] px-2 py-1 text-micro text-cream/85 hover:bg-cream hover:text-ink"
                      >
                        {pic.kind === 'character' ? t('v4.board.useCast') : t('v4.board.useScene')}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}

            {clips.map((clip) => (
              <div
                key={clip.id}
                className="flex flex-col overflow-hidden rounded-card bg-ink-soft ring-1 ring-cream/[0.1]"
              >
                <div className="relative aspect-video w-full bg-ink">
                  <video
                    src={clipUrl(`clip.${clip.id}`)}
                    preload="none"
                    controls
                    playsInline
                    className="size-full object-cover"
                  >
                    <track kind="captions" />
                  </video>
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5">
                  <span className="truncate text-caption font-medium text-cream">{clip.name}</span>
                  <span className="rounded-pill bg-marquee/15 px-2 py-0.5 text-micro text-marquee">
                    MP4
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right Contextual Inspector (Purist Style) */}
      <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto border-t border-cream/[0.08] bg-ink-soft/45 p-4 [scrollbar-width:thin] xl:border-t-0 xl:border-l">
        {/* Mode Switcher: Image vs Video */}
        <div className="grid grid-cols-2 rounded-md bg-ink p-0.5">
          <button
            type="button"
            onClick={() => setGenMode('image')}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-sm py-1.5 text-caption font-medium ${
              genMode === 'image' ? 'bg-cream/[0.14] text-cream' : 'text-cream/55 hover:text-cream'
            }`}
          >
            <IconImage size={14} />
            {t('v4.board.modeImage')}
          </button>
          <button
            type="button"
            onClick={() => setGenMode('video')}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-sm py-1.5 text-caption font-medium ${
              genMode === 'video' ? 'bg-cream/[0.14] text-cream' : 'text-cream/55 hover:text-cream'
            }`}
          >
            <IconFilm size={14} />
            {t('v4.board.modeVideo')}
          </button>
        </div>

        {/* Searchable Model Picker */}
        <div className="flex flex-col gap-2">
          <input
            value={modelQuery}
            onChange={(e) => setModelQuery(e.target.value)}
            placeholder={t('v4.board.searchModel')}
            className="h-8 rounded-sm bg-ink px-2.5 text-caption text-cream placeholder:text-cream/40 focus:outline-none"
          />
          <div className="flex max-h-36 flex-col gap-1 overflow-y-auto [scrollbar-width:thin]">
            {genMode === 'image'
              ? filteredImageModels.map((m) => {
                  const active = activeImgModel?.id === m.id
                  const price = drawCoins(m, pictureKind, refs.length)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedImageModel(m.id)}
                      className={`flex cursor-pointer items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-caption transition-colors ${
                        active
                          ? 'bg-marquee/20 text-cream ring-1 ring-marquee'
                          : 'bg-ink/70 text-cream/75 hover:bg-cream/[0.08]'
                      }`}
                    >
                      <span className="truncate font-medium">{m.name}</span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-micro text-marquee tabular-nums">
                        <IconCoin size={11} />
                        {price}
                      </span>
                    </button>
                  )
                })
              : filteredVideoModels.map((m) => {
                  const active = activeVidModel?.id === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedVideoModel(m.id)}
                      className={`flex cursor-pointer items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-caption transition-colors ${
                        active
                          ? 'bg-marquee/20 text-cream ring-1 ring-marquee'
                          : 'bg-ink/70 text-cream/75 hover:bg-cream/[0.08]'
                      }`}
                    >
                      <span className="truncate font-medium">{m.name}</span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-micro text-marquee tabular-nums">
                        <IconCoin size={11} />
                        {m.coins}
                      </span>
                    </button>
                  )
                })}
          </div>
        </div>

        {/* Image Kind Toggle */}
        {genMode === 'image' && (
          <div className="grid grid-cols-2 gap-1.5">
            {(['place', 'character'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPictureKind(k)}
                className={`cursor-pointer rounded-sm py-1.5 text-micro font-medium ${
                  pictureKind === k
                    ? 'bg-cream text-ink'
                    : 'bg-ink/80 text-cream/65 hover:text-cream'
                }`}
              >
                {k === 'character' ? t('v4.board.kindCharacter') : t('v4.board.kindPlace')}
              </button>
            ))}
          </div>
        )}

        {/* Reference Anchors (0/4) */}
        <div className="flex flex-col gap-1.5">
          <span className="text-micro font-medium text-cream/65">
            {t('v4.board.inputsLabel', { count: refs.length, max: genMode === 'video' ? 2 : 4 })}
          </span>
          {refs.length === 0 ? (
            <p className="rounded-sm bg-ink/60 px-2.5 py-2 text-micro text-cream/45">
              {t('v4.board.inputsEmpty')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {refs.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1 rounded-pill bg-marquee/15 px-2.5 py-0.5 text-micro text-marquee"
                >
                  <span className="max-w-28 truncate">{r.label}</span>
                  <button
                    type="button"
                    aria-label={t('close')}
                    onClick={() => setRefs((prev) => prev.filter((x) => x.id !== r.id))}
                    className="cursor-pointer hover:text-cream"
                  >
                    <IconX size={10} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Name & Prompt */}
        <div className="flex flex-col gap-2">
          <input
            value={assetName}
            onChange={(e) => setAssetName(e.target.value)}
            maxLength={40}
            placeholder={t('v4.board.namePlaceholder')}
            className="h-9 rounded-sm bg-ink px-2.5 text-caption text-cream placeholder:text-cream/40 focus:outline-none"
          />
          <textarea
            rows={4}
            value={wish}
            onChange={(e) => setWish(e.target.value)}
            maxLength={400}
            placeholder={t('v4.board.wishPlaceholder')}
            className="w-full rounded-sm bg-ink p-2.5 text-caption text-cream placeholder:text-cream/40 focus:outline-none"
          />
        </div>

        {errMsg && <p className="text-micro text-onair">{errMsg}</p>}

        <button
          type="button"
          disabled={!wish.trim() || isBusy}
          onClick={() => void handleGenerate()}
          className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee text-small font-semibold text-ink transition-opacity hover:opacity-95 disabled:opacity-40"
        >
          <IconWand size={15} />
          <span>{isBusy ? t('v4.board.generating') : t('v4.board.generateBtn')}</span>
          <span className="inline-flex items-center gap-0.5 rounded-pill bg-ink/15 px-2 py-0.5 font-mono text-micro tabular-nums">
            <IconCoin size={11} />
            {coinCost}
          </span>
        </button>
      </aside>
    </div>
  )
}
