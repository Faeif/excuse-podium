import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { CatalogCastMember, PublicCatalogEpisode } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { EngagementPill } from '../../components/EngagementPill.tsx'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import {
  IconBookOpen,
  IconCheck,
  IconFilm,
  IconImage,
  IconMapBranch,
  IconMessageCircle,
  IconX,
} from '../../ui/StudioIcons.tsx'
import { fetchCatalogEpisode } from '../catalog/catalogApi.ts'
import { CatalogStandingBar } from '../creators/StandingBar.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { CommentSection } from '../social/CommentSection.tsx'
import { startInboxThread } from '../solo/extrasApi.ts'
import { readSoloSave } from '../solo/soloSave.ts'

const QuickViewContext = createContext<((episodeId: string) => void) | null>(null)
export const QuickViewProvider = QuickViewContext.Provider
export function useQuickView() {
  return useContext(QuickViewContext)
}

/**
 * Frontia-Inspired Episode Quick-View Modal:
 * - Clickable `0/N ภาพ >` CG & Preview Gallery modal
 * - Clickable `0/M เหตุการณ์ >` Chapter & Ending Flow Progress modal
 * - Clickable Circular Cast Strip -> 3:4 Character Profile Popover -> Full Lightbox -> 1-click Chat (`/chat`)
 * - Drama | Novel preview toggle + cumulative turn counter + inline Comments preview
 */
