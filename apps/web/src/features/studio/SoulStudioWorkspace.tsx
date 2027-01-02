import { assetUrl, hasAsset } from '@ep/assets'
import {
  type CreatedStory,
  defaultSoulConfig,
  findStoryProblems,
  type SavedStory,
  SOUL_OOC_PRESETS,
  type SoulConfig,
  type StoryPresentation,
} from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import { FieldHelpTip } from '../../ui/FieldHelpTip.tsx'
import { IconImage, IconSparkles, IconWand } from '../../ui/StudioIcons.tsx'
import { runStoryAudit } from '../create/buildApi.ts'
import { publishMyStory } from '../create/madeStories.ts'
import { AssetGenModal, type AssetGenTarget } from './AssetGenModal.tsx'
import { CastVoice } from './CastVoice.tsx'
import { SoulAdvancedEditor } from './SoulAdvancedEditor.tsx'
import { TranslationPackPanel } from './TranslationPackPanel.tsx'

export type SoulStudioSection = 'profile' | 'openings' | 'missions' | 'lorebook' | 'publish'

function resolvePic(id?: string): string | undefined {
  if (!id) return undefined
  if (id.startsWith('cas.')) return `/api/assets/${id}`
  if (id.startsWith('/')) return id
  return hasAsset(id) ? assetUrl(id, 512) : undefined
}

/**
 * Dedicated Frontia × Khui AI 1-Page Soul Studio:
 * Zero Episode clutter (no Event Graph, no Stage 3D, no Episode HUD, no Episode judging rules).
 * Publishes straight to `/chat?story=<slug>&kind=soul_rp` and appears live on `/souls`.
 */
