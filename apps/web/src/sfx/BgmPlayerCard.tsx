import type { EpisodeBgmSpec } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { sanitizePortraitUrl } from '../stage/CastRig.tsx'

export interface BgmPlayerCardProps {
  spec: EpisodeBgmSpec
  coverUrl?: string | null
  isPlaying: boolean
  userVolume: number
  isSilencedForRecord?: boolean
  fellBackToPreset?: boolean
  onTogglePlay: () => void
  onVolumeChange: (nextVolume: number) => void
}

const SOURCE_BADGE_KEYS: Record<
  EpisodeBgmSpec['kind'],
  'bgm.sourcePreset' | 'bgm.sourceYoutube' | 'bgm.sourceUploaded'
> = {
  preset: 'bgm.sourcePreset',
  youtube: 'bgm.sourceYoutube',
  uploaded: 'bgm.sourceUploaded',
}

export function BgmPlayerCard({
  spec,
  coverUrl = null,
  isPlaying,
  userVolume,
  isSilencedForRecord = false,
  fellBackToPreset = false,
  onTogglePlay,
  onVolumeChange,
}: BgmPlayerCardProps) {
  const { t } = useTranslation()
  const pct = Math.round(Math.max(0, Math.min(1, userVolume)) * 100)
  const safeCover = sanitizePortraitUrl(coverUrl)

  return (
    <section
      aria-label={t('bgm.controlsAria')}
      className="flex flex-col gap-3 rounded-card border-2 border-ink-soft bg-ink-soft p-4 text-cream"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {safeCover ? (
            <img
              src={safeCover}
              alt={spec.title}
              className="h-11 w-11 shrink-0 rounded-md border-2 border-ink object-cover"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border-2 border-ink bg-ink font-display text-lead text-marquee">
              ♪
            </div>
          )}

          <div className="min-w-0">
            <p className="truncate font-display text-label font-extrabold text-cream">
              {spec.title}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <span
                className={`font-display text-micro font-bold ${
                  isSilencedForRecord ? 'text-onair' : isPlaying ? 'text-saved' : 'text-cream-dim'
                }`}
              >
                {isSilencedForRecord
                  ? t('bgm.silencedForRecord')
                  : isPlaying
                    ? t('bgm.playing')
                    : t('bgm.paused')}
              </span>
              <span className="rounded-pill bg-ink px-2 py-0.5 font-display text-micro text-marquee">
                {t(SOURCE_BADGE_KEYS[spec.kind])}
              </span>
              {fellBackToPreset && (
                <span className="text-micro text-cream-dim">{t('bgm.fellBackToPreset')}</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={isSilencedForRecord}
          aria-label={isPlaying ? t('bgm.pauseAria') : t('bgm.playAria')}
          onClick={onTogglePlay}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border-2 border-ink bg-cream font-display text-label font-black text-ink shadow-offset-marquee disabled:opacity-50"
        >
          {isPlaying ? '❚❚' : '▶'}
        </button>
      </div>

      {/* Khui AI-style inline volume slider */}
      <label className="flex items-center gap-3">
        <span aria-hidden="true" className="text-label text-cream-dim">
          {pct === 0 ? '🔇' : '🔊'}
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={pct}
          aria-label={t('bgm.volumeAria')}
          onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
          className="h-11 flex-1 cursor-pointer accent-marquee"
        />
        <span className="w-10 text-right font-display text-caption font-bold tabular-nums text-cream-dim">
          {pct}%
        </span>
      </label>
    </section>
  )
}
