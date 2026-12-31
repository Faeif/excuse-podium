import {
  type CreatedStory,
  DISPLAY_VIEW_MODES,
  type DisplayViewMode,
  defaultSoulConfig,
  evaluateProductionQuality,
  HUD_PRESETS,
  type HudPreset,
  type ProductionAuditReport,
  playTest,
  type SavedStory,
  type StoryPresentation,
  unreachedEndings,
} from '@ep/contracts'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import { FieldHelpTip } from '../../ui/FieldHelpTip.tsx'
import {
  IconBookOpen,
  IconCube,
  IconFilm,
  IconMessageCircle,
  IconPlus,
  IconSparkles,
} from '../../ui/StudioIcons.tsx'
import { runStoryAudit } from '../create/buildApi.ts'
import { publishMyStory } from '../create/madeStories.ts'
import { SoulAdvancedEditor } from './SoulAdvancedEditor.tsx'

const MODE_ICON = {
  drama: IconFilm,
  novel: IconBookOpen,
  'chat-rp': IconMessageCircle,
  'game-stage': IconCube,
} as const

/**
 * Tab 3: Unified Settings (4 Display Modes, AI Tiers & Rules, Status Vars, Lorebook) + 1-Click Publish Panel.
 * Single source of truth for Publishing: audits quality (0-100), publishes, and redirects straight to `/s/:slug`.
 */
