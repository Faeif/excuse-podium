import {
  CHAT_MODEL_TIERS,
  SOUL_CONTENT_RATINGS,
  SOUL_FLAG_LEVELS,
  SOUL_INTIMACY_LEVELS,
  SOUL_OOC_PRESETS,
  SOUL_PAST_RELATIONSHIPS,
  SOUL_ROMANTIC_LEVELS,
  type SoulConfig,
  type SoulFlagLevel,
} from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ObsidianSelect } from '../../ui/ObsidianSelect.tsx'
import { IconFlag, IconHeart, IconPlus, IconSparkles, IconX } from '../../ui/StudioIcons.tsx'

type SoulTab = 'identity' | 'openings' | 'missions' | 'lorebook' | 'tags'

const FLAG_STYLE: Record<SoulFlagLevel, string> = {
  white: 'border-cream/25 bg-cream/[0.08] text-cream',
  green: 'border-saved/50 bg-saved/15 text-saved',
  yellow: 'border-marquee/55 bg-marquee/15 text-marquee',
  red: 'border-onair/60 bg-onair/20 text-onair',
}

const CURATED_SOUL_TAGS = [
  'tsundere',
  'protective',
  'slow-burn',
  'rivals-to-lovers',
  'secret-crush',
  'detective',
  'fantasy',
  'medical',
  'campus',
  'office',
  'mystery',
  'warm-healer',
] as const

/**
 * Khui-AI-Grade Advanced Soul Character Editor (Draft-Preserving):
 * - Tab 1: Identity, 10k-char Description, Bio, and 1-Click 9-Preset OOC Directive Library
 * - Tab 2: 1-3 Opening Scenes (bundled Player Role + Scenario + Greeting w/ editable toggles)
 * - Tab 3: Initial Relationship Matrix, 4 Personality Axes, and up to 10 Character Missions + Secret Letters
 * - Tab 4: RPG Lorebook (up to 100 entries with Keywords, Secret flag, Probability, Sticky & Cooldown turns)
 * - Tab 5: App-Store-Safe Content Rating (PG / Mature Drama), 4-Color SVG Flag System, Tags, and AI Model Tier
 */
