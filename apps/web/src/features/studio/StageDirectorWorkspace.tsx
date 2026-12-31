import {
  autoArrangeSceneThings,
  autoArrangeStageStand,
  findStageLayoutIssues,
  STAGE_SAFE_ZONE,
} from '@ep/contracts'
import { stageLine } from '@ep/contracts/story-edit'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconCheck, IconSparkles, IconStage } from '../../ui/StudioIcons.tsx'
import { DirectPanel } from './DirectPanel.tsx'
import { StudioStage } from './StudioStage.tsx'
import { chosen, chosenLine, useStudioContext } from './studioContext.ts'

/**
 * Unified Tab 2: Stage Director (`กำกับเวที`)
 * - Brings direct drag/scale/rotate character & prop blocking (`StudioStage`), 9-spot staging,
 *   keyframe motion, camera shots, SFX, BGM, and voice direction into the obsidian Studio v5.
 * - Includes toggleable 390px Safe-Zone guides + deterministic `findStageLayoutIssues` linter
 *   with 1-click Auto-Arrange.
 */
export function StageDirectorWorkspace({
  selectedSceneId,
  onSelectScene,
}: {
  selectedSceneId?: string | undefined
  onSelectScene?: ((sceneId: string) => void) | undefined
}) {
  const { t } = useTranslation('studio')
  const studio = useStudioContext()
  const { story, edit, spot, goTo } = studio
  const [showSafeZone, setShowSafeZone] = useState(true)

  // Keep studio spot synchronized with active scene and ensure directing inspector is active
  useEffect(() => {
    const targetScene =
      selectedSceneId && story.scenes.some((s) => s.id === selectedSceneId)
        ? selectedSceneId
        : (story.scenes[0]?.id ?? '')
    goTo({
      tab: 'scenes',
      ...(targetScene ? { scene: targetScene } : {}),
      directing: spot.directing ?? 'stand',
    })
  }, [selectedSceneId, story.scenes, spot.directing, goTo])

  const { scene } = chosen(studio)
  const { lines, at } = chosenLine(studio)
  const allIssues = useMemo(() => findStageLayoutIssues(story), [story])
  const sceneIssues = useMemo(
    () => allIssues.filter((i) => i.sceneId === scene.id),
    [allIssues, scene.id],
  )

  const handleAutoArrange = () => {
    const activeCastIds = [...new Set(scene.lines.map((l) => l.who).filter(Boolean) as string[])]
    const stand = autoArrangeStageStand(
      activeCastIds.length > 0 ? activeCastIds : story.cast.slice(0, 3).map((c) => c.id),
    )
    edit((draft) => {
      const nextScenes = draft.scenes.map((sc) =>
        sc.id === scene.id && sc.things?.length
          ? { ...sc, things: autoArrangeSceneThings(sc.things) }
          : sc,
      )
      const withThings = { ...draft, scenes: nextScenes }
      const activeLine = scene.lines[at]
      if (!activeLine) return withThings
      return stageLine('scene', scene.id, at, { ...(activeLine.stage ?? {}), stand })(withThings)
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink">
      {/* Compact Director Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-cream/[0.08] px-4 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-cream">
            <IconStage size={15} className="text-marquee" />
            {t('v4.tabs.stage')}
          </span>
          <select
            aria-label={t('v4.preview.jumpScene')}
            value={scene.id}
            onChange={(e) => {
              const id = e.target.value
              onSelectScene?.(id)
              goTo({ scene: id, line: 0 })
            }}
            className="h-8 max-w-48 truncate rounded-sm bg-cream/[0.06] px-2.5 text-caption text-cream focus:outline-none"
          >
            {story.scenes.map((sc, idx) => (
              <option key={sc.id} value={sc.id} className="bg-ink text-cream">
                {idx + 1}. {sc.name}
              </option>
            ))}
          </select>
          <select
            aria-label={t('v4.stage.lineSelect')}
            value={at}
            onChange={(e) => goTo({ line: Number(e.target.value) })}
            className="h-8 max-w-44 truncate rounded-sm bg-cream/[0.06] px-2.5 text-caption text-cream focus:outline-none"
          >
            {lines.map((ln, idx) => (
              <option
                key={`${scene.id}-${ln.who ?? 'n'}-${ln.say.slice(0, 20)}-${lines.indexOf(ln)}`}
                value={idx}
                className="bg-ink text-cream"
              >
                #{idx + 1}: {(ln.say || t('empty.line')).slice(0, 26)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={showSafeZone}
            onClick={() => setShowSafeZone((v) => !v)}
            className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
              showSafeZone
                ? 'bg-marquee/20 text-marquee ring-1 ring-marquee/40'
                : 'bg-cream/[0.06] text-cream/65 hover:text-cream'
            }`}
          >
            {t('v4.stage.safeZoneToggle')}
          </button>

          <button
            type="button"
            onClick={handleAutoArrange}
            className="inline-flex cursor-pointer items-center gap-1 rounded-pill bg-cream/[0.08] px-2.5 py-1 text-micro font-medium text-cream transition-colors hover:bg-cream/[0.15]"
          >
            <IconSparkles size={12} />
            {t('v4.stage.autoArrange')}
          </button>

          <span
            className={`inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-micro font-medium tabular-nums ${
              sceneIssues.length === 0
                ? 'bg-saved/15 text-saved'
                : 'bg-onair/20 text-onair ring-1 ring-onair/40'
            }`}
          >
            {sceneIssues.length === 0 ? (
              <>
                <IconCheck size={12} />
                {t('v4.stage.layoutClean')}
              </>
            ) : (
              t('v4.stage.layoutIssues', { count: sceneIssues.length })
            )}
          </span>
        </div>
      </div>

      {/* Main Split: Live Interactive Stage + Obsidian Director Controls */}
      <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Stage Canvas + Optional Safe-Zone No-Go Guides */}
        <div className="relative flex min-h-64 flex-col overflow-hidden border-b border-cream/[0.08] bg-ink xl:border-r xl:border-b-0">
          <div className="relative flex min-h-0 flex-1 flex-col">
            <StudioStage />
            {showSafeZone && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
              >
                {/* Top HUD No-Go Zone */}
                <div
                  style={{ height: `${STAGE_SAFE_ZONE.topHudPct}%` }}
                  className="absolute inset-x-0 top-0 flex items-end justify-center border-b border-dashed border-onair/60 bg-onair/[0.07] pb-0.5 text-micro text-onair/80"
                >
                  {t('v4.stage.topNoGo')}
                </div>
                {/* Bottom Dialogue & Choice No-Go Zone */}
                <div
                  style={{ height: `${100 - STAGE_SAFE_ZONE.bottomDialoguePct}%` }}
                  className="absolute inset-x-0 bottom-0 flex items-start justify-center border-t border-dashed border-marquee/60 bg-marquee/[0.06] pt-0.5 text-micro text-marquee/80"
                >
                  {t('v4.stage.bottomNoGo')}
                </div>
                {/* Left / Right 390px Crop Margin */}
                <div
                  style={{ width: `${STAGE_SAFE_ZONE.edgeMarginPct}%` }}
                  className="absolute inset-y-0 left-0 border-r border-dashed border-cream/25 bg-ink/15"
                />
                <div
                  style={{ width: `${STAGE_SAFE_ZONE.edgeMarginPct}%` }}
                  className="absolute inset-y-0 right-0 border-l border-dashed border-cream/25 bg-ink/15"
                />
              </div>
            )}
          </div>

          {sceneIssues.length > 0 && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-onair/25 bg-onair/[0.08] px-4 py-2 text-micro text-cream/85">
              <span className="truncate">{sceneIssues[0]?.detail}</span>
              <button
                type="button"
                onClick={handleAutoArrange}
                className="shrink-0 cursor-pointer rounded-pill bg-onair px-2.5 py-0.5 font-semibold text-cream hover:opacity-90"
              >
                {t('v4.stage.fixNow')}
              </button>
            </div>
          )}
        </div>

        {/* Right Directing Controls (Stand, Moves, Camera, Effects, SFX/BGM, Voice) */}
        <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto bg-ink p-4 [scrollbar-width:thin]">
          <DirectPanel />
        </aside>
      </div>
    </div>
  )
}
