import {
  BOX_STYLES,
  type BoxStyle,
  type CreatedStory,
  evaluateProductionQuality,
  HUD_STYLES,
  type HudStyle,
  type ProductionAuditReport,
  playTest,
  type SavedStory,
  type StoryFormat,
  type StoryPresentation,
  type StoryTheme,
  unreachedEndings,
} from '@ep/contracts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import { FieldHelpTip } from '../../ui/FieldHelpTip.tsx'
import { ObsidianSelect } from '../../ui/ObsidianSelect.tsx'
import {
  IconBookOpen,
  IconCube,
  IconFilm,
  IconMapBranch,
  IconPlus,
  IconSparkles,
  IconUsers,
  IconX,
} from '../../ui/StudioIcons.tsx'
import { runStoryAudit } from '../create/buildApi.ts'
import { publishMyStory } from '../create/madeStories.ts'
import { TranslationPackPanel } from './TranslationPackPanel.tsx'

export type SettingsFocusSection = 'look' | 'ai' | 'publish'

type EpisodeOnlyFormat = Exclude<StoryFormat, 'chat-rp'>

const EPISODE_FORMAT_PRESETS: ReadonlyArray<{
  format: EpisodeOnlyFormat
  icon: typeof IconFilm
  theme: StoryTheme
  viewMode: StoryPresentation['viewMode']
}> = [
  {
    format: 'anime-vn',
    icon: IconFilm,
    theme: { boxStyle: 'vn-classic', font: 'display', hudStyle: 'hearts' },
    viewMode: 'drama',
  },
  {
    format: 'webtoon',
    icon: IconBookOpen,
    theme: { boxStyle: 'comic-bubble', font: 'comic', hudStyle: 'hearts' },
    viewMode: 'novel',
  },
  {
    format: 'mystery-escape',
    icon: IconMapBranch,
    theme: { boxStyle: 'courtroom', font: 'serif', hudStyle: 'gauge' },
    viewMode: 'drama',
  },
  {
    format: 'rpg-battle',
    icon: IconSparkles,
    theme: { boxStyle: 'retro-rpg', font: 'pixel', hudStyle: 'rpg-bars' },
    viewMode: 'drama',
  },
  {
    format: 'viral-shorts',
    icon: IconCube,
    theme: { boxStyle: 'viral-shorts', font: 'display', hudStyle: 'minimal' },
    viewMode: 'game-stage',
  },
  {
    format: 'party-social',
    icon: IconUsers,
    theme: { boxStyle: 'showtime', font: 'display', hudStyle: 'podium' },
    viewMode: 'game-stage',
  },
]

/**
 * Episode Settings & 1-Click Publish Workspace (Zero Dead Knobs!):
 * Every single control directly drives real Player & AI runtime fields:
 * - Look & Meters: `story.format`, `story.theme` (boxStyle/hudStyle), and real `story.meters`
 * - AI & Rules: `presentation.storyAiTier`, `presentation.reduceProtagonistSpeech`, `story.rules`
 * - Publish: Production Audit (0-100), Multi-Language Localization Pack, and 1-Click Publish to `/s/:slug`
 */
