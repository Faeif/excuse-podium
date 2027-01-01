import { assetUrl, hasAsset } from '@ep/assets'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../ui/index.ts'

export interface CanvasCardData {
  id: string
  zone: 'asset' | 'graph'
  kind: 'cast' | 'cg' | 'backdrop' | 'event' | 'scene'
  title: string
  subtitle?: string
  badge?: string
  imageUrl?: string
  assetId?: string
  refs?: string[]
  prompt?: string
  videoUrl?: string
  nodeId?: string
}

const ASPECT_RATIOS = ['2:3', '16:9', '1:1', '3:4', '9:16'] as const
const MEDIA_MODELS = [
  { id: 'nano-banana-pro', label: 'Pro Anime / Manhwa', coins: 6 },
  { id: 'nano-banana-2', label: 'Fast Draft', coins: 3 },
  { id: 'veo-3-fast', label: 'Cinema Video Cutscene', coins: 20 },
] as const

/**
 * Purist-style Right Model & Reference Inspector for the 120fps Studio Canvas.
 * Lets creators inspect visual Reference Anchors (Refs 1-4), pick models/aspect ratios,
 * edit Event Node director briefs / video URLs, and regenerate directly via Studio AI.
 */
export function CanvasInspector({
  card,
  allAssetCards,
  canAskAi,
  onAskAi,
  onUpdateEventNode,
  onPlayStory,
}: {
  card: CanvasCardData | null
  allAssetCards: readonly CanvasCardData[]
  canAskAi: boolean
  onAskAi: (prompt: string) => void
  onUpdateEventNode?: (
    nodeId: string,
    patch: { title?: string; directorBrief?: string; videoUrl?: string | null },
  ) => void
  onPlayStory: () => void
}) {
  const { t } = useTranslation('studio')
  const [modelId, setModelId] = useState<string>(MEDIA_MODELS[0].id)
  const [aspectRatio, setAspectRatio] = useState<string>('2:3')
  const [transparent, setTransparent] = useState(true)
  const [customPrompt, setCustomPrompt] = useState('')
  const [selectedRefs, setSelectedRefs] = useState<string[]>([])

  if (!card) {
    return (
      <aside className="flex h-full w-80 shrink-0 flex-col justify-center gap-3 border-l border-cream/10 bg-ink-soft/75 p-5 text-center max-lg:hidden">
        <strong className="font-display text-label font-black text-cream">
          {t('canvas.inspectorTitle')}
        </strong>
        <p className="text-caption leading-relaxed text-cream-dim">{t('canvas.inspectorEmpty')}</p>
      </aside>
    )
  }

  const isAsset = card.zone === 'asset'
  const effectiveRefs = selectedRefs.length > 0 ? selectedRefs : (card.refs ?? [])

  const toggleRef = (aid: string) => {
    setSelectedRefs((prev) => {
      const base = prev.length > 0 ? prev : (card.refs ?? [])
      if (base.includes(aid)) return base.filter((x) => x !== aid)
      if (base.length >= 4) return [...base.slice(1), aid]
      return [...base, aid]
    })
  }

  const triggerRegenerate = () => {
    const refText = effectiveRefs.length > 0 ? ` using refs [${effectiveRefs.join(', ')}]` : ''
    const promptBody = customPrompt.trim() || card.prompt || card.title
    const toolName = modelId === 'veo-3-fast' ? 'film_clip' : 'edit_picture'
    onAskAi(
      `Use ${toolName} with model=${modelId}, aspect_ratio=${aspectRatio}${
        transparent && card.kind === 'cast' ? ', transparent=true' : ''
      }${refText} for "${card.title}": ${promptBody}`,
    )
  }

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l border-cream/10 bg-ink-soft/85 p-4 [scrollbar-width:thin]">
      <header className="flex flex-col gap-1 border-b border-cream/10 pb-3">
        <span className="font-mono text-micro font-bold tracking-wider text-marquee uppercase">
          {card.badge ?? card.kind}
        </span>
        <h2 className="font-display text-lead font-black text-cream">{card.title}</h2>
        {card.assetId && (
          <code className="truncate font-mono text-micro text-cream-dim">{card.assetId}</code>
        )}
      </header>

      {card.imageUrl && (
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-card border border-cream/15 bg-ink">
          <img
            src={card.imageUrl}
            alt={card.title}
            className={`size-full ${card.kind === 'cast' ? 'object-contain object-top' : 'object-cover'}`}
          />
        </div>
      )}

      {isAsset ? (
        <>
          {/* Model Selector with Coin Badges */}
          <div className="flex flex-col gap-1.5">
            <span className="text-micro font-bold text-cream-dim">{t('canvas.modelLabel')}</span>
            <div className="flex flex-col gap-1.5">
              {MEDIA_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModelId(m.id)}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-caption transition-colors ${
                    modelId === m.id
                      ? 'border-marquee bg-marquee/15 font-bold text-cream'
                      : 'border-cream/15 bg-ink text-cream-dim hover:border-cream/40'
                  }`}
                >
                  <span>{m.label}</span>
                  <span className="rounded-pill bg-ink-soft px-2 py-0.5 font-mono text-micro text-marquee">
                    {m.coins}c
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Visual Reference Anchors (Refs 1-4) */}
          <div className="flex flex-col gap-1.5">
            <span className="text-micro font-bold text-cream-dim">
              {t('canvas.refsLabel')} ({effectiveRefs.length}/4)
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {allAssetCards.slice(0, 8).map((refCard) => {
                const aid = refCard.assetId ?? refCard.id
                const active = effectiveRefs.includes(aid)
                const thumb = refCard.imageUrl ?? (hasAsset(aid) ? assetUrl(aid, 256) : undefined)
                return (
                  <button
                    key={refCard.id}
                    type="button"
                    title={refCard.title}
                    onClick={() => toggleRef(aid)}
                    className={`relative aspect-square cursor-pointer overflow-hidden rounded-lg border-2 transition-all ${
                      active
                        ? 'border-marquee ring-2 ring-marquee/35'
                        : 'border-cream/15 opacity-65 hover:opacity-100'
                    }`}
                  >
                    {thumb && (
                      <img src={thumb} alt={refCard.title} className="size-full object-cover" />
                    )}
                    {active && (
                      <span className="absolute top-0.5 right-0.5 rounded bg-marquee px-1 font-mono text-micro font-black text-ink">
                        {effectiveRefs.indexOf(aid) + 1}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Aspect Ratio + Transparent Toggle */}
          <div className="flex flex-col gap-1.5">
            <span className="text-micro font-bold text-cream-dim">{t('canvas.aspectLabel')}</span>
            <div className="flex flex-wrap gap-1">
              {ASPECT_RATIOS.map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => setAspectRatio(ar)}
                  className={`cursor-pointer rounded-md border px-2 py-1 font-mono text-micro font-bold ${
                    aspectRatio === ar
                      ? 'border-marquee bg-marquee text-ink'
                      : 'border-cream/15 bg-ink text-cream-dim hover:text-cream'
                  }`}
                >
                  {ar}
                </button>
              ))}
            </div>
          </div>

          {card.kind === 'cast' && (
            <label className="flex cursor-pointer items-center gap-2 text-caption text-cream-dim">
              <input
                type="checkbox"
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
              />
              <span>{t('canvas.transparentLabel')}</span>
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-micro font-bold text-cream-dim">{t('canvas.promptLabel')}</span>
            <textarea
              rows={3}
              value={customPrompt || card.prompt || ''}
              onChange={(e) => setCustomPrompt(e.target.value)}
              className="rounded-card border border-cream/20 bg-ink p-2.5 text-caption text-cream focus-visible:border-marquee focus-visible:outline-none"
            />
          </label>

          {canAskAi && (
            <Button variant="primary" size="sm" onClick={triggerRegenerate}>
              {t('canvas.regenerate')}
            </Button>
          )}
        </>
      ) : (
        <>
          {/* Event-Graph Node Editor */}
          {card.nodeId &&
            onUpdateEventNode &&
            (() => {
              const targetNodeId = card.nodeId
              return (
                <>
                  <label className="flex flex-col gap-1">
                    <span className="text-micro font-bold text-cream-dim">
                      {t('canvas.nodeTitleLabel')}
                    </span>
                    <input
                      value={card.title}
                      onChange={(e) => onUpdateEventNode(targetNodeId, { title: e.target.value })}
                      className="min-h-10 rounded-card border border-cream/20 bg-ink px-3 text-small text-cream focus-visible:border-marquee focus-visible:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-micro font-bold text-cream-dim">
                      {t('canvas.nodeBriefLabel')}
                    </span>
                    <textarea
                      rows={5}
                      value={card.prompt ?? ''}
                      onChange={(e) =>
                        onUpdateEventNode(targetNodeId, { directorBrief: e.target.value })
                      }
                      className="rounded-card border border-cream/20 bg-ink p-2.5 text-caption leading-relaxed text-cream focus-visible:border-marquee focus-visible:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-micro font-bold text-cream-dim">
                      {t('canvas.nodeVideoLabel')}
                    </span>
                    <input
                      value={card.videoUrl ?? ''}
                      placeholder="/files/video/intro.mp4 or own.clip.xxx"
                      onChange={(e) =>
                        onUpdateEventNode(targetNodeId, {
                          videoUrl: e.target.value.trim() || null,
                        })
                      }
                      className="min-h-10 rounded-card border border-cream/20 bg-ink px-3 font-mono text-micro text-cream focus-visible:border-marquee focus-visible:outline-none"
                    />
                  </label>
                </>
              )
            })()}
          <Button variant="primary" size="sm" onClick={onPlayStory}>
            ▶ {t('canvas.playFromNode')}
          </Button>
        </>
      )}
    </aside>
  )
}
