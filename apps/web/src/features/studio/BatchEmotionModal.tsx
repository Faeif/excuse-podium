import {
  type CreatedStory,
  drawCoins,
  MATRIX_EMOTION_IDS,
  type MatrixEmotionId,
  ownAsset,
} from '@ep/contracts'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MakerLogo } from '../../ui/Logo.tsx'
import { makerOf } from '../../ui/makers.ts'
import { IconCheck, IconCoin, IconSparkles, IconX } from '../../ui/StudioIcons.tsx'
import { placeOrder, useDrawModels } from '../library/useDrawing.ts'

const DEFAULT_BATCH_SLOTS: readonly MatrixEmotionId[] = ['happy', 'blush', 'angry', 'shocked']

/**
 * Sequential Batch Expression Generator with Per-Slot Editable Prompts:
 * - Creator picks any subset of the 8 emotions (defaults to empty core slots)
 * - Edits a custom prompt per emotion (prefilled from saved `emotionPrompts` or character bio + emotion chips)
 * - Locks face & outfit to the character's primary portrait + Style Bible
 * - Runs 1 slot at a time so users see progress live, can stop anytime, and are only charged for successful slots.
 */
export function BatchEmotionModal({
  story,
  castMember,
  outfitKey = 'default',
  onApplySlot,
  onClose,
}: {
  story: CreatedStory
  castMember: CreatedStory['cast'][number]
  outfitKey?: string | undefined
  onApplySlot: (emotion: MatrixEmotionId, assetId: string, promptText: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation('studio')
  const drawCatalog = useDrawModels()
  const models = Array.isArray(drawCatalog) ? drawCatalog : []
  const [selectedModel, setSelectedModel] = useState('')

  const existingRow = castMember.outfitSprites?.[outfitKey] ?? {}
  const savedPrompts = castMember.emotionPrompts?.[outfitKey] ?? {}

  const [selected, setSelected] = useState<Record<MatrixEmotionId, boolean>>(() => {
    const map = {} as Record<MatrixEmotionId, boolean>
    for (const em of MATRIX_EMOTION_IDS) {
      const hasArt =
        (existingRow[em]?.length ?? 0) > 0 || (outfitKey === 'default' && em === 'neutral')
      map[em] = !hasArt && DEFAULT_BATCH_SLOTS.includes(em)
    }
    return map
  })

  const [prompts, setPrompts] = useState<Record<MatrixEmotionId, string>>(() => {
    const map = {} as Record<MatrixEmotionId, string>
    for (const em of MATRIX_EMOTION_IDS) {
      const saved = savedPrompts[em]?.trim()
      if (saved) {
        map[em] = saved
        continue
      }
      const rawChips = t(`v7.cast.chips.${em}`, { returnObjects: true })
      const firstChip = Array.isArray(rawChips) && rawChips[0] ? String(rawChips[0]) : em
      map[em] = `${firstChip}${castMember.about ? ` — ${castMember.about.slice(0, 90)}` : ''}`
    }
    return map
  })

  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number; slot: string } | null>(
    null,
  )
  const [doneSlots, setDoneSlots] = useState<Partial<Record<MatrixEmotionId, 'ok' | 'fail'>>>({})
  const [errMsg, setErrMsg] = useState<string | null>(null)
  const stopRef = useRef(false)

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModel) ?? models[0],
    [models, selectedModel],
  )
  const validDrawRefs = useMemo(
    () =>
      [castMember.portrait, ...(story.styleBible?.referenceAssetIds ?? [])]
        .filter((id): id is string => Boolean(id) && !id.startsWith('cas.'))
        .slice(0, 4),
    [castMember.portrait, story.styleBible?.referenceAssetIds],
  )
  const perSlotCoins = activeModel ? drawCoins(activeModel, 'character', validDrawRefs.length) : 15
  const checkedEmotions = MATRIX_EMOTION_IDS.filter((em) => selected[em])
  const totalCoins = checkedEmotions.length * perSlotCoins

  const runBatch = async () => {
    if (!activeModel || checkedEmotions.length === 0 || running) return
    stopRef.current = false
    setRunning(true)
    setErrMsg(null)
    setDoneSlots({})
    const styleNote = story.styleBible?.visualDna
      ? `Style: ${story.styleBible.visualDna.artStyle}, ${story.styleBible.visualDna.lighting}. `
      : ''
    let completed = 0
    for (const em of checkedEmotions) {
      if (stopRef.current) break
      setProgress({ done: completed, total: checkedEmotions.length, slot: t(`v4.emotions.${em}`) })
      const slotDetail = (prompts[em] ?? '').trim()
      const finalWish =
        `${styleNote}${castMember.name}, ${em} expression, ${outfitKey === 'default' ? 'same outfit' : outfitKey}. ${slotDetail}`.slice(
          0,
          395,
        )
      const outcome = await placeOrder(
        'draw',
        {
          what: 'new',
          kind: 'character',
          name: `${castMember.name} (${em})`.slice(0, 40),
          wish: finalWish,
          model: activeModel.id,
          refs: validDrawRefs,
        },
        crypto.randomUUID(),
      )
      if (typeof outcome === 'string') {
        setDoneSlots((prev) => ({ ...prev, [em]: 'fail' }))
        if (outcome === 'no-coins') {
          setErrMsg(t('v4.launcher.needCoins', { coins: perSlotCoins }))
          break
        }
        continue
      }
      const assetId = ownAsset(outcome.id, 'character')
      onApplySlot(em, assetId, slotDetail)
      completed += 1
      setDoneSlots((prev) => ({ ...prev, [em]: 'ok' }))
      setSelected((prev) => ({ ...prev, [em]: false }))
    }
    setProgress({ done: completed, total: checkedEmotions.length, slot: '' })
    setRunning(false)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('v7.cast.batchTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-cream/[0.15] bg-ink-soft shadow-stage">
        <div className="flex items-center justify-between gap-3 border-b border-cream/[0.08] px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-small font-semibold text-cream">
              {t('v7.cast.batchTitle')} · {castMember.name}
            </h3>
            <p className="truncate text-micro text-cream/55">{t('v7.cast.batchSubtitle')}</p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            aria-label={t('close')}
            className="cursor-pointer rounded-sm p-1.5 text-cream/60 hover:bg-cream/[0.08] hover:text-cream disabled:opacity-35"
          >
            <IconX size={16} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5 [scrollbar-width:thin]">
          {/* Model Row */}
          {models.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {models.slice(0, 4).map((m) => {
                const active = activeModel?.id === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={running}
                    onClick={() => setSelectedModel(m.id)}
                    className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-md px-2.5 py-2 text-left text-micro transition-colors ${
                      active
                        ? 'bg-cream/[0.14] text-cream ring-1 ring-marquee'
                        : 'bg-ink/70 text-cream/65 ring-1 ring-cream/[0.08] hover:text-cream'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <MakerLogo
                        maker={makerOf({ id: m.id, name: m.name })}
                        className="size-3.5 shrink-0"
                      />
                      <span className="truncate font-medium">{m.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-marquee tabular-nums">
                      {drawCoins(m, 'character', validDrawRefs.length)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {/* 8 Emotion Rows with Individual Editable Prompts */}
          <div className="flex flex-col gap-2">
            {MATRIX_EMOTION_IDS.map((em) => {
              const isChecked = selected[em]
              const status = doneSlots[em]
              return (
                <div
                  key={em}
                  className={`flex items-center gap-3 rounded-md border px-3 py-2 transition-colors ${
                    isChecked
                      ? 'border-marquee/40 bg-cream/[0.04]'
                      : 'border-cream/[0.07] bg-ink/50 opacity-70'
                  }`}
                >
                  <label className="flex w-24 shrink-0 cursor-pointer items-center gap-2 text-caption font-medium text-cream">
                    <input
                      type="checkbox"
                      disabled={running}
                      checked={isChecked}
                      onChange={(e) => setSelected((prev) => ({ ...prev, [em]: e.target.checked }))}
                      className="accent-marquee"
                    />
                    <span className="truncate">{t(`v4.emotions.${em}`)}</span>
                  </label>
                  <input
                    value={prompts[em] ?? ''}
                    disabled={running}
                    maxLength={280}
                    onChange={(e) => setPrompts((prev) => ({ ...prev, [em]: e.target.value }))}
                    placeholder={t('v7.cast.emotionPromptPlaceholder')}
                    className="h-8 min-w-0 flex-1 rounded-sm bg-ink px-2.5 text-micro text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-marquee focus:outline-none disabled:opacity-60"
                  />
                  {status === 'ok' && <IconCheck size={15} className="shrink-0 text-saved" />}
                  {status === 'fail' && <IconX size={15} className="shrink-0 text-onair" />}
                </div>
              )
            })}
          </div>

          {progress && (
            <div className="rounded-md bg-marquee/10 px-3.5 py-2 text-caption font-medium text-marquee">
              {running
                ? t('v7.cast.batchRunning', progress)
                : t('v7.cast.batchDone', { done: progress.done })}
            </div>
          )}
          {errMsg && <p className="text-caption text-onair">{errMsg}</p>}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-cream/[0.08] px-5 py-3">
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="h-10 cursor-pointer rounded-pill bg-cream/[0.08] px-4 text-caption text-cream hover:bg-cream/[0.14] disabled:opacity-40"
          >
            {t('close')}
          </button>
          {running ? (
            <button
              type="button"
              onClick={() => {
                stopRef.current = true
              }}
              className="h-10 cursor-pointer rounded-pill bg-onair/20 px-5 text-caption font-semibold text-onair hover:bg-onair/30"
            >
              {t('v7.cast.batchStop')}
            </button>
          ) : (
            <button
              type="button"
              disabled={checkedEmotions.length === 0 || !activeModel}
              onClick={() => void runBatch()}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-5 text-caption font-semibold text-ink transition-opacity hover:opacity-95 disabled:opacity-40"
            >
              <IconSparkles size={14} />
              <span>
                {t('v7.cast.batchStart', { count: checkedEmotions.length, coins: totalCoins })}
              </span>
              <IconCoin size={12} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