export function EpisodeQuickViewModal({
  episodeId,
  turns,
  onClose,
}: {
  episodeId: string
  turns?: number | undefined
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const [, navigate] = useLocation()
  const [episode, setEpisode] = useState<PublicCatalogEpisode | null>(null)
  const [loading, setLoading] = useState(true)
  const [viewStyle, setViewStyle] = useState<'drama' | 'novel'>('drama')
  const [subModal, setSubModal] = useState<'cg' | 'events' | null>(null)
  const [selectedCast, setSelectedCast] = useState<CatalogCastMember | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [chattingId, setChattingId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setEpisode(null)
    setSelectedCast(null)
    setSubModal(null)
    setLightboxIndex(null)
    fetchCatalogEpisode(episodeId)
      .then((ep) => {
        if (active) {
          setEpisode(ep)
          setLoading(false)
        }
      })
      .catch(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [episodeId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (lightboxIndex !== null) setLightboxIndex(null)
      else if (selectedCast) setSelectedCast(null)
      else if (subModal) setSubModal(null)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightboxIndex, selectedCast, subModal, onClose])

  const L = useCallback(
    (th: string, en: string) => keepThaiWords(pickLocale(i18n.language, th, en)),
    [i18n.language],
  )
  const save = useMemo(() => readSoloSave(episodeId), [episodeId])

  const galleryAssets = useMemo(() => {
    if (!episode) return []
    const seen = new Set<string>()
    const list: Array<{ id: AssetId; label: string }> = []
    const push = (id: string | undefined, label: string) => {
      if (!id || seen.has(id) || !hasAsset(id)) return
      seen.add(id)
      list.push({ id, label })
    }
    push(episode.primaryBackdropId, L(episode.titleTh, episode.titleEn))
    for (const ch of episode.chapters) {
      push(ch.backdropId, L(ch.locationHeaderTh, ch.locationHeaderEn))
    }
    for (const member of episode.cast) {
      push(member.assetId, L(member.nameTh, member.nameEn))
    }
    return list
  }, [episode, L])

  const handleChatCharacter = async (member: CatalogCastMember) => {
    if (!episode || chattingId) return
    setChattingId(member.id)
    try {
      const res = await startInboxThread(episode.id, {
        locale: normalizeLocale(i18n.language),
        characterId: member.id,
      })
      if (res === 'signedOut') {
        navigate(loginPath(`/stories/${episode.id}`))
        return
      }
      onClose()
      navigate(`/chat?story=${encodeURIComponent(episode.id)}`)
    } finally {
      setChattingId(null)
    }
  }

  const totalEvents = episode ? episode.chapters.length + episode.endings.length : 0
  const unlockedEndings = save.endings.length
  const unlockedCgs = Math.min(galleryAssets.length, unlockedEndings > 0 ? unlockedEndings + 2 : 1)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={episode ? L(episode.titleTh, episode.titleEn) : t('pages.catalog.loading')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-3 backdrop-blur-md sm:p-6"
    >
      <button
        type="button"
        aria-label={t('close', { ns: 'studio' })}
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />
      <div className="relative z-10 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-frame border border-cream/[0.14] bg-ink text-cream shadow-stage">
        {/* Top Sticky Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-cream/[0.08] px-5 py-3.5">
          {episode ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-micro text-cream/65">
              <span className="font-semibold text-marquee">
                {t('pages.catalog.episodeNumber', { count: episode.episodeNumber })}
              </span>
              <span>·</span>
              <span>{t(`mood.${episode.mood}`)}</span>
              {typeof turns === 'number' && turns > 0 && (
                <>
                  <span>·</span>
                  <EngagementPill turns={turns} />
                </>
              )}
            </div>
          ) : (
            <span className="text-caption text-cream/55">{t('pages.catalog.loading')}</span>
          )}

          <div className="flex shrink-0 items-center gap-2">
            {episode && (
              <>
                <button
                  type="button"
                  onClick={() => setSubModal('cg')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-pill border border-cream/[0.12] bg-cream/[0.06] px-2.5 py-1 font-mono text-micro text-cream/85 tabular-nums transition-colors hover:border-marquee hover:text-cream"
                >
                  <IconImage size={12} />
                  <span>
                    {unlockedCgs}/{galleryAssets.length}
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubModal('events')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-pill border border-cream/[0.12] bg-cream/[0.06] px-2.5 py-1 font-mono text-micro text-cream/85 tabular-nums transition-colors hover:border-marquee hover:text-cream"
                >
                  <IconMapBranch size={12} />
                  <span>
                    {Math.min(unlockedEndings, totalEvents)}/{totalEvents}
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              </>
            )}
            <button
              type="button"
              aria-label={t('close', { ns: 'studio' })}
              onClick={onClose}
              className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-cream/[0.08] text-cream/80 hover:bg-cream/[0.16] hover:text-cream"
            >
              <IconX size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5 [scrollbar-width:thin]">
          {loading || !episode ? (
            <div className="flex h-64 items-center justify-center text-caption text-cream/55">
              {t('pages.catalog.loading')}
            </div>
          ) : (
            <>
              {/* Hero Strip */}
              <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
                <div className="relative aspect-[3/4] overflow-hidden rounded-card bg-ink-soft ring-1 ring-cream/15">
                  {hasAsset(episode.primaryBackdropId) && (
                    <img
                      src={assetUrl(episode.primaryBackdropId, 768)}
                      alt={L(episode.titleTh, episode.titleEn)}
                      className="size-full object-cover object-top"
                    />
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink via-ink/60 to-transparent p-2.5">
                    <div className="inline-flex rounded-pill bg-ink/85 p-0.5 text-micro backdrop-blur-sm">
                      <button
                        type="button"
                        onClick={() => setViewStyle('drama')}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-pill px-2.5 py-0.5 font-medium ${
                          viewStyle === 'drama' ? 'bg-cream text-ink' : 'text-cream/70'
                        }`}
                      >
                        <IconFilm size={11} />
                        {t('v4.modes.drama.title', { ns: 'studio' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewStyle('novel')}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-pill px-2.5 py-0.5 font-medium ${
                          viewStyle === 'novel' ? 'bg-cream text-ink' : 'text-cream/70'
                        }`}
                      >
                        <IconBookOpen size={11} />
                        {t('v4.modes.novel.title', { ns: 'studio' })}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-2">
                    <h2 className="font-display text-heading font-black text-cream">
                      {L(episode.titleTh, episode.titleEn)}
                    </h2>
                    <p className="text-body leading-relaxed text-cream/80">
                      {L(episode.hookTh, episode.hookEn)}
                    </p>
                    {episode.chapters[0] && (
                      <p className="rounded-md border border-cream/[0.08] bg-cream/[0.03] p-3 text-caption leading-relaxed text-cream/70 italic">
                        {viewStyle === 'novel'
                          ? L(episode.chapters[0].narrationTh, episode.chapters[0].narrationEn)
                          : L(episode.chapters[0].leadLineTh, episode.chapters[0].leadLineEn)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/stories/${episode.id}/play${viewStyle === 'novel' ? '?view=novel' : ''}`}
                      onClick={onClose}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-6 text-small font-semibold text-ink transition-opacity hover:opacity-95"
                    >
                      {t('pages.quickView.playNow')}
                    </Link>
                    <Link
                      href={`/stories/${episode.id}`}
                      onClick={onClose}
                      className="inline-flex h-11 items-center rounded-pill border border-cream/[0.14] bg-cream/[0.06] px-4 text-caption font-medium text-cream hover:bg-cream/[0.12]"
                    >
                      {t('pages.quickView.fullPage')}
                    </Link>
                  </div>
                </div>
              </div>

              {/* Clickable Circular Cast Strip */}
              {episode.cast.length > 0 && (
                <section className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-small font-semibold text-cream">
                      {t('pages.quickView.castHeading', { count: episode.cast.length })}
                    </h3>
                    <span className="text-micro text-cream/50">
                      {t('pages.quickView.castHint')}
                    </span>
                  </div>
                  <div className="flex gap-3.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
                    {episode.cast.map((member) => {
                      const active = selectedCast?.id === member.id
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => setSelectedCast(active ? null : member)}
                          className="group flex w-20 shrink-0 cursor-pointer flex-col items-center gap-1.5 text-center"
                        >
                          <span
                            className={`relative size-18 overflow-hidden rounded-pill bg-ink-soft ring-2 transition-all ${
                              active ? 'ring-marquee' : 'ring-cream/15 group-hover:ring-cream/45'
                            }`}
                          >
                            {hasAsset(member.assetId) && (
                              <img
                                src={assetUrl(member.assetId, 256)}
                                alt={L(member.nameTh, member.nameEn)}
                                loading="lazy"
                                className="size-full object-cover object-top"
                              />
                            )}
                          </span>
                          <span className="w-full truncate text-micro font-medium text-cream/85 group-hover:text-cream">
                            {L(member.nameTh, member.nameEn)}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {/* 3:4 Character Profile Popover Card with 1-Click Lightbox & Direct Chat */}
                  {selectedCast && (
                    <div className="grid gap-4 rounded-card border border-marquee/35 bg-cream/[0.04] p-4 sm:grid-cols-[120px_1fr]">
                      <button
                        type="button"
                        onClick={() => {
                          const idx = galleryAssets.findIndex((g) => g.id === selectedCast.assetId)
                          setLightboxIndex(Math.max(idx, 0))
                        }}
                        className="relative aspect-[3/4] cursor-zoom-in overflow-hidden rounded-md bg-ink ring-1 ring-cream/15"
                      >
                        {hasAsset(selectedCast.assetId) && (
                          <img
                            src={assetUrl(selectedCast.assetId, 512)}
                            alt={L(selectedCast.nameTh, selectedCast.nameEn)}
                            className="size-full object-cover object-top"
                          />
                        )}
                      </button>
                      <div className="flex flex-col justify-between gap-3">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-lead font-semibold text-cream">
                              {L(selectedCast.nameTh, selectedCast.nameEn)}
                            </strong>
                            <span className="rounded-pill bg-cream/[0.08] px-2 py-0.5 text-micro text-cream/75">
                              {L(selectedCast.titleTh, selectedCast.titleEn)}
                            </span>
                          </div>
                          <p className="text-caption text-cream/75">
                            {L(selectedCast.personalityTh, selectedCast.personalityEn)}
                          </p>
                          <p className="text-micro text-marquee/85 italic">
                            “{L(selectedCast.catchphraseTh, selectedCast.catchphraseEn)}”
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={chattingId === selectedCast.id}
                            onClick={() => void handleChatCharacter(selectedCast)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill bg-marquee px-4 py-1.5 text-caption font-semibold text-ink hover:opacity-95 disabled:opacity-50"
                          >
                            <IconMessageCircle size={14} />
                            {t('pages.quickView.chatCharacter')}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Preview Gallery Strip */}
              {galleryAssets.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-small font-semibold text-cream">
                      {t('pages.quickView.previewGallery', { count: galleryAssets.length })}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSubModal('cg')}
                      className="cursor-pointer text-micro text-marquee hover:underline"
                    >
                      {t('pages.quickView.viewAll')} ›
                    </button>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
                    {galleryAssets.slice(0, 8).map((g, idx) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="relative aspect-[3/4] w-24 shrink-0 cursor-zoom-in overflow-hidden rounded-md bg-ink-soft ring-1 ring-cream/15 transition-transform hover:scale-[1.03]"
                      >
                        <img
                          src={assetUrl(g.id, 384)}
                          alt={g.label}
                          loading="lazy"
                          className="size-full object-cover object-top"
                        />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Standing + Compact Comments */}
              <div className="flex flex-col gap-3 border-t border-cream/[0.08] pt-4">
                <CatalogStandingBar story={episode.id} here={`/stories/${episode.id}`} />
                <CommentSection targetKind="catalog" targetId={episode.id} compact />
              </div>
            </>
          )}
        </div>

        {/* Sub-Modal: Clickable CG Collection Gallery */}
        {subModal === 'cg' && episode && (
          <div
            role="dialog"
            aria-modal="true"
            className="absolute inset-0 z-30 flex flex-col bg-ink/96 backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-cream/[0.1] px-5 py-3.5">
              <strong className="text-small font-semibold text-cream">
                {t('pages.quickView.cgModalTitle', {
                  unlocked: unlockedCgs,
                  total: galleryAssets.length,
                })}
              </strong>
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="cursor-pointer rounded-pill bg-cream/[0.08] px-3 py-1 text-caption text-cream"
              >
                {t('close', { ns: 'studio' })}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 overflow-y-auto p-5 sm:grid-cols-4">
              {galleryAssets.map((g, idx) => {
                const unlocked = idx < unlockedCgs
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => setLightboxIndex(idx)}
                    className={`relative aspect-[3/4] overflow-hidden rounded-card bg-ink-soft ring-1 ring-cream/15 ${
                      unlocked ? 'cursor-zoom-in' : 'cursor-not-allowed opacity-45'
                    }`}
                  >
                    <img
                      src={assetUrl(g.id, 384)}
                      alt={g.label}
                      loading="lazy"
                      className={`size-full object-cover object-top ${unlocked ? '' : 'blur-md brightness-50'}`}
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink to-transparent px-2 py-2 text-left text-micro text-cream">
                      {unlocked ? g.label : t('pages.quickView.lockedHint')}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Sub-Modal: Clickable Vertical Event & Ending Progress Flowchart */}
        {subModal === 'events' && episode && (
          <div
            role="dialog"
            aria-modal="true"
            className="absolute inset-0 z-30 flex flex-col bg-ink/96 backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-cream/[0.1] px-5 py-3.5">
              <strong className="text-small font-semibold text-cream">
                {t('pages.quickView.eventsModalTitle', {
                  unlocked: unlockedEndings,
                  total: totalEvents,
                })}
              </strong>
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="cursor-pointer rounded-pill bg-cream/[0.08] px-3 py-1 text-caption text-cream"
              >
                {t('close', { ns: 'studio' })}
              </button>
            </div>
            <div className="flex flex-col items-center gap-3 overflow-y-auto p-5">
              {episode.chapters.map((ch, idx) => (
                <div key={ch.id} className="flex w-full max-w-md flex-col items-center">
                  <div className="w-full rounded-card border border-cream/[0.12] bg-cream/[0.04] p-3.5">
                    <div className="flex items-center justify-between gap-2 text-micro text-marquee">
                      <span>
                        {t('pages.quickView.actLabel', { num: ch.actNumber })} · #{idx + 1}
                      </span>
                      <span>
                        {t(
                          `pages.quickView.kind_${ch.kind === 'ending' ? 'ending' : ch.kind === 'interlude' ? 'branch' : 'scene'}` as never,
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-small font-semibold text-cream">
                      {L(ch.locationHeaderTh, ch.locationHeaderEn)}
                    </p>
                  </div>
                  <span aria-hidden="true" className="h-4 w-0.5 bg-cream/20" />
                </div>
              ))}
              <div className="grid w-full max-w-md grid-cols-1 gap-2 sm:grid-cols-2">
                {episode.endings.map((ed) => {
                  const found = save.endings.includes(ed.id)
                  return (
                    <div
                      key={ed.id}
                      className={`rounded-card border p-3 ${
                        found
                          ? 'border-saved/50 bg-saved/10 text-cream'
                          : 'border-cream/[0.1] bg-cream/[0.02] text-cream/55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-micro">
                        <span>{t('pages.quickView.kind_ending')}</span>
                        {found && <IconCheck size={12} className="text-saved" />}
                      </div>
                      <p className="mt-1 text-caption font-semibold">
                        {found || !ed.secret ? L(ed.titleTh, ed.titleEn) : '???'}
                      </p>
                      {!found && (
                        <p className="mt-0.5 text-micro text-cream/45">
                          {L(ed.unlockHintTh, ed.unlockHintEn)}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* Full Image Lightbox (1/N) */}
        {lightboxIndex !== null && galleryAssets[lightboxIndex] && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-ink/95 p-4">
            <div className="flex w-full max-w-xl items-center justify-between pb-3 text-caption text-cream/75">
              <span className="truncate font-medium">
                {galleryAssets[lightboxIndex]?.label} ({lightboxIndex + 1}/{galleryAssets.length})
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                className="flex size-8 cursor-pointer items-center justify-center rounded-pill bg-cream/[0.1] text-cream"
              >
                <IconX size={16} />
              </button>
            </div>
            <div className="flex max-h-[72dvh] items-center justify-center overflow-hidden rounded-card border border-cream/15 bg-gradient-to-b from-ink-soft via-ink to-ink p-2 shadow-float">
              <img
                src={assetUrl(galleryAssets[lightboxIndex].id, 1024)}
                alt={galleryAssets[lightboxIndex].label}
                className="max-h-[70dvh] max-w-full rounded-md object-contain"
              />
            </div>
            {galleryAssets.length > 1 && (
              <div className="mt-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) =>
                      i === null ? 0 : (i - 1 + galleryAssets.length) % galleryAssets.length,
                    )
                  }
                  className="cursor-pointer rounded-pill bg-cream/[0.1] px-4 py-1.5 text-caption text-cream hover:bg-cream/[0.2]"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) => (i === null ? 0 : (i + 1) % galleryAssets.length))
                  }
                  className="cursor-pointer rounded-pill bg-cream/[0.1] px-4 py-1.5 text-caption text-cream hover:bg-cream/[0.2]"
                >
                  ›
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
