import { CAST_POSES, type CastPose } from '@ep/contracts'
import { color } from '@ep/tokens'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import {
  ALL_3D_PRESETS,
  ALL_SKILLS,
  ALL_TALK_MODES,
  CREATOR_TOUR_STEPS,
  MCP_TOOL_CATALOG,
  STARTER_PROMPTS,
} from '../features/studio/CreatorGuideData.ts'
import { Pixel2DRenderer } from '../stage/renderers/Pixel2DRenderer.tsx'
import { Stickman2DRenderer } from '../stage/renderers/Stickman2DRenderer.tsx'
import { LazyThreeStage } from '../stage/three/LazyThreeStage.tsx'
import { Button, StageFrame } from '../ui/index.ts'

type GuideTab = 'tour' | 'playground' | 'prompts' | 'reference'

/**
 * Interactive In-Game Creator Docs, 6-Step Guided Tour, Live Procedural Actor Preview,
 * Full MCP Tools & 22 Skills Reference Tables, and One-Click Copyable AI/MCP Prompt Library.
 */
export function CreatorGuidePage() {
  const { t } = useTranslation('studio')
  const [tab, setTab] = useState<GuideTab>('tour')
  const [stepIdx, setStepIdx] = useState(0)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [previewKind, setPreviewKind] = useState<'stickman' | 'pixel' | 'blocky3d'>('stickman')
  const [previewPose, setPreviewPose] = useState<CastPose>('neutral')
  const [speaking, setSpeaking] = useState(true)

  const step = CREATOR_TOUR_STEPS[stepIdx] ?? CREATOR_TOUR_STEPS[0]
  const masterPrompt = t('guide.prompts.masterBody')

  const copyText = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000)
  }

  return (
    <StageFrame>
      <div className="flex flex-col gap-6 pb-12">
        <header className="flex flex-col gap-3 border-b-2 border-cream/15 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href="/create" className="text-small font-bold text-marquee hover:underline">
              ← {t('guide.backToCreate')}
            </Link>
            <div className="flex flex-wrap gap-1.5">
              {(['tour', 'playground', 'prompts', 'reference'] as const).map((item) => (
                <Button
                  key={item}
                  size="sm"
                  variant={tab === item ? 'primary' : 'secondary'}
                  onClick={() => setTab(item)}
                >
                  {t(`guide.tabs.${item}`)}
                </Button>
              ))}
            </div>
          </div>
          <h1 className="font-display text-display font-black italic sm:text-hero">
            {t('guide.heading')}
          </h1>
          <p className="max-w-3xl text-lead text-cream-dim">{t('guide.subheading')}</p>
        </header>

        {tab === 'tour' && step && (
          <section className="flex flex-col gap-5 rounded-card border-2 border-marquee/50 bg-ink-soft p-5 shadow-stage">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-pill bg-marquee px-3 py-1 font-display text-caption font-black text-ink">
                {t('guide.tour.stepOf', { now: step.stepNumber, total: CREATOR_TOUR_STEPS.length })}
              </span>
              <div className="flex gap-1.5">
                {CREATOR_TOUR_STEPS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={String(item.stepNumber)}
                    onClick={() => setStepIdx(idx)}
                    className={`h-2.5 w-8 cursor-pointer rounded-pill transition-colors ${
                      idx === stepIdx ? 'bg-marquee' : 'bg-cream/20 hover:bg-cream/40'
                    }`}
                  />
                ))}
              </div>
            </div>
            <h2 className="font-display text-heading font-black text-cream">{t(step.titleKey)}</h2>
            <p className="max-w-3xl text-body leading-relaxed text-cream-dim">{t(step.bodyKey)}</p>
            <div className="flex flex-wrap gap-2">
              {step.chips.map((chip) => (
                <span
                  key={chip}
                  className="rounded-pill border border-cream/20 bg-ink px-3 py-1 font-mono text-caption text-marquee"
                >
                  {chip}
                </span>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-cream/15 pt-4">
              <Button
                size="sm"
                variant="secondary"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              >
                ← {t('guide.tour.prev')}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (stepIdx < CREATOR_TOUR_STEPS.length - 1) setStepIdx((i) => i + 1)
                  else setTab('prompts')
                }}
              >
                {t('guide.tour.next')} →
              </Button>
            </div>
          </section>
        )}

        {tab === 'playground' && (
          <section className="grid gap-6 rounded-card border-2 border-cream/20 bg-ink-soft p-5 md:grid-cols-2">
            <div className="flex h-80 items-end justify-center rounded-card border-2 border-cream/15 bg-cream/95 p-4">
              {previewKind === 'stickman' ? (
                <Stickman2DRenderer
                  config={{
                    kind: 'stickman-2d',
                    ink: color.ink,
                    accent: color.onair,
                    lineWidth: 5,
                    headShape: 'anime-chibi',
                    accessory: 'crown',
                    prop: 'sword',
                    style: 'clean',
                  }}
                  castName="Stickman Preview"
                  pose={previewPose}
                  isSpeaking={speaking}
                  getVoiceRmsLevel={() =>
                    speaking ? 0.55 + Math.sin(performance.now() / 90) * 0.35 : 0
                  }
                />
              ) : previewKind === 'pixel' ? (
                <Pixel2DRenderer
                  config={{
                    kind: 'pixel-2d',
                    palette: [color.logic, color.ink, color['cream-warm'], color.onair],
                    archetype: 'detective',
                    prop: 'flashlight',
                  }}
                  castName="Pixel Preview"
                  pose={previewPose}
                  isSpeaking={speaking}
                  getVoiceRmsLevel={() => (speaking ? 0.6 : 0)}
                />
              ) : (
                <LazyThreeStage
                  stageVisual={{
                    kind: 'stage-3d',
                    preset: 'stage-arena',
                    fog: 0.2,
                    camera: 'wide',
                    lighting: 'neon',
                  }}
                  actors={[
                    {
                      id: 'preview-r6',
                      name: 'Blocky 3D Preview',
                      pose: previewPose,
                      config: {
                        kind: 'blocky-3d',
                        colors: {
                          head: color.marquee,
                          torso: color.logic,
                          arms: color.marquee,
                          legs: color.ink,
                        },
                        face: 'smug',
                        hat: 'crown',
                        prop: 'sword',
                      },
                      isSpeaking: speaking,
                      slotIndex: 0,
                      slotCount: 1,
                    },
                  ]}
                  getVoiceRmsLevel={() => (speaking ? 0.6 : 0)}
                />
              )}
            </div>
            <div className="flex flex-col justify-center gap-4">
              <h2 className="font-display text-title font-black text-cream">
                {t('guide.playground.heading')}
              </h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={previewKind === 'stickman' ? 'primary' : 'secondary'}
                  onClick={() => setPreviewKind('stickman')}
                >
                  {t('guide.playground.styleStickman')}
                </Button>
                <Button
                  size="sm"
                  variant={previewKind === 'pixel' ? 'primary' : 'secondary'}
                  onClick={() => setPreviewKind('pixel')}
                >
                  {t('guide.playground.stylePixel')}
                </Button>
                <Button
                  size="sm"
                  variant={previewKind === 'blocky3d' ? 'primary' : 'secondary'}
                  onClick={() => setPreviewKind('blocky3d')}
                >
                  Blocky 3D (R6)
                </Button>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-caption font-bold text-cream-dim">
                  {t('guide.playground.poseLabel')}
                </span>
                <div className="flex flex-wrap gap-2">
                  {CAST_POSES.map((pose) => (
                    <Button
                      key={pose}
                      size="sm"
                      variant={previewPose === pose ? 'primary' : 'secondary'}
                      onClick={() => setPreviewPose(pose)}
                    >
                      {pose}
                    </Button>
                  ))}
                </div>
              </div>
              <div>
                <Button
                  size="sm"
                  variant={speaking ? 'primary' : 'secondary'}
                  onClick={() => setSpeaking((v) => !v)}
                >
                  {speaking ? t('guide.playground.speakingOn') : t('guide.playground.speakingOff')}
                </Button>
              </div>
            </div>
          </section>
        )}

        {tab === 'prompts' && (
          <section className="flex flex-col gap-6">
            <div className="flex flex-col gap-3 rounded-card border-2 border-marquee/60 bg-ink-soft p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-title font-black text-marquee">
                    {t('guide.prompts.masterTitle')}
                  </h2>
                  <p className="text-small text-cream-dim">{t('guide.prompts.masterHint')}</p>
                </div>
                <Button size="sm" onClick={() => copyText('master', masterPrompt)}>
                  {copiedId === 'master' ? t('guide.prompts.copied') : t('guide.prompts.copy')}
                </Button>
              </div>
              <pre className="max-h-60 overflow-auto rounded-card border border-cream/15 bg-ink p-3.5 font-mono text-caption whitespace-pre-wrap text-cream">
                {masterPrompt}
              </pre>
            </div>

            <div className="flex flex-col gap-3">
              <h2 className="font-display text-title font-black text-cream">
                {t('guide.prompts.startersHeading')}
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {STARTER_PROMPTS.map((item) => {
                  const text = t(item.bodyKey)
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between gap-3 rounded-card border-2 border-cream/20 bg-ink-soft p-4"
                    >
                      <div className="flex flex-col gap-2">
                        <span className="w-fit rounded-pill bg-ink px-2.5 py-0.5 font-mono text-micro text-marquee">
                          {item.badge}
                        </span>
                        <h3 className="font-display text-lead font-bold text-cream">
                          {t(item.titleKey)}
                        </h3>
                        <p className="text-small text-cream-dim">{text}</p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => copyText(item.id, text)}>
                        {copiedId === item.id ? t('guide.prompts.copied') : t('guide.prompts.copy')}
                      </Button>
                    </article>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        {tab === 'reference' && (
          <section className="flex flex-col gap-6">
            <div className="overflow-x-auto rounded-card border-2 border-cream/20 bg-ink-soft p-4">
              <h2 className="mb-3 font-display text-title font-black text-marquee">
                {t('guide.reference.toolsHeading', { count: MCP_TOOL_CATALOG.length })}
              </h2>
              <table className="w-full border-collapse text-left text-small">
                <thead>
                  <tr className="border-b border-cream/20 text-caption text-cream-dim uppercase">
                    <th className="py-2 pr-4">{t('guide.reference.colTool')}</th>
                    <th className="py-2">{t('guide.reference.colPurpose')}</th>
                  </tr>
                </thead>
                <tbody>
                  {MCP_TOOL_CATALOG.map((tool) => (
                    <tr key={tool.name} className="border-b border-cream/10 align-top">
                      <td className="py-2 pr-4 font-mono text-caption font-bold whitespace-nowrap text-marquee">
                        {tool.name}
                      </td>
                      <td className="py-2 text-caption text-cream-dim">{tool.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-card border-2 border-cream/20 bg-ink-soft p-4">
              <h2 className="mb-3 font-display text-title font-black text-cream">
                {t('guide.reference.skillsHeading', { count: ALL_SKILLS.length })}
              </h2>
              <div className="flex flex-wrap gap-2">
                {ALL_SKILLS.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-pill border border-saved/40 bg-ink px-3 py-1 font-mono text-caption text-saved"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-card border-2 border-cream/20 bg-ink-soft p-4">
              <h2 className="mb-3 font-display text-title font-black text-cream">
                {t('guide.reference.presetsHeading', {
                  count: ALL_3D_PRESETS.length,
                  talkCount: ALL_TALK_MODES.length,
                })}
              </h2>
              <div className="flex flex-wrap gap-2">
                {ALL_3D_PRESETS.map((preset) => (
                  <span
                    key={preset}
                    className="rounded-pill border border-logic/40 bg-ink px-3 py-1 font-mono text-caption text-cream"
                  >
                    3D: {preset}
                  </span>
                ))}
                {ALL_TALK_MODES.map((mode) => (
                  <span
                    key={mode}
                    className="rounded-pill border border-marquee/40 bg-ink px-3 py-1 font-mono text-caption text-marquee"
                  >
                    talk: {mode}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </StageFrame>
  )
}
