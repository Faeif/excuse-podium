import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CreatedStory, FINISH, SANDBOX_LIMITS, storyCapabilities } from './index.ts'
import { runStoryTool } from './storyTools.ts'

describe('Wave 5 Eval Harness, Capabilities & Sandbox Budget Gates', () => {
  it('enforces 6/6 security controls and EP.* kit inside sandbox-box.html', () => {
    const html = readFileSync(
      resolve(import.meta.dirname, '../../assets/public/sandbox-box.html'),
      'utf8',
    )
    expect(html).toContain("default-src 'none'")
    expect(html).toContain('const MAX_W = 1280')
    expect(html).toContain('const MAX_H = 720')
    expect(html).toContain('const HANG_MS = 400')
    expect(html).toContain("data.kind === 'keys'")
    expect(html).toContain("data.kind === 'knobs'")
    expect(html).toContain("'OffscreenCanvas'")
    expect(html).toContain("'WebAssembly'")
    expect(html).toContain("'SharedArrayBuffer'")
    expect(html).toContain("'fetch'")
    expect(html).toContain('ik2:')
    expect(html).toContain('spring:')
    expect(html).toContain('mouth:')
  })

  it('allows same-origin framing of /sandbox-box.html in Dockerfile and forbids shadowBlur in Stickman2DRenderer', () => {
    const dockerfile = readFileSync(
      resolve(import.meta.dirname, '../../../apps/web/Dockerfile'),
      'utf8',
    )
    const blockMatch = dockerfile.match(/location\s*=\s*\/sandbox-box\.html\s*\{([^}]+)\}/)
    expect(blockMatch, 'Dockerfile must configure location = /sandbox-box.html').toBeTruthy()
    const block = blockMatch?.[1] ?? ''
    expect(block).toContain("frame-ancestors 'self'")
    expect(block).not.toContain('X-Frame-Options')

    for (const file of [
      '../../../apps/web/src/stage/renderers/Stickman2DRenderer.tsx',
      '../../../apps/web/src/stage/renderers/Pixel2DRenderer.tsx',
    ]) {
      const src = readFileSync(resolve(import.meta.dirname, file), 'utf8')
      expect(src, `${file} must not use ctx.shadowBlur`).not.toMatch(/ctx\.shadowBlur\s*=/)
    }

    const air = readFileSync(
      resolve(import.meta.dirname, '../../../apps/web/src/stage/effects/Air.tsx'),
      'utf8',
    )
    expect(air, 'Air.tsx must use GPU layers instead of 36-node DOM loops').not.toMatch(
      /Array\.from\(\s*\{\s*length:\s*36/,
    )
  })

  it('extracts accurate zero-mock storyCapabilities badges from real schema fields', () => {
    const story = CreatedStory.parse({
      locale: 'en',
      title: 'Capability Check',
      tagline: 'Real badges only',
      theme: { boxStyle: 'terminal', font: 'mono', hudStyle: 'gauge' },
      roleBriefs: [{ seat: 1, title: 'Defuser', secret: 'Cut blue' }],
      cast: [
        {
          id: 'bot',
          name: 'Bot',
          portrait: 'cast.classroom-r301.ajarn-pae.neutral',
          visual: { kind: 'stickman-2d', accessory: 'headset', prop: 'flashlight', style: 'neon' },
          about: 'Beeps',
        },
      ],
      meters: [],
      items: [
        {
          id: 'scanner',
          name: 'EMF',
          asset: 'prop.usb-drive',
          device: {
            kind: 'scanner',
            title: 'EMF',
            labels: { low: 'Safe', mid: 'Cold', high: 'Ghost!' },
          },
        },
      ],
      scenes: [
        {
          id: 's1',
          name: 'Alley',
          backdrop: 'backdrop.classroom-r301',
          stageVisual: { kind: 'stage-3d', preset: 'cyber-alley', lighting: 'neon' },
          lines: [{ who: 'bot', say: 'Scanning...' }],
          after: {
            kind: 'minigame',
            prompt: 'Cut the wire',
            widgetId: 'wire-1',
            timerSec: 12,
            outcomes: { win: { next: FINISH }, lose: { next: FINISH } },
          },
        },
      ],
      endings: [{ id: 'end', title: 'Done', text: 'Safe', tone: 'good' }],
    })

    const caps = storyCapabilities(story)
    expect(caps.hasAnimatedRig).toBe(true)
    expect(caps.has3DStage).toBe(true)
    expect(caps.hasMinigame).toBe(true)
    expect(caps.hasDevices).toBe(true)
    expect(caps.hasCustomTheme).toBe(true)
    expect(caps.hasAsymmetricRoles).toBe(true)
    expect(caps.hasSeries).toBe(false)
    expect(caps.interactionModes).toEqual(['minigame'])
  })

  it('enforces put_actor_rig & put_widget totalStoryCodeBytes 160KB cap via STORY_TOOLS', () => {
    let story = CreatedStory.parse({
      locale: 'en',
      title: 'Rig Budget Test',
      tagline: 'Cap test',
      cast: [
        {
          id: 'a',
          name: 'A',
          portrait: 'cast.classroom-r301.ajarn-pae.neutral',
          about: 'Hero',
        },
      ],
      meters: [],
      scenes: [
        {
          id: 's1',
          name: 'Start',
          backdrop: 'backdrop.classroom-r301',
          lines: [{ who: 'a', say: 'Hi' }],
          after: { kind: 'go', next: FINISH },
        },
      ],
      endings: [{ id: 'end', title: 'Fin', text: 'Fin', tone: 'good' }],
    })

    const chunk = `function drawActor(ctx, a){/*${'x'.repeat(SANDBOX_LIMITS.code - 100)}*/}`
    for (let i = 1; i <= 10; i++) {
      const res = runStoryTool(
        story,
        'put_actor_rig',
        { id: `rig-${i}`, name: `Rig ${i}`, code: chunk },
        { hasPicture: () => true },
      )
      expect(res.ok).toBe(true)
      if (res.ok) story = res.story
    }
    const overflow = runStoryTool(
      story,
      'put_widget',
      {
        id: 'w-over',
        name: 'Overflow',
        kind: 'minigame',
        code: `function drawGame(ctx, g){/*${'y'.repeat(1_000)}*/}`,
      },
      { hasPicture: () => true },
    )
    expect(overflow.ok).toBe(false)
    if (!overflow.ok) {
      expect(overflow.why).toContain(String(SANDBOX_LIMITS.totalStoryCode))
    }
  })

  it('attaches source code on rig/widget changes and never reports upsert/set tools as removed', () => {
    const base = CreatedStory.parse({
      locale: 'th',
      title: 'Diff Accuracy Test',
      tagline: 'Ensure no false removed labels',
      cast: [
        {
          id: 'rin',
          name: 'ริน',
          portrait: 'cast.classroom-r301.ajarn-pae.neutral',
          about: 'Lead',
        },
      ],
      meters: [],
      scenes: [
        {
          id: 's1',
          name: 'Start',
          backdrop: 'backdrop.classroom-r301',
          lines: [{ who: 'rin', say: 'สวัสดี' }],
          after: { kind: 'go', next: FINISH },
        },
      ],
      endings: [{ id: 'end', title: 'จบ', text: 'จบ', tone: 'good' }],
    })

    const rigCode = 'function drawActor(ctx, a){ ctx.fillRect(0,0,10,10); }'
    const rigRes = runStoryTool(
      base,
      'put_actor_rig',
      { id: 'rig-rin', name: 'Rin Rig', code: rigCode },
      { hasPicture: () => true },
    )
    expect(rigRes.ok).toBe(true)
    if (!rigRes.ok) return
    expect(rigRes.change.did).toBe('added')
    expect(rigRes.change.code).toBe(rigCode)

    const edgeRes = runStoryTool(
      rigRes.story,
      'connect_event_edge',
      { from: 'n1', to: 'n2', conditionHint: 'next' },
      { hasPicture: () => true },
    )
    expect(edgeRes.ok).toBe(true)
    if (!edgeRes.ok) return
    expect(edgeRes.change.did).toBe('added')

    const prolRes = runStoryTool(
      edgeRes.story,
      'set_prologue',
      { id: 'p1', title: 'บทนำ 1', script: '{bg::backdrop.classroom-r301}\nrin::"เริ่มเรื่อง"' },
      { hasPicture: () => true },
    )
    expect(prolRes.ok).toBe(true)
    if (!prolRes.ok) return
    expect(prolRes.change.did).toBe('added')
  })
})
