import type { FrameClipItem } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { IconX } from '../../ui/ExploreIcons.tsx'
import { buttonClass } from '../../ui/index.ts'
import { fetchFrameClips, setFrameClipHeart } from './sagaApi.ts'

/** Zero-Transcode Vertical Interactive Frame-Clip Reel Player. */
export function ClipPlayerModal({ clip, onClose }: { clip: FrameClipItem; onClose: () => void }) {
  const { t } = useTranslation('solo')
  const [idx, setIdx] = useState(0)
  const [hearted, setHearted] = useState(Boolean(clip.isHearted))
  const [hearts, setHearts] = useState(clip.heartsCount)
  const frame = clip.framesSnapshot[idx] ?? clip.framesSnapshot[0]

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIdx((i) => (i + 1) % Math.max(1, clip.framesSnapshot.length))
    }, 2400)
    return () => window.clearInterval(timer)
  }, [clip.framesSnapshot.length])

  async function toggleHeart() {
    const next = !hearted
    setHearted(next)
    setHearts((h) => Math.max(0, h + (next ? 1 : -1)))
    const res = await setFrameClipHeart(clip.id, next)
    if (res) {
      setHearted(res.isHearted)
      setHearts(res.heartsCount)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-3 backdrop-blur-md"
    >
      <button
        type="button"
        aria-label={t('common.close', { ns: 'common' })}
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative z-10 flex h-[86dvh] w-full max-w-sm flex-col overflow-hidden rounded-card border-2 border-cream/20 bg-ink shadow-offset-onair">
        {/* Background / CG / Sprite */}
        <div className="relative flex flex-1 flex-col justify-between overflow-hidden">
          <button
            type="button"
            aria-label={t('saga.tapToContinue')}
            onClick={() => setIdx((i) => (i + 1) % Math.max(1, clip.framesSnapshot.length))}
            className="absolute inset-0 z-1 cursor-pointer"
          />
          {frame?.media.cgUrl ? (
            <img
              src={frame.media.cgUrl}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <>
              {frame?.media.backdropUrl && (
                <img
                  src={frame.media.backdropUrl}
                  alt=""
                  className="absolute inset-0 size-full object-cover"
                />
              )}
              {frame?.media.speakerUrl && (
                <img
                  src={frame.media.speakerUrl}
                  alt=""
                  className="absolute bottom-0 left-1/2 h-[72%] -translate-x-1/2 object-contain object-bottom drop-shadow-2xl"
                />
              )}
            </>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-ink/60" />

          {/* Top Reel Progress Bar */}
          <div className="relative z-10 flex flex-col gap-2 p-3">
            <div className="flex gap-1">
              {clip.framesSnapshot.map((f, i) => (
                <span
                  key={f.frameIndex}
                  className={`h-1 flex-1 rounded-pill transition-colors ${
                    i <= idx ? 'bg-marquee' : 'bg-cream/25'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-display text-caption font-black text-cream">
                  {keepThaiWords(clip.title)}
                </p>
                <p className="truncate text-micro text-cream-dim">
                  {clip.authorHandle ? `@${clip.authorHandle}` : clip.authorName}
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onClose()
                }}
                className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-ink/80 text-cream"
              >
                <IconX size={14} />
              </button>
            </div>
          </div>

          {/* Bottom Scrim Beat + Play Story CTA */}
          <div className="relative z-10 flex flex-col gap-3 p-4">
            {frame?.beat.speakerName && (
              <span className="w-fit rounded-pill bg-ink/80 px-2.5 py-0.5 font-display text-micro font-black text-marquee">
                {frame.beat.speakerName}
              </span>
            )}
            <p className="text-body leading-relaxed font-medium text-cream drop-shadow">
              {frame ? keepThaiWords(frame.beat.text) : ''}
            </p>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void toggleHeart()
                }}
                className={`cursor-pointer rounded-pill border px-3 py-1.5 font-display text-caption font-bold tabular-nums ${
                  hearted
                    ? 'border-onair bg-onair text-cream'
                    : 'border-cream/25 bg-ink/80 text-cream'
                }`}
              >
                {hearted ? '♥' : '♡'} {hearts}
              </button>
              <Link
                href={`/stories/${clip.storyId}/play`}
                onClick={onClose}
                className={buttonClass('primary', 'sm')}
              >
                {t('saga.clipPlayStory')}
              </Link>
            </div>
            <span className="pointer-events-none self-end font-mono text-micro tracking-[0.22em] text-cream/20 uppercase select-none">
              EXCUSE PODIUM
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Interactive Frame-Clip Reels Strip for Explore & Creator Profiles. */
export function FrameClipsStrip({
  creatorId,
  storyId,
  hideWhenEmpty = true,
}: {
  creatorId?: string
  storyId?: string
  hideWhenEmpty?: boolean
}) {
  const { t } = useTranslation('solo')
  const [clips, setClips] = useState<FrameClipItem[]>([])
  const [activeClip, setActiveClip] = useState<FrameClipItem | null>(null)

  useEffect(() => {
    let alive = true
    fetchFrameClips({ creatorId, storyId, limit: 12 })
      .then((list) => alive && setClips(list))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [creatorId, storyId])

  if (clips.length === 0 && hideWhenEmpty) return null

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-display text-heading font-black text-cream italic">
          {t('saga.clipReelsHeading')}
        </h2>
        <p className="text-caption text-cream-dim">{t('saga.clipReelsHint')}</p>
      </div>
      {clips.length === 0 ? (
        <p className="rounded-card border border-cream/10 bg-ink-soft/60 py-10 text-center text-body text-cream-dim">
          {t('social.profile.shorts.empty', { ns: 'common' })}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {clips.map((clip) => {
            const cover = clip.framesSnapshot[clip.coverFrameIndex] ?? clip.framesSnapshot[0]
            const img = cover?.media.cgUrl ?? cover?.media.backdropUrl
            return (
              <li key={clip.id}>
                <button
                  type="button"
                  onClick={() => setActiveClip(clip)}
                  className="group relative flex aspect-[9/14] w-full cursor-pointer flex-col justify-end overflow-hidden rounded-card border-2 border-cream/15 bg-ink-soft text-left transition-transform hover:-translate-y-0.5 hover:border-marquee"
                >
                  {img && (
                    <img
                      src={img}
                      alt={clip.title}
                      loading="lazy"
                      className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
                  <span className="absolute top-2 right-2 rounded-pill bg-ink/80 px-2 py-0.5 font-mono text-micro font-bold text-marquee">
                    {t('saga.clipFramesCount', { count: clip.framesSnapshot.length })}
                  </span>
                  <div className="relative z-10 p-3">
                    <p className="line-clamp-2 font-display text-caption font-black text-cream">
                      {keepThaiWords(clip.title)}
                    </p>
                    <p className="mt-0.5 truncate text-micro text-cream-dim">
                      {clip.authorHandle ? `@${clip.authorHandle}` : clip.authorName} · ♥{' '}
                      {clip.heartsCount}
                    </p>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {activeClip && <ClipPlayerModal clip={activeClip} onClose={() => setActiveClip(null)} />}
    </section>
  )
}