export function SoulStudioWorkspace({
  story,
  saved,
  signedIn,
  section,
  persist,
  onEdit,
  onPublished,
}: {
  story: CreatedStory
  saved: SavedStory | null
  signedIn: boolean
  section: SoulStudioSection
  persist: () => Promise<SavedStory | null>
  onEdit: (change: (draft: CreatedStory) => CreatedStory) => void
  onPublished: (saved: SavedStory) => void
}) {
  const { t } = useTranslation('studio')
  const [, navigate] = useLocation()
  const [genTarget, setGenTarget] = useState<AssetGenTarget | null>(null)
  const [advancedMode, setAdvancedMode] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const lead = story.cast[0] ?? {
    id: 'lead',
    name: story.title || '',
    portrait: 'cast.astra.selena.neutral' as CreatedStory['cast'][number]['portrait'],
    voice: 'speaker.linh' as CreatedStory['cast'][number]['voice'],
    about: '',
  }
  const soulCfg: SoulConfig = story.soulConfig ?? defaultSoulConfig()
  const pres: StoryPresentation = story.presentation ?? {
    viewMode: 'chat-rp',
    isSoulOnly: true,
    castLayout: 'focus',
    hudPreset: 'clean',
    showStatusToast: false,
    reduceProtagonistSpeech: true,
    enableDice: false,
    protagonistMode: 'custom',
    storyAiTier: 'balanced',
  }

  const updateLead = (patch: Partial<CreatedStory['cast'][number]>) => {
    onEdit((draft) => {
      const nextLead = { ...lead, ...patch }
      const nextCast =
        draft.cast.length > 0 ? draft.cast.map((c, idx) => (idx === 0 ? nextLead : c)) : [nextLead]
      return {
        ...draft,
        format: 'chat-rp',
        cast: nextCast,
      }
    })
  }

  const updateSoul = (next: SoulConfig) => {
    onEdit((draft) => ({
      ...draft,
      format: 'chat-rp',
      soulConfig: next,
      presentation: { ...pres, viewMode: 'chat-rp', isSoulOnly: true },
    }))
  }

  const updatePres = (patch: Partial<StoryPresentation>) => {
    onEdit((draft) => ({
      ...draft,
      format: 'chat-rp',
      presentation: { ...pres, ...patch, viewMode: 'chat-rp', isSoulOnly: true },
    }))
  }

  const problems = findStoryProblems(story)
  const portraitSrc = resolvePic(lead.portrait)

  const handlePublishSoul = async () => {
    setErrorMsg(null)
    if (problems.length > 0) {
      setErrorMsg(t('v6.soulPublishIncomplete'))
      return
    }
    setPublishing(true)
    try {
      const current = await persist()
      if (!current) {
        setErrorMsg(t('publish.failed'))
        return
      }
      await runStoryAudit(current.id).catch(() => null)
      const pub = await publishMyStory(current.id)
      onPublished(pub)
      navigate(`/chat?story=${encodeURIComponent(pub.slug)}&kind=soul_rp`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('publish.failed'))
    } finally {
      setPublishing(false)
    }
  }

  const editorTabForSection =
    section === 'openings'
      ? 'openings'
      : section === 'missions'
        ? 'missions'
        : section === 'lorebook'
          ? 'lorebook'
          : section === 'publish'
            ? 'tags'
            : 'identity'

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-5 overflow-y-auto p-5 pb-16 [scrollbar-width:thin]">
      {/* Khui-AI-Style Top Mode Switch (Simple 1-Page vs Advanced Khui AI) */}
      {section === 'profile' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream/[0.08] pb-3">
          <div className="inline-flex rounded-pill bg-cream/[0.06] p-0.5">
            <button
              type="button"
              onClick={() => setAdvancedMode(false)}
              className={`cursor-pointer rounded-pill px-3.5 py-1.5 text-caption font-semibold transition-colors ${
                !advancedMode ? 'bg-cream text-ink' : 'text-cream/65 hover:text-cream'
              }`}
            >
              {t('v7.soulStudio.modeSimple')}
            </button>
            <button
              type="button"
              onClick={() => setAdvancedMode(true)}
              className={`cursor-pointer rounded-pill px-3.5 py-1.5 text-caption font-semibold transition-colors ${
                advancedMode ? 'bg-marquee text-ink' : 'text-cream/65 hover:text-cream'
              }`}
            >
              {t('v7.soulStudio.modeAdvanced')}
            </button>
          </div>
        </div>
      )}

      {/* Section 1: Frontia Calm 1-Page Soul Profile Card */}
      {section === 'profile' && (
        <>
          <section className="flex flex-col gap-4 rounded-card border border-cream/[0.09] bg-cream/[0.025] p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lead font-semibold text-cream">{t('v6.soulNavProfile')}</h2>
                <p className="mt-0.5 text-caption text-cream/55">{t('v6.soulProfileDesc')}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setGenTarget({
                    kind: 'character',
                    castId: lead.id,
                    slotLabel: lead.name || story.title || 'Soul',
                    defaultName: lead.name || story.title || 'Soul',
                    defaultWish: lead.about || soulCfg.description.slice(0, 220),
                    initialRefs: lead.portrait ? [lead.portrait] : [],
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill bg-marquee px-3.5 py-1.5 text-caption font-semibold text-ink hover:opacity-95"
              >
                <IconWand size={14} />
                {t('v6.soulGenPortrait')}
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
              {/* 3:4 Frontia Portrait Card */}
              <div className="flex flex-col gap-2">
                <div className="relative aspect-[3/4] w-full overflow-hidden rounded-card border border-cream/[0.12] bg-ink">
                  {portraitSrc ? (
                    <img
                      src={portraitSrc}
                      alt={lead.name || story.title}
                      className="size-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-cream/35">
                      <IconSparkles size={24} />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setGenTarget({
                      kind: 'place',
                      slotLabel: t('v8.soulTone.chatBackdropBtn'),
                      defaultName: `${lead.name || story.title || 'Soul'} BG`.slice(0, 40),
                      defaultWish:
                        story.synopsis ||
                        soulCfg.description.slice(0, 180) ||
                        'Moody atmospheric interior backdrop for 1:1 character chat',
                      initialRefs: [],
                    })
                  }
                  className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-cream/15 bg-ink/80 px-2 text-micro font-medium text-cream/80 transition-colors hover:border-marquee/60 hover:text-cream"
                >
                  <IconImage size={12} />
                  {t('v8.soulTone.chatBackdropBtn')}
                </button>
              </div>

              {/* Frontia Soul Profile Fields */}
              <div className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-micro text-cream/70">
                    <span>{t('v6.soulNameLabel')}</span>
                    <input
                      value={lead.name}
                      onChange={(e) => {
                        const val = e.target.value.slice(0, 40)
                        onEdit((d) => ({
                          ...d,
                          title: val || d.title,
                          format: 'chat-rp',
                          cast:
                            d.cast.length > 0
                              ? d.cast.map((c, idx) => (idx === 0 ? { ...c, name: val } : c))
                              : [{ ...lead, name: val }],
                        }))
                      }}
                      placeholder={t('v6.soulNamePlaceholder')}
                      className="h-10 rounded-md bg-ink/85 px-3 text-small text-cream focus:ring-1 focus:ring-marquee/60 focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-micro text-cream/70">
                    <span>{t('v6.soulStatusLabel')}</span>
                    <input
                      value={story.tagline}
                      onChange={(e) =>
                        onEdit((d) => ({ ...d, tagline: e.target.value.slice(0, 140) }))
                      }
                      placeholder={t('v6.soulStatusPlaceholder')}
                      className="h-10 rounded-md bg-ink/85 px-3 text-small text-cream focus:ring-1 focus:ring-marquee/60 focus:outline-none"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1 text-micro text-cream/70">
                  <span>{t('v6.soulShortAboutLabel')}</span>
                  <textarea
                    rows={2}
                    value={lead.about}
                    onChange={(e) => updateLead({ about: e.target.value.slice(0, 800) })}
                    placeholder={t('v6.soulShortAboutPlaceholder')}
                    className="w-full rounded-md bg-ink/85 p-3 text-caption text-cream focus:ring-1 focus:ring-marquee/60 focus:outline-none"
                  />
                </label>

                <div className="rounded-md bg-ink/60 p-3">
                  <CastVoice />
                </div>

                {/* 1-Click Speech Tone & Intensity Presets (Polite -> Banter -> Tsundere -> Raw Slang -> Ruthless Dark + Anti-Preach) */}
                <div className="flex flex-col gap-2 rounded-md border border-cream/[0.08] bg-ink/55 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-micro font-semibold text-cream/80">
                      {t('v8.soulTone.heading')}
                    </span>
                    <span className="text-micro text-cream/45">{t('v8.soulTone.hint')}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        'tone-gentle',
                        'tone-banter',
                        'tone-tsundere',
                        'tone-raw-slang',
                        'tone-ruthless-dark',
                        'anti-preach',
                      ] as const
                    ).map((presetId) => {
                      const spec = SOUL_OOC_PRESETS.find((p) => p.id === presetId)
                      if (!spec) return null
                      const active = soulCfg.oocDirectives.includes(spec.directive)
                      const isEdgy =
                        presetId === 'tone-raw-slang' || presetId === 'tone-ruthless-dark'
                      return (
                        <button
                          key={presetId}
                          type="button"
                          onClick={() => {
                            const nextOoc = active
                              ? soulCfg.oocDirectives.filter((d) => d !== spec.directive)
                              : [...soulCfg.oocDirectives, spec.directive].slice(0, 12)
                            updateSoul({
                              ...soulCfg,
                              oocDirectives: nextOoc,
                              ...(isEdgy && !active
                                ? {
                                    contentRating: 'mature-drama',
                                    flagLevel: presetId === 'tone-ruthless-dark' ? 'red' : 'yellow',
                                  }
                                : {}),
                            })
                          }}
                          className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
                            active
                              ? isEdgy
                                ? 'bg-onair text-ink'
                                : 'bg-marquee text-ink'
                              : 'bg-cream/[0.06] text-cream/75 hover:bg-cream/[0.12] hover:text-cream'
                          }`}
                        >
                          {t(`v4.soulAdv.ooc_${presetId}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {advancedMode && (
            <SoulAdvancedEditor value={soulCfg} onChange={updateSoul} lockedTab="identity" />
          )}
        </>
      )}

      {/* Sections 2, 3, 4: Khui AI Focused Editors */}
      {(section === 'openings' || section === 'missions' || section === 'lorebook') && (
        <SoulAdvancedEditor value={soulCfg} onChange={updateSoul} lockedTab={editorTabForSection} />
      )}

      {/* Section 5: Real AI Behavior + Tags/Flags + Multi-Language Pack + 1-Click Publish to /chat & /souls */}
      {section === 'publish' && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 rounded-card border border-cream/[0.09] bg-cream/[0.025] p-5">
            <div className="flex items-center gap-1.5">
              <h2 className="text-lead font-semibold text-cream">{t('v4.settings.aiTitle')}</h2>
              <FieldHelpTip text={t('v4.settings.aiHelp')} />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {(['fast', 'balanced', 'deep'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => updatePres({ storyAiTier: tier })}
                  className={`cursor-pointer rounded-md p-3 text-left transition-colors ${
                    pres.storyAiTier === tier
                      ? 'bg-cream/[0.1] text-cream ring-1 ring-marquee'
                      : 'bg-cream/[0.03] text-cream/70 hover:bg-cream/[0.06]'
                  }`}
                >
                  <span className="block text-small font-semibold">
                    {t(`v4.settings.aiTier_${tier}`)}
                  </span>
                  <span className="mt-0.5 block text-micro text-cream/50">
                    {t(`v4.settings.aiTierDesc_${tier}`)}
                  </span>
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center justify-between rounded-md bg-ink/70 px-3.5 py-2.5 text-small text-cream/85">
              <span className="inline-flex items-center gap-1.5">
                {t('v4.settings.reduceProtag')}
                <FieldHelpTip text={t('v4.settings.reduceProtagHelp')} />
              </span>
              <input
                type="checkbox"
                checked={pres.reduceProtagonistSpeech}
                onChange={(e) => updatePres({ reduceProtagonistSpeech: e.target.checked })}
                className="accent-marquee"
              />
            </label>
          </section>

          <SoulAdvancedEditor value={soulCfg} onChange={updateSoul} lockedTab="tags" />

          <TranslationPackPanel story={story} saved={saved} signedIn={signedIn} persist={persist} />

          <section className="flex flex-col gap-3 rounded-card border border-cream/[0.12] bg-cream/[0.03] p-5">
            <div>
              <h2 className="text-lead font-semibold text-cream">{t('v6.soulPublishHeading')}</h2>
              <p className="mt-0.5 text-caption text-cream/55">{t('v6.soulPublishSubtitle')}</p>
            </div>
            {errorMsg && <p className="text-caption text-onair">{errorMsg}</p>}
            <button
              type="button"
              disabled={!signedIn || publishing}
              onClick={() => void handlePublishSoul()}
              className="h-12 w-full cursor-pointer rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee text-body font-semibold text-ink transition-opacity hover:opacity-95 disabled:opacity-45"
            >
              {publishing ? t('publish.publishing') : t('v6.soulPublishCta')}
            </button>
          </section>
        </div>
      )}

      {genTarget && (
        <AssetGenModal
          story={story}
          target={genTarget}
          onClose={() => setGenTarget(null)}
          onOpenFreeLibrary={() => setGenTarget(null)}
          onApplyAsset={(assetId) => {
            if (genTarget.kind === 'place') {
              onEdit((d) => ({
                ...d,
                cover: {
                  ...(d.cover ?? {}),
                  backdrop: assetId as CreatedStory['scenes'][number]['backdrop'],
                },
                scenes: d.scenes.map((sc, idx) =>
                  idx === 0
                    ? { ...sc, backdrop: assetId as CreatedStory['scenes'][number]['backdrop'] }
                    : sc,
                ),
              }))
            } else {
              updateLead({ portrait: assetId as CreatedStory['cast'][number]['portrait'] })
            }
            setGenTarget(null)
          }}
        />
      )}
    </div>
  )
}