export function SettingsPublishWorkspace({
  story,
  saved,
  signedIn,
  persist,
  onEdit,
  onPublished,
}: {
  story: CreatedStory
  saved: SavedStory | null
  signedIn: boolean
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

  const updatePres = (patch: Partial<StoryPresentation>) => {
    onEdit((draft) => ({
      ...draft,
      presentation: { ...pres, ...patch },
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
      // Run server-side automated playtest audit so long stories never force manual playthrough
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
      {/* 1. Presentation Modes (Frontia 13_editor_direction.png + 4 EP Formats) */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lead font-semibold text-cream">{t('v4.settings.directionTitle')}</h2>
          <FieldHelpTip text={t('v4.settings.directionHelp')} />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {DISPLAY_VIEW_MODES.map((mode: DisplayViewMode) => {
            const Icon = MODE_ICON[mode]
            const active = pres.viewMode === mode
            return (
              <button
                key={mode}
                type="button"
                onClick={() => updatePres({ viewMode: mode, isSoulOnly: mode === 'chat-rp' })}
                className={`flex cursor-pointer flex-col gap-2 rounded-card p-3.5 text-left transition-all ${
                  active
                    ? 'bg-cream/[0.1] text-cream ring-1 ring-marquee'
                    : 'bg-cream/[0.03] text-cream/70 ring-1 ring-cream/[0.08] hover:bg-cream/[0.06] hover:text-cream'
                }`}
              >
                <span className="flex size-8 items-center justify-center rounded-md bg-ink-soft text-marquee">
                  <Icon size={16} />
                </span>
                <span className="text-small font-semibold">{t(`v4.modes.${mode}.title`)}</span>
                <span className="text-micro text-cream/50">{t(`v4.modes.${mode}.desc`)}</span>
              </button>
            )
          })}
        </div>

        {/* Cast Layout + Modular HUD Preset */}
        <div className="grid gap-3 pt-1 sm:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-md bg-cream/[0.03] p-3.5">
            <div className="flex items-center gap-1.5 text-caption font-medium text-cream/80">
              <span>{t('v4.settings.hudPreset')}</span>
              <FieldHelpTip text={t('v4.settings.hudPresetHelp')} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {HUD_PRESETS.map((hud: HudPreset) => (
                <button
                  key={hud}
                  type="button"
                  onClick={() => updatePres({ hudPreset: hud })}
                  className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
                    pres.hudPreset === hud
                      ? 'bg-cream text-ink'
                      : 'bg-cream/[0.06] text-cream/65 hover:text-cream'
                  }`}
                >
                  {t(`v4.hud.${hud}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2 rounded-md bg-cream/[0.03] p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-caption text-cream/85">
                {t('v4.settings.castLayout')}
                <FieldHelpTip text={t('v4.settings.castLayoutHelp')} align="right" />
              </span>
              <div className="inline-flex rounded-sm bg-ink p-0.5 text-micro">
                {(['group', 'focus'] as const).map((cl) => (
                  <button
                    key={cl}
                    type="button"
                    onClick={() => updatePres({ castLayout: cl })}
                    className={`cursor-pointer rounded-tail px-2 py-0.5 ${
                      pres.castLayout === cl ? 'bg-cream/[0.15] text-cream' : 'text-cream/50'
                    }`}
                  >
                    {t(`v4.settings.layout_${cl}`)}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex cursor-pointer items-center justify-between text-caption text-cream/85">
              <span>{t('v4.settings.showStatusToast')}</span>
              <input
                type="checkbox"
                checked={pres.showStatusToast}
                onChange={(e) => updatePres({ showStatusToast: e.target.checked })}
                className="accent-marquee"
              />
            </label>
          </div>
        </div>
        {/* Khui-AI-Grade Soul Advanced Editor (shown automatically for Soul / chat-rp worlds) */}
        {(pres.isSoulOnly || pres.viewMode === 'chat-rp' || story.format === 'chat-rp') && (
          <div className="pt-2">
            <SoulAdvancedEditor
              value={story.soulConfig ?? defaultSoulConfig()}
              onChange={(soulConfig) => onEdit((draft) => ({ ...draft, soulConfig }))}
            />
          </div>
        )}
      </section>

      {/* 2. AI Storytelling Tier & Rules (No ugly raw model IDs!) */}
      <section className="flex flex-col gap-3 border-t border-cream/[0.08] pt-5">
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

        <div className="grid gap-2.5 sm:grid-cols-2">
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
          <label className="flex cursor-pointer items-center justify-between rounded-md bg-cream/[0.03] px-3.5 py-2.5 text-small text-cream/85">
            <span className="inline-flex items-center gap-1.5">
              {t('v4.settings.enableDice')}
              <FieldHelpTip text={t('v4.settings.enableDiceHelp')} align="right" />
            </span>
            <input
              type="checkbox"
              checked={pres.enableDice}
              onChange={(e) => updatePres({ enableDice: e.target.checked })}
              className="accent-marquee"
            />
          </label>
        </div>

        {/* Classic Rules & Judging Controls (absorbed from retired Pro RulesPanel) */}
        <div className="grid gap-2.5 rounded-md bg-cream/[0.03] p-3.5 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-micro text-cream/70">
            <span>{t('rules.judge')}</span>
            <select
              value={story.rules.judge}
              onChange={(e) => {
                const judge = e.target.value as 'ai' | 'words'
                onEdit((draft) => ({ ...draft, rules: { ...draft.rules, judge } }))
              }}
              className="h-9 rounded-sm bg-ink/80 px-2.5 text-caption text-cream focus:outline-none"
            >
              <option value="ai" className="bg-ink">
                AI
              </option>
              <option value="words" className="bg-ink">
                {t('rules.judges.words')}
              </option>
            </select>
          </label>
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
          <label className="flex flex-col gap-1 text-micro text-cream/70">
            <span>{t('rules.strictness')}</span>
            <select
              value={story.rules.strictness}
              onChange={(e) => {
                const strictness = e.target.value as 'easy' | 'normal' | 'strict'
                onEdit((draft) => ({ ...draft, rules: { ...draft.rules, strictness } }))
              }}
              className="h-9 rounded-sm bg-ink/80 px-2.5 text-caption text-cream focus:outline-none"
            >
              <option value="easy" className="bg-ink">
                {t('rules.strict.easy')}
              </option>
              <option value="normal" className="bg-ink">
                {t('rules.strict.normal')}
              </option>
              <option value="strict" className="bg-ink">
                {t('rules.strict.strict')}
              </option>
            </select>
          </label>
        </div>
      </section>

      {/* 3. Dynamic Status Variables (Number + Text) */}
      <section className="flex flex-col gap-3 border-t border-cream/[0.08] pt-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <h2 className="text-lead font-semibold text-cream">{t('v4.settings.statusTitle')}</h2>
            <FieldHelpTip text={t('v4.settings.statusHelp')} />
          </div>
          <button
            type="button"
            onClick={() => {
              const id = `stat-${(story.statusVars?.length ?? 0) + 1}`
              onEdit((draft) => ({
                ...draft,
                statusVars: [
                  ...(draft.statusVars ?? []),
                  {
                    id,
                    label: t('v4.settings.newStatus'),
                    kind: 'text' as const,
                    initialValue: '',
                    rules: '',
                    isPrimary: false,
                    showInHud: true,
                  },
                ].slice(0, 12),
              }))
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-cream/[0.07] px-2.5 py-1 text-caption text-cream hover:bg-cream/[0.12]"
          >
            <IconPlus size={13} />
            {t('v4.settings.addStatus')}
          </button>
        </div>
        {(story.statusVars ?? []).map((sv) => (
          <div
            key={sv.id}
            className="grid gap-2 rounded-md bg-cream/[0.03] p-3 sm:grid-cols-[1fr_1fr_auto]"
          >
            <input
              value={sv.label}
              onChange={(e) => {
                const val = e.target.value
                onEdit((draft) => ({
                  ...draft,
                  statusVars: (draft.statusVars ?? []).map((x) =>
                    x.id === sv.id ? { ...x, label: val.slice(0, 48) } : x,
                  ),
                }))
              }}
              placeholder={t('v4.settings.statusNamePlaceholder')}
              className="h-9 rounded-sm bg-ink/70 px-2.5 text-caption text-cream focus:outline-none"
            />
            <input
              value={sv.initialValue}
              onChange={(e) => {
                const val = e.target.value
                onEdit((draft) => ({
                  ...draft,
                  statusVars: (draft.statusVars ?? []).map((x) =>
                    x.id === sv.id ? { ...x, initialValue: val.slice(0, 120) } : x,
                  ),
                }))
              }}
              placeholder={t('v4.settings.statusInitPlaceholder')}
              className="h-9 rounded-sm bg-ink/70 px-2.5 text-caption text-cream focus:outline-none"
            />
            <label className="flex cursor-pointer items-center gap-1.5 text-micro text-cream/70">
              <input
                type="checkbox"
                checked={sv.showInHud}
                onChange={(e) => {
                  const checked = e.target.checked
                  onEdit((draft) => ({
                    ...draft,
                    statusVars: (draft.statusVars ?? []).map((x) =>
                      x.id === sv.id ? { ...x, showInHud: checked } : x,
                    ),
                  }))
                }}
                className="accent-marquee"
              />
              HUD
            </label>
          </div>
        ))}
      </section>

      {/* 4. Unified Production Score & 1-Click Publish -> Auto-Redirect to Play */}
      <section className="flex flex-col gap-4 rounded-card border border-cream/[0.12] bg-cream/[0.03] p-5">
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

        {/* 5 Quality Checks */}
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

        {/* Automatic Zero-Coin Branch Balance Readout (Replaces "ทดสอบ 400 รอบ" jargon) */}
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

        {/* Description + Synopsis */}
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
      </section>
    </div>
  )
}
