import { BUILD_JOB_STAGES, type BuildJobStage, type StoryBuildJobSnapshot } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { IconCheck, IconCoin, IconSparkles } from '../../ui/StudioIcons.tsx'

const ACTIVE_STAGES: readonly Exclude<BuildJobStage, 'done'>[] = [
  'outline',
  'cast_anchors',
  'art_factory',
  'act_scripts',
  'voice_pair',
  'quality_audit',
]

export function computeBuildPercent(job: StoryBuildJobSnapshot): number {
  if (job.status === 'completed' || job.stage === 'done') return 100
  if (job.status === 'failed' || job.status === 'cancelled') return 0
  const stageIdx = Math.max(0, BUILD_JOB_STAGES.indexOf(job.stage))
  const doneCount = job.tracks.filter((t) => t.status === 'done').length
  const base = Math.max(stageIdx, doneCount)
  // Smooth percentage mapping across 6 stages (10% -> 94% while running)
  return Math.min(94, Math.max(8, Math.round(10 + (base / ACTIVE_STAGES.length) * 84)))
}

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
 * Full-Screen Lovable / Frontia-grade Animated Build Progress Theater:
 * Replaces an empty blank Studio while AI builds the world so creators ALWAYS see:
 * - Animated gradient progress bar (0% -> 100%) + live elapsed timer
 * - Live 6-stage checklist with real backend details
 * - Explicit coin escrow guarantee (100% auto-refund on failure)
 */
