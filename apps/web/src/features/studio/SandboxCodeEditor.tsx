import {
  type ActorRig,
  SANDBOX_LIMITS,
  type SandboxWidget,
  STARTER_SANDBOX_RIG_CODE,
  STARTER_SANDBOX_WIDGET_CODE,
  totalStoryCodeBytes,
} from '@ep/contracts'
import { freeId } from '@ep/contracts/story-edit'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SandboxHost } from '../../stage/SandboxHost.tsx'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Labelled } from './Labelled.tsx'
import { useStudioContext } from './studioContext.ts'

type LabTab = 'rigs' | 'widgets'

/** Tabbed Roblox-style Code Lab for Custom Actor Rigs, Stage-2D Worlds, Minigames, and Custom Devices with live SandboxHost preview. */
export function SandboxCodeEditor() {
  const { story, edit, goTo } = useStudioContext()
  const { t } = useTranslation('studio')
  const [tab, setTab] = useState<LabTab>('rigs')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const rigs = story.rigs ?? []
  const widgets = story.widgets ?? []
  const usedBytes = totalStoryCodeBytes(story)

  const addRig = () => {
    if (rigs.length >= SANDBOX_LIMITS.rigs) return
    const id = freeId(story, 'rig')
    const item: ActorRig = {
      id,
      name: `Rig ${rigs.length + 1}`,
      code: STARTER_SANDBOX_RIG_CODE,
      knobs: [],
    }
    edit((now) => ({ ...now, rigs: [...(now.rigs ?? []), item] }))
    setPreviewId(id)
  }

  const updateRig = (id: string, patch: Partial<ActorRig>) => {
    edit(
      (now) => ({
        ...now,
        rigs: (now.rigs ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }),
      `rig-${id}`,
    )
  }

  const removeRig = (id: string) => {
    edit((now) => ({ ...now, rigs: (now.rigs ?? []).filter((r) => r.id !== id) }))
    if (previewId === id) setPreviewId(null)
  }

  const addWidget = () => {
    if (widgets.length >= SANDBOX_LIMITS.widgets) return
    const id = freeId(story, 'widget')
    const item: SandboxWidget = {
      id,
      name: `Game ${widgets.length + 1}`,
      kind: 'minigame',
      code: STARTER_SANDBOX_WIDGET_CODE,
      knobs: [{ id: 'speed', label: 'Speed', min: 1, max: 6, value: 3 }],
    }
    edit((now) => ({ ...now, widgets: [...(now.widgets ?? []), item] }))
    setPreviewId(id)
  }

  const updateWidget = (id: string, patch: Partial<SandboxWidget>) => {
    edit(
      (now) => ({
        ...now,
        widgets: (now.widgets ?? []).map((w) => (w.id === id ? { ...w, ...patch } : w)),
      }),
      `widget-${id}`,
    )
  }

  const removeWidget = (id: string) => {
    edit((now) => ({ ...now, widgets: (now.widgets ?? []).filter((w) => w.id !== id) }))
    if (previewId === id) setPreviewId(null)
  }

  return (
    <section className="flex flex-col gap-3 rounded-card border-2 border-marquee/40 bg-ink-soft p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-label font-black text-marquee">{t('codeLab.heading')}</h3>
        <span className="font-mono text-caption text-cream-dim">
          {t('codeLab.budget', { used: usedBytes, max: SANDBOX_LIMITS.totalStoryCode })}
        </span>
      </div>

      <Choice
        label={t('codeLab.heading')}
        value={tab}
        options={[
          { value: 'rigs', label: `${t('codeLab.tabRigs')} (${rigs.length})` },
          { value: 'widgets', label: `${t('codeLab.tabWidgets')} (${widgets.length})` },
        ]}
        onPick={setTab}
      />

      {tab === 'rigs' && (
        <div className="flex flex-col gap-3">
          {rigs.map((rig) => (
            <div
              key={rig.id}
              className="flex flex-col gap-2 rounded-md border border-cream/15 bg-ink p-3"
            >
              <div className="flex items-center gap-2">
                <Input
                  aria-label={t('codeLab.name')}
                  value={rig.name}
                  maxLength={40}
                  onChange={(e) => updateRig(rig.id, { name: e.target.value })}
                />
                <span className="shrink-0 font-mono text-caption text-cream-dim">{rig.id}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setPreviewId((cur) => (cur === rig.id ? null : rig.id))}
                >
                  {t('codeLab.preview')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => removeRig(rig.id)}>
                  {t('codeLab.remove')}
                </Button>
              </div>
              <Labelled label={t('codeLab.code')}>
                <TextArea
                  rows={5}
                  value={rig.code}
                  maxLength={SANDBOX_LIMITS.code}
                  onChange={(e) => updateRig(rig.id, { code: e.target.value })}
                  className="font-mono text-caption"
                />
              </Labelled>
              {previewId === rig.id && (
                <div className="aspect-video w-full overflow-hidden rounded-md border border-marquee/50 bg-ink-soft">
                  <SandboxHost
                    mode="actor"
                    title={rig.name}
                    code={rig.code}
                    width={640}
                    height={360}
                    knobSpecs={rig.knobs}
                    liveState={{ speaking: true, pose: 'neutral' }}
                    className="size-full"
                  />
                </div>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={rigs.length >= SANDBOX_LIMITS.rigs} onClick={addRig}>
              {t('codeLab.addRig')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => goTo({ tab: 'chat' })}>
              {t('codeLab.askAi')}
            </Button>
          </div>
        </div>
      )}

      {tab === 'widgets' && (
        <div className="flex flex-col gap-3">
          {widgets.map((widget) => (
            <div
              key={widget.id}
              className="flex flex-col gap-2 rounded-md border border-cream/15 bg-ink p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  aria-label={t('codeLab.name')}
                  value={widget.name}
                  maxLength={40}
                  onChange={(e) => updateWidget(widget.id, { name: e.target.value })}
                  className="flex-1"
                />
                <span className="shrink-0 font-mono text-caption text-cream-dim">{widget.id}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setPreviewId((cur) => (cur === widget.id ? null : widget.id))}
                >
                  {t('codeLab.preview')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => removeWidget(widget.id)}>
                  {t('codeLab.remove')}
                </Button>
              </div>
              <Choice
                label={t('codeLab.widgetKind')}
                value={widget.kind}
                options={[
                  { value: 'minigame', label: t('codeLab.kindMinigame') },
                  { value: 'device', label: t('codeLab.kindDevice') },
                ]}
                onPick={(kind) => updateWidget(widget.id, { kind })}
              />
              <Labelled label={t('codeLab.code')}>
                <TextArea
                  rows={6}
                  value={widget.code}
                  maxLength={SANDBOX_LIMITS.code}
                  onChange={(e) => updateWidget(widget.id, { code: e.target.value })}
                  className="font-mono text-caption"
                />
              </Labelled>
              {previewId === widget.id && (
                <div className="aspect-video w-full overflow-hidden rounded-md border border-marquee/50 bg-ink-soft">
                  <SandboxHost
                    mode={widget.kind}
                    title={widget.name}
                    code={widget.code}
                    width={640}
                    height={360}
                    knobSpecs={widget.knobs}
                    className="size-full"
                  />
                </div>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={widgets.length >= SANDBOX_LIMITS.widgets}
              onClick={addWidget}
            >
              {t('codeLab.addWidget')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => goTo({ tab: 'chat' })}>
              {t('codeLab.askAi')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