export function SettingsPublishWorkspace({
  story,
  saved,
  signedIn,
  focusSection = 'look',
  persist,
  onEdit,
  onPublished,
}: {
  story: CreatedStory
  saved: SavedStory | null
  signedIn: boolean
  focusSection?: SettingsFocusSection | undefined
  persist: () => Promise<SavedStory | null>
  onEdit: (change: (draft: CreatedStory) => CreatedStory) => void
  onPublished: (saved: SavedStory) => void
}) {
  const { t } = useTranslation('studio')
  const [, navigate] = useLocation()
  const [auditReport, setAuditReport] = useState<ProductionAuditReport | null>(null)
  const [auditing, setAuditing] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const lookRef = useRef<HTMLElement>(null)
  const aiRef = useRef<HTMLElement>(null)
  const publishRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const target =
      focusSection === 'ai'
        ? aiRef.current
        : focusSection === 'publish'
          ? publishRef.current
          : lookRef.current
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [focusSection])

  const liveReport = useMemo(
    () => auditReport ?? evaluateProductionQuality(story),
    [auditReport, story],
  )

  const balanceSummary = useMemo(() => {
    try {
      const sim = playTest(story, 400)
      const unreachable = unreachedEndings(story) ?? []
      return {
        sim,
        reachableCount: Math.max(0, story.endings.length - unreachable.length),
        totalEndings: story.endings.length,
        estMinutes: Math.max(1, Math.round(sim.lines / 9)),
      }
    } catch {
      return null
    }
  }, [story])

  const pres: StoryPresentation = story.presentation ?? {
    viewMode: 'drama',
    castLayout: 'group',
    hudPreset: 'romance',
    showStatusToast: true,
    reduceProtagonistSpeech: true,
    enableDice: false,
    protagonistMode: 'custom',
    storyAiTier: 'balanced',
  }

  const theme: StoryTheme = story.theme ?? {
    boxStyle: 'vn-classic',
    font: 'display',
    hudStyle: 'hearts',
  }

  const updatePres = (patch: Partial<StoryPresentation>) => {
    onEdit((draft) => ({
      ...draft,
      presentation: { ...pres, ...patch },
    }))
  }

  const updateTheme = (patch: Partial<StoryTheme>) => {
    onEdit((draft) => ({
      ...draft,
      theme: { ...theme, ...patch },
    }))
  }

  const applyEpisodeFormat = (preset: (typeof EPISODE_FORMAT_PRESETS)[number]) => {
    onEdit((draft) => ({
      ...draft,
      format: preset.format,
      theme: { ...theme, ...preset.theme },
      presentation: {
        ...pres,
        viewMode: preset.viewMode,
        isSoulOnly: false,
      },
    }))
  }

  const handleAudit = async () => {
    setErrorMsg(null)
    setAuditing(true)
    try {
      const current = await persist()
      if (!current) {
        setErrorMsg(t('publish.failed'))
        return
      }
      const res = await runStoryAudit(current.id)
      if (res) setAuditReport(res.report)
    } finally {
      setAuditing(false)
    }
  }

  const handlePublishAndPlay = async () => {
    setErrorMsg(null)
    setPublishing(true)
    try {
      const current = await persist()
      if (!current) {
        setErrorMsg(t('publish.failed'))
        return
      }
      const audited = await runStoryAudit(current.id)
      if (audited) setAuditReport(audited.report)
      if (audited && !audited.report.aiAuditPassed) {
        setErrorMsg(t('v4.publish.auditBlocked'))
        return
      }
      const pub = await publishMyStory(current.id)
      onPublished(pub)
      navigate(`/s/${pub.slug}`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('publish.failed'))
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-7 overflow-y-auto p-5 pb-16 [scrollbar-width:thin]">
      {/* 1. Real Episode Format, Visual Theme & Active Meters (100% Runtime-Wired) */}
      <section ref={lookRef} className="flex flex-col gap-4 scroll-mt-4">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lead font-semibold text-cream">{t('v6.settingsLookTitle')}</h2>
          <FieldHelpTip text={t('v4.settings.directionHelp')} />
        </div>

        {/* 6 Real Episode Formats */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {EPISODE_FORMAT_PRESETS.map((preset) => {
            const Icon = preset.icon
            const active = (story.format ?? 'anime-vn') === preset.format
            return (
              <button
                key={preset.format}
                type="button"
                onClick={() => applyEpisodeFormat(preset)}
                className={`flex cursor-pointer flex-col gap-1.5 rounded-card p-3.5 text-left transition-all ${
                  active
                    ? 'bg-cream/[0.1] text-cream ring-1 ring-marquee'
                    : 'bg-cream/[0.03] text-cream/70 ring-1 ring-cream/[0.08] hover:bg-cream/[0.06] hover:text-cream'
                }`}
              >
                <span className="flex size-8 items-center justify-center rounded-md bg-ink-soft text-marquee">
                  <Icon size={16} />
                </span>
                <span className="text-small font-semibold">
                  {t(`v6.epFormat.${preset.format}.title`)}
                </span>
                <span className="text-micro text-cream/50">
                  {t(`v6.epFormat.${preset.format}.desc`)}
                </span>
              </button>
            )
          })}
        </div>

        {/* Real Dialogue Box Style & HUD Style (live-reflected in StoryTeller & Preview!) */}
        <div className="grid gap-3 rounded-md bg-cream/[0.03] p-3.5 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 text-micro text-cream/70">
            <span>{t('v6.settingsBoxStyle')}</span>
            <ObsidianSelect
              ariaLabel={t('v6.settingsBoxStyle')}
              value={theme.boxStyle}
              options={BOX_STYLES.map((b: BoxStyle) => ({
                value: b,
                label: t(`v6.boxStyle.${b}`),
              }))}
              onChange={(val) => updateTheme({ boxStyle: val as BoxStyle })}
            />
          </div>
          <div className="flex flex-col gap-1.5 text-micro text-cream/70">
            <span>{t('v4.settings.hudPreset')}</span>
            <ObsidianSelect
              ariaLabel={t('v4.settings.hudPreset')}
              value={theme.hudStyle}
              options={HUD_STYLES.map((h: HudStyle) => ({
                value: h,
                label: t(`v6.hudStyle.${h}`),
              }))}
              onChange={(val) => updateTheme({ hudStyle: val as HudStyle })}
            />
          </div>
        </div>

        {/* Real Active Game Meters (`story.meters` — rendered in SoloHud & updated in soloPlay!) */}
        <div className="flex flex-col gap-2.5 rounded-md bg-cream/[0.03] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-small font-semibold text-cream">
                {t('v4.settings.statusTitle')}
              </span>
              <FieldHelpTip text={t('v4.settings.statusHelp')} />
            </div>
            {story.meters.length < 5 && (
              <button
                type="button"
                onClick={() => {
                  const idx = story.meters.length + 1
                  onEdit((draft) => ({
                    ...draft,
                    meters: [
                      ...draft.meters,
                      {
                        id: `meter-${idx}`,
                        label: t('v4.settings.newStatus'),
                        start: 0,
                        goal: 6,
                      },
                    ].slice(0, 5),
                  }))
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-cream/[0.07] px-2.5 py-1 text-micro text-cream hover:bg-cream/[0.12]"
              >
                <IconPlus size={12} />
                {t('v4.settings.addStatus')}
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {story.meters.map((meter) => (
              <div
                key={meter.id}
                className="grid items-center gap-2 rounded-sm bg-ink/60 p-2.5 sm:grid-cols-[1fr_92px_92px_auto]"
              >
                <input
                  value={meter.label}
                  onChange={(e) => {
                    const val = e.target.value.slice(0, 40)
                    onEdit((draft) => ({
                      ...draft,
                      meters: draft.meters.map((m) =>
                        m.id === meter.id ? { ...m, label: val } : m,
                      ),
                    }))
                  }}
                  placeholder={t('v4.settings.statusNamePlaceholder')}
                  className="h-9 rounded-sm bg-cream/[0.04] px-2.5 text-caption text-cream focus:outline-none"
                />
                <label className="flex items-center gap-1.5 text-micro text-cream/60">
                  <span>{t('v6.meterStart')}</span>
                  <input
                    type="number"
                    min={-10}
                    max={10}
                    value={meter.start}
                    onChange={(e) => {
                      const v = Math.max(-10, Math.min(10, Number(e.target.value) || 0))
                      onEdit((draft) => ({
                        ...draft,
                        meters: draft.meters.map((m) =>
                          m.id === meter.id ? { ...m, start: v } : m,
                        ),
                      }))
                    }}
                    className="h-8 w-14 rounded-sm bg-cream/[0.04] px-2 text-caption text-cream tabular-nums focus:outline-none"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-micro text-cream/60">
                  <span>{t('v6.meterGoal')}</span>
                  <input
                    type="number"
                    min={-10}
                    max={10}
                    value={meter.goal}
                    onChange={(e) => {
                      const v = Math.max(-10, Math.min(10, Number(e.target.value) || 0))
                      onEdit((draft) => ({
                        ...draft,
                        meters: draft.meters.map((m) =>
                          m.id === meter.id ? { ...m, goal: v } : m,
                        ),
                      }))
                    }}
                    className="h-8 w-14 rounded-sm bg-cream/[0.04] px-2 text-caption text-cream tabular-nums focus:outline-none"
                  />
                </label>
                {story.meters.length > 1 && (
                  <button
                    type="button"
                    aria-label={t('close')}
                    onClick={() =>
                      onEdit((draft) => ({
                        ...draft,
                        meters: draft.meters.filter((m) => m.id !== meter.id),
                      }))
                    }
                    className="flex size-8 cursor-pointer items-center justify-center rounded-sm text-cream/50 hover:bg-onair/15 hover:text-onair"
                  >
                    <IconX size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Real AI Storytelling Tier & Game Rules */}
      <section
        ref={aiRef}
        className="flex flex-col gap-3 border-t border-cream/[0.08] pt-5 scroll-mt-4"
      >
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

        <label className="flex cursor-pointer items-center justify-between rounded-md bg-cream/[0.03] px-3.5 py-2.5 text-small text-cream/85">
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

        {/* Classic Rules & Judging Controls (Zero Native <select>) */}
        <div className="grid gap-2.5 rounded-md bg-cream/[0.03] p-3.5 sm:grid-cols-3">
          <div className="flex flex-col gap-1 text-micro text-cream/70">
            <span>{t('rules.judge')}</span>
            <ObsidianSelect
              ariaLabel={t('rules.judge')}
              value={story.rules.judge}
              options={[
                { value: 'ai', label: 'AI' },
                { value: 'words', label: t('rules.judges.words') },
              ]}
              onChange={(val) => {
                const judge = val as 'ai' | 'words'
                onEdit((draft) => ({ ...draft, rules: { ...draft.rules, judge } }))
              }}
            />
          </div>
          <label className="flex flex-col gap-1 text-micro text-cream/70">
            <span>{t('rules.rounds')}</span>
            <input
              type="number"
              min={1}
              max={6}
              value={story.rules.rounds}
              onChange={(e) => {
                const rounds = Math.max(1, Math.min(6, Number(e.target.value) || 1))
                onEdit((draft) => ({ ...draft, rules: { ...draft.rules, rounds } }))
              }}
              className="h-9 rounded-sm bg-ink/80 px-2.5 text-caption text-cream focus:outline-none"
            />
          </label>
          <div className="flex flex-col gap-1 text-micro text-cream/70">
            <span>{t('rules.strictness')}</span>
            <ObsidianSelect
              ariaLabel={t('rules.strictness')}
              value={story.rules.strictness}
              options={[
                { value: 'easy', label: t('rules.strict.easy') },
                { value: 'normal', label: t('rules.strict.normal') },
                { value: 'strict', label: t('rules.strict.strict') },
              ]}
              onChange={(val) => {
                const strictness = val as 'easy' | 'normal' | 'strict'
                onEdit((draft) => ({ ...draft, rules: { ...draft.rules, strictness } }))
              }}
            />
          </div>
        </div>
      </section>

      {/* 3. Multi-Language Localization Pack + Unified Production Score & 1-Click Publish */}
      <section
        ref={publishRef}
        className="flex flex-col gap-4 border-t border-cream/[0.08] pt-5 scroll-mt-4"
      >
        <TranslationPackPanel story={story} saved={saved} signedIn={signedIn} persist={persist} />

        <div className="flex flex-col gap-4 rounded-card border border-cream/[0.12] bg-cream/[0.03] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lead font-semibold text-cream">{t('v4.publish.heading')}</h2>
              <p className="mt-0.5 text-caption text-cream/55">{t('v4.publish.subtitle')}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-pill bg-marquee/15 px-3 py-1 font-mono text-small font-semibold text-marquee tabular-nums">
                {liveReport.score}/100 · {t(`v4.publish.tier_${liveReport.tier}`)}
              </span>
              <button
                type="button"
                disabled={!signedIn || auditing}
                onClick={() => void handleAudit()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-cream/[0.08] px-3 py-1.5 text-caption font-medium text-cream hover:bg-cream/[0.14] disabled:opacity-40"
              >
                <IconSparkles size={13} />
                {auditing ? t('v4.publish.auditing') : t('v4.publish.runAudit')}
              </button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-5">
            {liveReport.checks.map((ck) => (
              <div
                key={ck.id}
                className={`rounded-md p-2.5 text-left ${
                  ck.ok ? 'bg-saved/10 text-cream' : 'bg-cream/[0.04] text-cream/65'
                }`}
              >
                <span className="block text-micro font-medium text-cream/60">
                  {t(`v4.publish.check_${ck.id}`)}
                </span>
                <span className="mt-0.5 block font-mono text-small font-semibold tabular-nums">
                  {ck.points}/{ck.maxPoints}
                </span>
              </div>
            ))}
          </div>

          {balanceSummary && (
            <div className="flex flex-col gap-2 rounded-md bg-ink/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
                <span className="font-medium text-cream/85">{t('v4.publish.balanceHeading')}</span>
                <span className="font-mono text-micro text-cream/65 tabular-nums">
                  {t('v4.publish.balanceStats', {
                    reachable: balanceSummary.reachableCount,
                    total: balanceSummary.totalEndings,
                    minutes: balanceSummary.estMinutes,
                    choices: balanceSummary.sim.choices,
                  })}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {balanceSummary.sim.endings.map((ed) => (
                  <span
                    key={ed.id}
                    className={`rounded-pill px-2.5 py-0.5 text-micro tabular-nums ${
                      ed.share > 0 ? 'bg-saved/15 text-saved' : 'bg-onair/15 text-onair'
                    }`}
                  >
                    {ed.title} · {ed.share}%
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="text-caption text-cream/70">{t('v4.publish.titleField')}</span>
              <input
                value={story.title}
                onChange={(e) => onEdit((d) => ({ ...d, title: e.target.value.slice(0, 80) }))}
                className="h-10 rounded-md bg-ink/80 px-3 text-small text-cream focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-caption text-cream/70">{t('v4.publish.taglineField')}</span>
              <input
                value={story.tagline}
                onChange={(e) => onEdit((d) => ({ ...d, tagline: e.target.value.slice(0, 140) }))}
                className="h-10 rounded-md bg-ink/80 px-3 text-small text-cream focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-caption text-cream/80">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={story.remix}
                onChange={(e) => onEdit((d) => ({ ...d, remix: e.target.checked }))}
                className="accent-marquee"
              />
              {t('publish.remix')}
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={story.adult ?? false}
                onChange={(e) =>
                  onEdit(({ adult: _drop, ...d }) => (e.target.checked ? { ...d, adult: true } : d))
                }
                className="accent-marquee"
              />
              {t('publish.adult')}
            </label>
          </div>

          {errorMsg && <p className="text-caption text-onair">{errorMsg}</p>}

          <button
            type="button"
            disabled={!signedIn || publishing}
            onClick={() => void handlePublishAndPlay()}
            className="h-12 w-full cursor-pointer rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee text-body font-semibold text-ink transition-opacity hover:opacity-95 disabled:opacity-45"
          >
            {publishing
              ? t('publish.publishing')
              : saved?.version
                ? t('v4.publish.updateAndPlay')
                : t('v4.publish.confirmAndPlay')}
          </button>
        </div>
      </section>
    </div>
  )
}