export function BuildProgressTheater({
  job,
  onEnterStudio,
}: {
  job: StoryBuildJobSnapshot
  onEnterStudio?: (() => void) | undefined
}) {
  const { t } = useTranslation('studio')
  const [elapsedSec, setElapsedSec] = useState(0)
  const [visualPct, setVisualPct] = useState(() => computeBuildPercent(job))

  useEffect(() => {
    if (job.status !== 'queued' && job.status !== 'running') return
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [job.status])

  // Gentle sub-stage interpolation so the bar visibly moves smoothly while LLM/art renders
  const targetPct = computeBuildPercent(job)
  useEffect(() => {
    setVisualPct((prev) => (job.status === 'completed' ? 100 : Math.max(prev, targetPct)))
    if (job.status !== 'running' && job.status !== 'queued') return
    const ceiling = Math.min(96, targetPct + 12)
    const trickle = window.setInterval(() => {
      setVisualPct((prev) => (prev < ceiling ? prev + 1 : prev))
    }, 1600)
    return () => window.clearInterval(trickle)
  }, [targetPct, job.status])

  const isFailed = job.status === 'failed' || job.status === 'cancelled'
  const isDone = job.status === 'completed'

  return (
    <div className="relative flex flex-1 items-center justify-center overflow-y-auto bg-ink p-6">
      <div className="flex w-full max-w-xl flex-col gap-6 rounded-panel border border-cream/[0.1] bg-ink-soft/85 p-6 shadow-stage sm:p-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={`flex size-11 shrink-0 items-center justify-center rounded-card ${
                isFailed
                  ? 'bg-onair/20 text-onair'
                  : isDone
                    ? 'bg-saved/20 text-saved'
                    : 'bg-marquee/20 text-marquee'
              }`}
            >
              {isDone ? (
                <IconCheck size={20} />
              ) : (
                <IconSparkles size={20} className={isFailed ? '' : 'animate-pulse'} />
              )}
            </span>
            <div>
              <h2 className="text-lead font-semibold text-cream">
                {isFailed
                  ? t('v4.job.failedTitle')
                  : isDone
                    ? t('v4.job.doneTitle')
                    : t('v4.job.runningTitle')}
              </h2>
              <p className="mt-0.5 text-caption text-cream/60">
                {isFailed
                  ? t('v4.job.failedRefunded', { coins: job.quotedCoins })
                  : isDone
                    ? t('v4.job.doneSubtitle', { score: job.productionScore ?? 90 })
                    : t('v4.job.runningSubtitle')}
              </p>
            </div>
          </div>
          {!isFailed && (
            <span className="shrink-0 rounded-pill bg-cream/[0.06] px-2.5 py-1 font-mono text-caption font-semibold text-cream tabular-nums">
              {visualPct}%
            </span>
          )}
        </div>

        {/* Animated Progress Bar */}
        {!isFailed && (
          <div className="flex flex-col gap-2">
            <div className="h-2.5 w-full overflow-hidden rounded-pill bg-cream/[0.08]">
              <div
                style={{ width: `${visualPct}%` }}
                className={`h-full rounded-pill transition-[width] duration-700 ease-out ${
                  isDone ? 'bg-saved' : 'bg-gradient-to-r from-onair via-chaos to-marquee'
                }`}
              />
            </div>
            <div className="flex items-center justify-between text-micro text-cream/50 tabular-nums">
              <span>{t(`v4.job.stage_${job.stage}`)}</span>
              <span>{formatElapsed(elapsedSec)}</span>
            </div>
          </div>
        )}

        {/* 6-Stage Vertical Pipeline Checklist */}
        <ol className="flex flex-col gap-2">
          {ACTIVE_STAGES.map((stageId, idx) => {
            const track = job.tracks.find((tr) => tr.stage === stageId)
            const currentIdx = BUILD_JOB_STAGES.indexOf(job.stage)
            const status =
              isDone || track?.status === 'done' || (!isFailed && currentIdx > idx)
                ? 'done'
                : !isFailed && (track?.status === 'running' || job.stage === stageId)
                  ? 'running'
                  : 'pending'

            return (
              <li
                key={stageId}
                className={`flex items-center justify-between gap-3 rounded-md px-3.5 py-2.5 transition-colors ${
                  status === 'running'
                    ? 'bg-marquee/[0.1] text-cream ring-1 ring-marquee/35'
                    : status === 'done'
                      ? 'bg-cream/[0.03] text-cream/85'
                      : 'bg-transparent text-cream/40'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex size-5 shrink-0 items-center justify-center rounded-pill text-micro font-bold ${
                      status === 'done'
                        ? 'bg-saved text-ink'
                        : status === 'running'
                          ? 'bg-marquee text-ink animate-pulse'
                          : 'bg-cream/[0.08] text-cream/40'
                    }`}
                  >
                    {status === 'done' ? <IconCheck size={12} /> : idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-caption font-medium">
                      {t(`v4.job.stage_${stageId}`)}
                    </p>
                    {track?.detail && (
                      <p className="truncate text-micro text-cream/55">{track.detail}</p>
                    )}
                  </div>
                </div>
                {status === 'running' && (
                  <span className="size-3.5 shrink-0 animate-spin rounded-pill border-2 border-marquee border-t-transparent" />
                )}
              </li>
            )
          })}
        </ol>

        {/* Escrow Guarantee Footer / Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream/[0.08] pt-4">
          {job.quotedCoins > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-micro text-cream/60">
              <IconCoin size={13} className="text-marquee" />
              {isFailed
                ? t('v4.job.escrowRefunded', { coins: job.quotedCoins })
                : t('v4.job.escrowProtected', { coins: job.quotedCoins })}
            </span>
          ) : (
            <span className="text-micro text-cream/50">{t('v4.job.safeToNavigate')}</span>
          )}

          <div className="flex items-center gap-2">
            <Link
              href="/create"
              className="inline-flex h-9 items-center rounded-pill bg-cream/[0.07] px-3.5 text-caption text-cream/85 hover:bg-cream/[0.14]"
            >
              {t('v4.job.backToHub')}
            </Link>
            {(isDone || isFailed) && onEnterStudio && (
              <button
                type="button"
                onClick={onEnterStudio}
                className="inline-flex h-9 cursor-pointer items-center rounded-pill bg-marquee px-4 text-caption font-semibold text-ink hover:opacity-95"
              >
                {t('v4.job.openStudio')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