export function SoulAdvancedEditor({
  value,
  onChange,
  lockedTab,
}: {
  value: SoulConfig
  onChange: (next: SoulConfig) => void
  /** When mounted inside dedicated SoulStudioWorkspace sidebar, pins a specific tab and hides redundant inner tab strip. */
  lockedTab?: SoulTab | undefined
}) {
  const { t } = useTranslation('studio')
  const [internalTab, setInternalTab] = useState<SoulTab>(lockedTab ?? 'identity')
  const tab: SoulTab = lockedTab ?? internalTab
  const setTab = setInternalTab
  const [showOocModal, setShowOocModal] = useState(false)

  const patch = (partial: Partial<SoulConfig>) => onChange({ ...value, ...partial })

  const toggleOoc = (directive: string) => {
    const exists = value.oocDirectives.includes(directive)
    patch({
      oocDirectives: exists
        ? value.oocDirectives.filter((d) => d !== directive)
        : [...value.oocDirectives, directive].slice(0, 12),
    })
  }

  return (
    <div className="flex flex-col gap-4 rounded-card border border-cream/[0.12] bg-ink/80 p-4">
      {/* Top 5-Tab Bar (hidden when controlled by SoulStudioWorkspace Left Sidebar) */}
      {!lockedTab && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream/[0.08] pb-3">
          <div className="flex flex-wrap gap-1 rounded-md bg-cream/[0.05] p-0.5">
            {(
              [
                ['identity', t('v4.soulAdv.tabIdentity')],
                ['openings', `${t('v4.soulAdv.tabOpenings')} (${value.openingScenes.length}/3)`],
                ['missions', `${t('v4.soulAdv.tabMissions')} (${value.missions.length}/10)`],
                ['lorebook', `${t('v4.soulAdv.tabLorebook')} (${value.lorebook.length})`],
                ['tags', t('v4.soulAdv.tabTags')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`cursor-pointer rounded-sm px-2.5 py-1 text-micro font-semibold transition-colors ${
                  tab === id ? 'bg-marquee text-ink' : 'text-cream/65 hover:text-cream'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 rounded-pill bg-marquee/15 px-2.5 py-0.5 text-micro font-medium text-marquee">
            <IconSparkles size={11} />
            {t('v4.soulAdv.advancedBadge')}
          </span>
        </div>
      )}

      {/* TAB 1: Identity & OOC Directives */}
      {tab === 'identity' && (
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption font-medium text-cream/80">
                {t('v4.soulAdv.descLabel')}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-micro text-cream/45 tabular-nums">
                  {value.description.length} / 10,000
                </span>
                <button
                  type="button"
                  onClick={() => setShowOocModal((v) => !v)}
                  className="cursor-pointer rounded-pill bg-marquee/15 px-2.5 py-0.5 text-micro font-semibold text-marquee hover:bg-marquee hover:text-ink"
                >
                  {t('v4.soulAdv.oocBtn')} ({value.oocDirectives.length})
                </button>
              </div>
            </div>
            <textarea
              rows={5}
              value={value.description}
              maxLength={10_000}
              onChange={(e) => patch({ description: e.target.value })}
              placeholder={t('v4.soulAdv.descPlaceholder')}
              className="w-full rounded-md bg-ink-soft p-3 text-caption leading-relaxed text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-marquee focus:outline-none"
            />
          </div>

          {showOocModal && (
            <div className="flex flex-col gap-2 rounded-md border border-marquee/35 bg-ink-soft/90 p-3">
              <div className="flex items-center justify-between">
                <strong className="text-caption font-semibold text-cream">
                  {t('v4.soulAdv.oocModalTitle')}
                </strong>
                <button
                  type="button"
                  onClick={() => setShowOocModal(false)}
                  className="cursor-pointer text-micro text-cream/60 hover:text-cream"
                >
                  {t('close')}
                </button>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-3">
                {SOUL_OOC_PRESETS.map((preset) => {
                  const on = value.oocDirectives.includes(preset.directive)
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => toggleOoc(preset.directive)}
                      className={`cursor-pointer rounded-sm p-2 text-left text-micro transition-colors ${
                        on
                          ? 'bg-marquee text-ink font-semibold'
                          : 'bg-ink text-cream/80 ring-1 ring-cream/10 hover:ring-marquee/50'
                      }`}
                    >
                      {t(`v4.soulAdv.ooc_${preset.id}`)}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-caption font-medium text-cream/80">
                {t('v4.soulAdv.bioLabel')}
              </span>
              <span className="font-mono text-micro text-cream/45 tabular-nums">
                {value.bio.length} / 8,000
              </span>
            </div>
            <textarea
              rows={3}
              value={value.bio}
              maxLength={8000}
              onChange={(e) => patch({ bio: e.target.value })}
              placeholder={t('v4.soulAdv.bioPlaceholder')}
              className="w-full rounded-md bg-ink-soft p-3 text-caption leading-relaxed text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-marquee focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* TAB 2: 1-3 Opening Scenes (Role + Scenario + Greeting) */}
      {tab === 'openings' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-caption text-cream/65">{t('v4.soulAdv.openingsHint')}</p>
            {value.openingScenes.length < 3 && (
              <button
                type="button"
                onClick={() =>
                  patch({
                    openingScenes: [
                      ...value.openingScenes,
                      {
                        id: `open-${Date.now().toString(36)}`,
                        title: `${t('v4.soulAdv.sceneDefaultTitle')} ${value.openingScenes.length + 1}`,
                        roleName: '{{user}}',
                        roleDetail: '',
                        allowPlayerEditRole: true,
                        scenarioTitle: '',
                        scenarioDetail: '',
                        allowPlayerEditScenario: false,
                        greeting: '',
                      },
                    ],
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-pill bg-marquee px-3 py-1 text-micro font-semibold text-ink"
              >
                <IconPlus size={12} />
                {t('v4.soulAdv.addOpening')}
              </button>
            )}
          </div>
          {value.openingScenes.map((sc) => (
            <div
              key={sc.id}
              className="flex flex-col gap-2.5 rounded-md border border-cream/[0.1] bg-ink-soft/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  value={sc.title}
                  maxLength={48}
                  onChange={(e) =>
                    patch({
                      openingScenes: value.openingScenes.map((x) =>
                        x.id === sc.id ? { ...x, title: e.target.value } : x,
                      ),
                    })
                  }
                  className="h-8 flex-1 rounded-sm bg-ink px-2.5 text-caption font-semibold text-cream focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={t('close')}
                  onClick={() =>
                    patch({
                      openingScenes: value.openingScenes.filter((x) => x.id !== sc.id),
                    })
                  }
                  className="cursor-pointer rounded-sm p-1 text-cream/55 hover:text-onair"
                >
                  <IconX size={14} />
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={sc.roleName}
                  maxLength={48}
                  placeholder={t('v4.soulAdv.rolePlaceholder')}
                  onChange={(e) =>
                    patch({
                      openingScenes: value.openingScenes.map((x) =>
                        x.id === sc.id ? { ...x, roleName: e.target.value } : x,
                      ),
                    })
                  }
                  className="h-8 rounded-sm bg-ink px-2.5 text-micro text-cream placeholder:text-cream/40 focus:outline-none"
                />
                <input
                  value={sc.scenarioTitle}
                  maxLength={64}
                  placeholder={t('v4.soulAdv.scenarioPlaceholder')}
                  onChange={(e) =>
                    patch({
                      openingScenes: value.openingScenes.map((x) =>
                        x.id === sc.id ? { ...x, scenarioTitle: e.target.value } : x,
                      ),
                    })
                  }
                  className="h-8 rounded-sm bg-ink px-2.5 text-micro text-cream placeholder:text-cream/40 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-4 text-micro text-cream/70">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={sc.allowPlayerEditRole}
                    onChange={(e) =>
                      patch({
                        openingScenes: value.openingScenes.map((x) =>
                          x.id === sc.id ? { ...x, allowPlayerEditRole: e.target.checked } : x,
                        ),
                      })
                    }
                    className="accent-marquee"
                  />
                  {t('v4.soulAdv.allowEditRole')}
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={sc.allowPlayerEditScenario}
                    onChange={(e) =>
                      patch({
                        openingScenes: value.openingScenes.map((x) =>
                          x.id === sc.id ? { ...x, allowPlayerEditScenario: e.target.checked } : x,
                        ),
                      })
                    }
                    className="accent-marquee"
                  />
                  {t('v4.soulAdv.allowEditScenario')}
                </label>
              </div>
              <textarea
                rows={3}
                value={sc.greeting}
                maxLength={3000}
                placeholder={t('v4.soulAdv.greetingPlaceholder')}
                onChange={(e) =>
                  patch({
                    openingScenes: value.openingScenes.map((x) =>
                      x.id === sc.id ? { ...x, greeting: e.target.value } : x,
                    ),
                  })
                }
                className="w-full rounded-sm bg-ink p-2.5 text-caption text-cream placeholder:text-cream/40 focus:outline-none"
              />
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: Relationship Matrix, 4 Personality Axes & Character Missions (+ Secret Letter) */}
      {tab === 'missions' && (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1 text-micro text-cream/70">
              <span>{t('v4.soulAdv.initialRomantic')}</span>
              <ObsidianSelect
                ariaLabel={t('v4.soulAdv.initialRomantic')}
                value={value.initialRomantic}
                options={SOUL_ROMANTIC_LEVELS.map((lv) => ({
                  value: lv,
                  label: t(`v4.soulAdv.rom_${lv}`),
                }))}
                onChange={(next) =>
                  patch({
                    initialRomantic: next as SoulConfig['initialRomantic'],
                  })
                }
              />
            </div>
            <div className="flex flex-col gap-1 text-micro text-cream/70">
              <span>{t('v4.soulAdv.initialIntimacy')}</span>
              <ObsidianSelect
                ariaLabel={t('v4.soulAdv.initialIntimacy')}
                value={value.initialIntimacy}
                options={SOUL_INTIMACY_LEVELS.map((lv) => ({
                  value: lv,
                  label: t(`v4.soulAdv.int_${lv}`),
                }))}
                onChange={(next) =>
                  patch({
                    initialIntimacy: next as SoulConfig['initialIntimacy'],
                  })
                }
              />
            </div>
            <div className="flex flex-col gap-1 text-micro text-cream/70">
              <span>{t('v4.soulAdv.pastRelation')}</span>
              <ObsidianSelect
                ariaLabel={t('v4.soulAdv.pastRelation')}
                value={value.pastRelationship}
                options={SOUL_PAST_RELATIONSHIPS.map((rel) => ({
                  value: rel,
                  label: t(`v6.pastRel_${rel.replace(/-/g, '_')}` as never),
                }))}
                onChange={(next) =>
                  patch({
                    pastRelationship: next as SoulConfig['pastRelationship'],
                  })
                }
              />
            </div>
          </div>

          {/* 4 Tri-State Personality Axes (100% Localized) */}
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['social', ['extrovert', 'ambivert', 'introvert']],
                ['empathy', ['warm', 'neutral', 'cold']],
                ['romance', ['open', 'neutral', 'guarded']],
                ['loyalty', ['devoted', 'neutral', 'flirty']],
              ] as const
            ).map(([axis, opts]) => (
              <div
                key={axis}
                className="flex items-center justify-between gap-2 rounded-sm bg-ink-soft/70 px-3 py-2"
              >
                <span className="text-micro font-medium text-cream/70">
                  {t(`v4.soulAdv.axis_${axis}`)}
                </span>
                <div className="inline-flex rounded-sm bg-ink p-0.5">
                  {opts.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        patch({
                          personalityAxes: { ...value.personalityAxes, [axis]: opt },
                        })
                      }
                      className={`cursor-pointer rounded-tail px-2 py-0.5 text-micro ${
                        value.personalityAxes[axis] === opt
                          ? 'bg-marquee text-ink font-semibold'
                          : 'text-cream/60 hover:text-cream'
                      }`}
                    >
                      {t(`v6.axis_${opt === 'ambivert' ? 'neutral' : opt}`)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Missions + Secret Letter Reward */}
          <div className="flex flex-col gap-2.5 border-t border-cream/[0.08] pt-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-cream">
                <IconHeart size={14} className="text-onair" />
                {t('v4.soulAdv.missionsTitle')} ({value.missions.length}/10)
              </span>
              {value.missions.length < 10 && (
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      missions: [
                        ...value.missions,
                        {
                          id: `mis-${Date.now().toString(36)}`,
                          title: '',
                          playerHint: '',
                          aiCondition: '',
                          heartReward: 30,
                          trustReward: 30,
                          secretLetter: '',
                        },
                      ],
                    })
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-pill bg-cream/[0.1] px-2.5 py-1 text-micro font-semibold text-cream hover:bg-marquee hover:text-ink"
                >
                  <IconPlus size={12} />
                  {t('v4.soulAdv.addMission')}
                </button>
              )}
            </div>
            {value.missions.map((m) => (
              <div
                key={m.id}
                className="flex flex-col gap-2 rounded-md border border-cream/[0.1] bg-ink-soft/70 p-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    value={m.title}
                    maxLength={100}
                    placeholder={t('v4.soulAdv.missionNamePlaceholder')}
                    onChange={(e) =>
                      patch({
                        missions: value.missions.map((x) =>
                          x.id === m.id ? { ...x, title: e.target.value } : x,
                        ),
                      })
                    }
                    className="h-8 flex-1 rounded-sm bg-ink px-2.5 text-caption font-medium text-cream placeholder:text-cream/40 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={t('close')}
                    onClick={() => patch({ missions: value.missions.filter((x) => x.id !== m.id) })}
                    className="cursor-pointer p-1 text-cream/55 hover:text-onair"
                  >
                    <IconX size={13} />
                  </button>
                </div>
                <input
                  value={m.playerHint}
                  maxLength={500}
                  placeholder={t('v4.soulAdv.missionHintPlaceholder')}
                  onChange={(e) =>
                    patch({
                      missions: value.missions.map((x) =>
                        x.id === m.id ? { ...x, playerHint: e.target.value } : x,
                      ),
                    })
                  }
                  className="h-8 rounded-sm bg-ink px-2.5 text-micro text-cream placeholder:text-cream/40 focus:outline-none"
                />
                <input
                  value={m.aiCondition}
                  maxLength={2000}
                  placeholder={t('v4.soulAdv.missionAiCondPlaceholder')}
                  onChange={(e) =>
                    patch({
                      missions: value.missions.map((x) =>
                        x.id === m.id ? { ...x, aiCondition: e.target.value } : x,
                      ),
                    })
                  }
                  className="h-8 rounded-sm bg-ink px-2.5 text-micro text-marquee placeholder:text-cream/40 focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={m.secretLetter}
                  maxLength={2000}
                  placeholder={t('v4.soulAdv.secretLetterPlaceholder')}
                  onChange={(e) =>
                    patch({
                      missions: value.missions.map((x) =>
                        x.id === m.id ? { ...x, secretLetter: e.target.value } : x,
                      ),
                    })
                  }
                  className="w-full rounded-sm bg-ink p-2 text-micro text-cream placeholder:text-cream/40 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: RPG Lorebook (Keywords + Probability + Sticky + Cooldown) */}
      {tab === 'lorebook' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-caption text-cream/65">{t('v4.soulAdv.loreHint')}</p>
            {value.lorebook.length < 100 && (
              <button
                type="button"
                onClick={() =>
                  patch({
                    lorebook: [
                      ...value.lorebook,
                      {
                        id: `lore-${Date.now().toString(36)}`,
                        title: '',
                        keywords: [],
                        content: '',
                        secret: false,
                        probability: 100,
                        stickyTurns: 3,
                        cooldownTurns: 5,
                      },
                    ],
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-pill bg-marquee px-3 py-1 text-micro font-semibold text-ink"
              >
                <IconPlus size={12} />
                {t('v4.soulAdv.addLore')}
              </button>
            )}
          </div>

          {value.lorebook.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col gap-2 rounded-md border border-cream/[0.1] bg-ink-soft/70 p-3"
            >
              <div className="flex items-center gap-2">
                <input
                  value={entry.title}
                  maxLength={100}
                  placeholder={t('v4.soulAdv.loreTitlePlaceholder')}
                  onChange={(e) =>
                    patch({
                      lorebook: value.lorebook.map((x) =>
                        x.id === entry.id ? { ...x, title: e.target.value } : x,
                      ),
                    })
                  }
                  className="h-8 flex-1 rounded-sm bg-ink px-2.5 text-caption font-medium text-cream placeholder:text-cream/40 focus:outline-none"
                />
                <label className="flex cursor-pointer items-center gap-1 text-micro text-cream/70">
                  <input
                    type="checkbox"
                    checked={entry.secret}
                    onChange={(e) =>
                      patch({
                        lorebook: value.lorebook.map((x) =>
                          x.id === entry.id ? { ...x, secret: e.target.checked } : x,
                        ),
                      })
                    }
                    className="accent-marquee"
                  />
                  {t('v4.soulAdv.loreSecret')}
                </label>
                <button
                  type="button"
                  aria-label={t('close')}
                  onClick={() =>
                    patch({ lorebook: value.lorebook.filter((x) => x.id !== entry.id) })
                  }
                  className="cursor-pointer p-1 text-cream/55 hover:text-onair"
                >
                  <IconX size={13} />
                </button>
              </div>
              <input
                defaultValue={entry.keywords.join(', ')}
                key={`${entry.id}-kw`}
                placeholder={t('v4.soulAdv.loreKeywordsPlaceholder')}
                onBlur={(e) => {
                  const parsed = e.target.value
                    .split(/[,，\n]+/)
                    .map((k) => k.trim())
                    .filter(Boolean)
                    .slice(0, 10)
                  patch({
                    lorebook: value.lorebook.map((x) =>
                      x.id === entry.id ? { ...x, keywords: parsed } : x,
                    ),
                  })
                }}
                onChange={(e) => {
                  const parsed = e.target.value
                    .split(/[,，\n]+/)
                    .map((k) => k.trim())
                    .filter(Boolean)
                    .slice(0, 10)
                  patch({
                    lorebook: value.lorebook.map((x) =>
                      x.id === entry.id ? { ...x, keywords: parsed } : x,
                    ),
                  })
                }}
                className="h-8 rounded-sm bg-ink px-2.5 text-micro text-cream placeholder:text-cream/40 focus:outline-none"
              />
              <textarea
                rows={2}
                value={entry.content}
                maxLength={1024}
                placeholder={t('v4.soulAdv.loreContentPlaceholder')}
                onChange={(e) =>
                  patch({
                    lorebook: value.lorebook.map((x) =>
                      x.id === entry.id ? { ...x, content: e.target.value } : x,
                    ),
                  })
                }
                className="w-full rounded-sm bg-ink p-2 text-micro text-cream placeholder:text-cream/40 focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2 text-micro text-cream/65">
                <label className="flex flex-col gap-0.5">
                  <span>
                    {t('v4.soulAdv.loreProb')} ({entry.probability}%)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={25}
                    value={entry.probability}
                    onChange={(e) =>
                      patch({
                        lorebook: value.lorebook.map((x) =>
                          x.id === entry.id ? { ...x, probability: Number(e.target.value) } : x,
                        ),
                      })
                    }
                    className="accent-marquee"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span>
                    {t('v4.soulAdv.loreSticky')} ({entry.stickyTurns})
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={entry.stickyTurns}
                    onChange={(e) =>
                      patch({
                        lorebook: value.lorebook.map((x) =>
                          x.id === entry.id
                            ? {
                                ...x,
                                stickyTurns: Math.max(0, Math.min(10, Number(e.target.value))),
                              }
                            : x,
                        ),
                      })
                    }
                    className="h-7 rounded-sm bg-ink px-2 text-cream"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span>
                    {t('v4.soulAdv.loreCooldown')} ({entry.cooldownTurns})
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={entry.cooldownTurns}
                    onChange={(e) =>
                      patch({
                        lorebook: value.lorebook.map((x) =>
                          x.id === entry.id
                            ? {
                                ...x,
                                cooldownTurns: Math.max(0, Math.min(30, Number(e.target.value))),
                              }
                            : x,
                        ),
                      })
                    }
                    className="h-7 rounded-sm bg-ink px-2 text-cream"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: App-Store-Safe Content Rating, 4-Color SVG Flag System, Tags & AI Tier */}
      {tab === 'tags' && (
        <div className="flex flex-col gap-4">
          {/* App-Store-Safe Rating */}
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-cream/75">
              {t('v4.soulAdv.ratingLabel')}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {SOUL_CONTENT_RATINGS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => patch({ contentRating: r })}
                  className={`cursor-pointer rounded-md border px-3 py-2 text-left text-caption font-medium transition-colors ${
                    value.contentRating === r
                      ? 'border-marquee bg-marquee/15 text-cream'
                      : 'border-cream/[0.1] bg-ink-soft text-cream/65 hover:text-cream'
                  }`}
                >
                  {t(`v4.soulAdv.rating_${r}`)}
                </button>
              ))}
            </div>
          </div>

          {/* 4-Color SVG Flag System (Zero Raw Emojis!) */}
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-cream/75">
              {t('v4.soulAdv.flagLabel')}
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SOUL_FLAG_LEVELS.map((fl) => (
                <button
                  key={fl}
                  type="button"
                  onClick={() => patch({ flagLevel: fl })}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-pill border px-3 py-1.5 text-caption font-semibold transition-all ${
                    value.flagLevel === fl
                      ? `${FLAG_STYLE[fl]} ring-1 ring-current`
                      : 'border-cream/[0.1] bg-ink-soft text-cream/60 hover:text-cream'
                  }`}
                >
                  <IconFlag size={13} />
                  <span>{t(`v4.soulAdv.flag_${fl}`)}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Curated Discovery Tags */}
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-cream/75">
              {t('v4.soulAdv.tagsLabel')} ({value.tags.length}/12)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CURATED_SOUL_TAGS.map((tag) => {
                const on = value.tags.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      patch({
                        tags: on
                          ? value.tags.filter((x) => x !== tag)
                          : [...value.tags, tag].slice(0, 12),
                      })
                    }
                    className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
                      on
                        ? 'bg-cream text-ink'
                        : 'bg-ink-soft text-cream/70 ring-1 ring-cream/10 hover:text-cream'
                    }`}
                  >
                    #{tag}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Recommended Chat AI Tier */}
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-cream/75">
              {t('v4.soulAdv.recommendedModel')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(['economy', 'balanced', 'deep', 'master'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => patch({ recommendedModelTier: tier })}
                  className={`cursor-pointer rounded-pill px-3 py-1 text-micro font-semibold tabular-nums ${
                    value.recommendedModelTier === tier
                      ? 'bg-marquee text-ink'
                      : 'bg-ink-soft text-cream/70 ring-1 ring-cream/10 hover:text-cream'
                  }`}
                >
                  {t(`inbox.tier_${tier}`, { ns: 'solo' })} · {CHAT_MODEL_TIERS[tier].coins}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
