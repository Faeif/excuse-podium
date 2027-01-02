import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { OpeningScene, StageLore, SupportingCast } from '../lib/storyFormat.ts'
import { Meter } from '../ui/Meter.tsx'
import { DualToneText } from './DualToneText.tsx'

/** Lore ships both locales; pick the Thai field for `th*`, English otherwise. */
export function pickLocale(language: string, th: string, en: string): string {
  return language.startsWith('th') ? th : en
}

/** Named-parameter variant so callers can never accidentally swap `(th, en, locale)`. */
export function pickLocalized({
  locale,
  th,
  en,
}: {
  locale: string
  th: string
  en: string
}): string {
  return locale.startsWith('th') ? th : en
}

interface OpeningScenesPanelProps {
  scenes: readonly OpeningScene[]
  playerName: string
}

export function OpeningScenesPanel({ scenes, playerName }: OpeningScenesPanelProps) {
  const { t, i18n } = useTranslation()
  const [activeId, setActiveId] = useState(scenes[0]?.id ?? '')
  const active = scenes.find((s) => s.id === activeId) ?? scenes[0]
  if (!active) return null
  const lang = i18n.language

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-label font-extrabold text-marquee">
        {t('pages.detail.scenesHeading')}
      </h2>
      <div
        role="tablist"
        aria-label={t('pages.detail.scenesTabsAria')}
        className="flex flex-wrap gap-2"
      >
        {scenes.map((scene) => {
          const selected = scene.id === active.id
          return (
            <button
              key={scene.id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="opening-scene-preview"
              onClick={() => setActiveId(scene.id)}
              className={`min-h-11 rounded-pill border-2 px-4 py-2 font-display text-caption font-extrabold transition-colors ${
                selected
                  ? 'border-ink bg-marquee text-ink shadow-offset-onair'
                  : 'border-ink-soft bg-ink-soft text-cream-dim hover:text-cream'
              }`}
            >
              {pickLocale(lang, scene.labelTh, scene.labelEn)}
            </button>
          )
        })}
      </div>
      <div
        id="opening-scene-preview"
        role="tabpanel"
        aria-live="polite"
        className="rounded-card border-2 border-ink-soft bg-ink-soft p-4"
      >
        <DualToneText
          surface="dark"
          playerName={playerName}
          text={`${pickLocale(lang, active.locationHeaderTh, active.locationHeaderEn)}\n${pickLocale(lang, active.introTh, active.introEn)}`}
        />
      </div>
    </section>
  )
}

function SupportingCastCard({ member }: { member: SupportingCast }) {
  const { t, i18n } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const lang = i18n.language
  const panelId = `cast-${member.characterId}`

  return (
    <li className="rounded-card border-2 border-ink-soft bg-ink-soft">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="font-display text-label font-extrabold text-cream">
          {pickLocale(lang, member.roleTh, member.roleEn)}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span
            className={`rounded-pill px-2 py-0.5 font-display text-micro font-extrabold ${
              member.isGossipRisk ? 'bg-onair text-cream' : 'bg-saved text-ink'
            }`}
          >
            {member.isGossipRisk
              ? t('pages.detail.gossipRiskBadge')
              : t('pages.detail.safeAllyBadge')}
          </span>
          <span aria-hidden="true" className="text-cream-dim">
            {expanded ? '▴' : '▾'}
          </span>
        </span>
      </button>
      {expanded && (
        <div id={panelId} className="flex flex-col gap-2 border-t-2 border-ink px-4 py-3">
          <p className="text-small text-cream-dim">
            {pickLocale(lang, member.bioTh, member.bioEn)}
          </p>
          <p className="rounded-md border-l-3 border-marquee bg-ink px-3 py-2 text-small text-cream">
            <span className="font-display font-extrabold text-marquee">
              {t('pages.detail.secretTipLabel')}
            </span>{' '}
            {pickLocale(lang, member.secretTipTh, member.secretTipEn)}
          </p>
        </div>
      )}
    </li>
  )
}

export function SupportingCastPanel({ cast }: { cast: readonly SupportingCast[] }) {
  const { t } = useTranslation()
  if (cast.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-label font-extrabold text-marquee">
        {t('pages.detail.supportingHeading')}
      </h2>
      <ul className="flex flex-col gap-2">
        {cast.map((member) => (
          <SupportingCastCard key={member.characterId} member={member} />
        ))}
      </ul>
    </section>
  )
}

export function RelationshipPanel({ relationship }: { relationship: StageLore['relationship'] }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  return (
    <section className="flex flex-col gap-3 rounded-card border-2 border-ink-soft bg-ink-soft p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-label font-extrabold text-marquee">
          {t('pages.detail.relationshipHeading')}
        </h2>
        <span className="rounded-pill border-2 border-ink bg-drama px-3 py-0.5 font-display text-micro font-extrabold text-ink">
          {pickLocale(lang, relationship.statusTh, relationship.statusEn)}
        </span>
      </div>
      <Meter
        label={pickLocale(lang, relationship.primaryLabelTh, relationship.primaryLabelEn)}
        value={relationship.primaryValue}
        tone="saved"
      />
      <Meter
        label={pickLocale(lang, relationship.secondaryLabelTh, relationship.secondaryLabelEn)}
        value={relationship.secondaryValue}
        tone="onair"
      />
    </section>
  )
}
