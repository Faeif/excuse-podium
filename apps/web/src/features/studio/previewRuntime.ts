import {
  BOND_LIMIT,
  type CreatedStory,
  FINISH,
  type SoloBeat,
  type SoloTurnResponse,
} from '@ep/contracts'

export interface LocalPreviewState {
  sceneId: string
  endingId: string | null
  meters: Record<string, number>
  deltas: Record<string, number>
  picks: string[]
  step: number
  /** Last free-text exchange typed in preview sandbox (0-coin interactive test). */
  sandboxExchange?: { playerText: string; replyText: string; speakerId?: string | undefined } | null
}

function toMeterPercent(level: number): number {
  const clamped = Math.max(-BOND_LIMIT, Math.min(BOND_LIMIT, Math.round(level)))
  return Math.round(((clamped + BOND_LIMIT) / (2 * BOND_LIMIT)) * 100)
}

/** True when the creator has not written any dialogue or title yet (show clean Frontia starter preview instead of default classroom + dummy choices). */
export function isBlankPreviewDraft(story: CreatedStory): boolean {
  const hasAnyLine = story.scenes.some((sc) => sc.lines.some((ln) => ln.say.trim().length > 0))
  return !hasAnyLine && !story.title.trim() && !story.tagline.trim()
}

export function initialPreviewState(story: CreatedStory, focusSceneId?: string): LocalPreviewState {
  const sceneId =
    (focusSceneId && story.scenes.some((s) => s.id === focusSceneId)
      ? focusSceneId
      : story.scenes[0]?.id) ?? 'scene-1'
  return {
    sceneId,
    endingId: null,
    meters: Object.fromEntries(story.meters.map((m) => [m.id, m.start])),
    deltas: {},
    picks: [],
    step: 0,
  }
}

function pickMatchingEnding(story: CreatedStory, state: LocalPreviewState) {
  for (const ending of story.endings) {
    const cond = ending.when
    if (!cond || (cond.meters.length === 0 && cond.picked.length === 0)) {
      return ending
    }
    const metersOk = cond.meters.every((req) => {
      const val = state.meters[req.id] ?? 0
      if (req.min !== undefined && val < req.min) return false
      if (req.max !== undefined && val > req.max) return false
      return true
    })
    const picksOk = cond.picked.every((p) => state.picks.includes(p))
    if (metersOk && picksOk) return ending
  }
  return story.endings.at(-1) ?? story.endings[0]
}

export function advancePreviewChoice(
  story: CreatedStory,
  prev: LocalPreviewState,
  optionIndex: number,
): LocalPreviewState {
  const scene = story.scenes.find((s) => s.id === prev.sceneId) ?? story.scenes[0]
  if (!scene) return prev
  const nextMeters = { ...prev.meters }
  const deltas: Record<string, number> = {}
  const nextPicks = [...prev.picks]

  let target = FINISH
  if (scene.after.kind === 'ask') {
    const opt = scene.after.options[optionIndex]
    if (!opt) return prev
    nextPicks.push(opt.id)
    if (opt.change) {
      for (const [k, delta] of Object.entries(opt.change)) {
        nextMeters[k] = Math.max(-BOND_LIMIT, Math.min(BOND_LIMIT, (nextMeters[k] ?? 0) + delta))
        deltas[k] = delta
      }
    }
    target = opt.next
  } else if (scene.after.kind === 'go') {
    target = scene.after.next
  } else {
    target = FINISH
  }

  if (target === FINISH || !story.scenes.some((s) => s.id === target)) {
    const matched = pickMatchingEnding(story, { ...prev, meters: nextMeters, picks: nextPicks })
    return {
      sceneId: prev.sceneId,
      endingId: matched?.id ?? null,
      meters: nextMeters,
      deltas,
      picks: nextPicks,
      step: prev.step + 1,
    }
  }

  return {
    sceneId: target,
    endingId: null,
    meters: nextMeters,
    deltas,
    picks: nextPicks,
    step: prev.step + 1,
    sandboxExchange: null,
  }
}

/**
 * 0-coin interactive free-text sandbox reply inside Studio Preview:
 * lets the creator type freely to the active character, ticks the primary meter,
 * and shows an immediate contextual preview reaction without spending credits.
 */
export function advancePreviewFreeText(
  story: CreatedStory,
  prev: LocalPreviewState,
  playerText: string,
  replyTemplate: (name: string, quote: string) => string,
): LocalPreviewState {
  const cleaned = playerText.trim().slice(0, 240)
  if (!cleaned) return prev
  const scene = story.scenes.find((s) => s.id === prev.sceneId) ?? story.scenes[0]
  const lastSpeakerId =
    [...(scene?.lines ?? [])].reverse().find((l) => l.who)?.who ?? story.cast[0]?.id
  const speaker = story.cast.find((c) => c.id === lastSpeakerId) ?? story.cast[0]
  const nextMeters = { ...prev.meters }
  const deltas: Record<string, number> = {}
  const primary = story.meters[0]
  if (primary) {
    nextMeters[primary.id] = Math.max(
      -BOND_LIMIT,
      Math.min(BOND_LIMIT, (nextMeters[primary.id] ?? primary.start) + 1),
    )
    deltas[primary.id] = 1
  }
  const shortQuote = cleaned.length > 64 ? `${cleaned.slice(0, 64)}...` : cleaned
  return {
    ...prev,
    meters: nextMeters,
    deltas,
    step: prev.step + 1,
    sandboxExchange: {
      playerText: cleaned,
      replyText: replyTemplate(speaker?.name ?? story.title, shortQuote),
      speakerId: speaker?.id,
    },
  }
}

/** Advances non-choice mechanics (input, slider, evidence, minigame, say) cleanly inside preview. */
export function advancePreviewMechanic(
  story: CreatedStory,
  prev: LocalPreviewState,
  succeeded = true,
): LocalPreviewState {
  const scene = story.scenes.find((s) => s.id === prev.sceneId) ?? story.scenes[0]
  if (!scene) return prev
  let target = FINISH
  switch (scene.after.kind) {
    case 'go':
      target = scene.after.next
      break
    case 'ask':
      target = scene.after.options[0]?.next ?? FINISH
      break
    case 'input':
      target = succeeded ? scene.after.correct.next : scene.after.wrong.next
      break
    case 'evidence':
      target = succeeded
        ? (scene.after.matches[0]?.outcome.next ?? scene.after.wrong.next)
        : scene.after.wrong.next
      break
    case 'slider':
      target =
        (succeeded ? scene.after.ranges[0] : scene.after.ranges.at(-1))?.outcome.next ?? FINISH
      break
    case 'minigame':
      target = succeeded ? scene.after.outcomes.win.next : scene.after.outcomes.lose.next
      break
  }
  if (target === FINISH || !story.scenes.some((s) => s.id === target)) {
    const matched = pickMatchingEnding(story, prev)
    return {
      ...prev,
      endingId: matched?.id ?? null,
      step: prev.step + 1,
      sandboxExchange: null,
    }
  }
  return {
    ...prev,
    sceneId: target,
    endingId: null,
    step: prev.step + 1,
    sandboxExchange: null,
  }
}

/**
 * Compiles any CreatedStory draft (including unfinished drafts) into a 100% real `SoloTurnResponse`
 * so the Studio iframe renders the exact published `StoryTeller` / `SoloStage` / `SoloHud` / `SoloReader` UI.
 */
export function buildLocalPreviewTurn(
  story: CreatedStory,
  state: LocalPreviewState,
  fallbackEmptyLine: string,
): SoloTurnResponse {
  const scenes = story.scenes
  const sceneIdx = Math.max(
    0,
    scenes.findIndex((s) => s.id === state.sceneId),
  )
  const scene = scenes[sceneIdx] ?? scenes[0]
  const fallbackBackdrop =
    scene?.backdrop ??
    story.cover?.backdrop ??
    story.mediaAssets?.find((m) => m.bucket === 'backdrop' && m.assetId)?.assetId ??
    'backdrop.classroom-r301'

  const place: SoloBeat['place'] = {
    name: scene?.name || story.title || 'Scene 1',
    backdrop: fallbackBackdrop as SoloBeat['place']['backdrop'],
    ...(scene?.stageVisual ? { stageVisual: scene.stageVisual } : {}),
  }

  const showMeters =
    story.presentation?.hudPreset !== 'clean' && story.presentation?.viewMode !== 'chat-rp'
  const meters: SoloTurnResponse['meters'] = showMeters
    ? story.meters.map((m) => {
        const cur = state.meters[m.id] ?? m.start
        const delta = state.deltas[m.id] ?? 0
        return {
          label: m.label || m.id,
          value: toMeterPercent(cur),
          goal: toMeterPercent(m.goal),
          change: Math.round((delta / (2 * BOND_LIMIT)) * 100),
          ...(m.look ? { look: m.look } : {}),
          ...(m.about ? { about: m.about } : {}),
        }
      })
    : []

  const cast: SoloTurnResponse['cast'] = story.cast.slice(0, 10).map((c) => ({
    id: c.id,
    name: c.name || c.id,
    portrait: c.portrait,
    ...(c.visual ? { visual: c.visual } : {}),
  }))

  const ending = state.endingId
    ? (story.endings.find((e) => e.id === state.endingId) ?? story.endings[0])
    : null

  const rawLines = ending
    ? ending.lines.length > 0
      ? ending.lines
      : [{ say: ending.text || ending.title || fallbackEmptyLine }]
    : scene && scene.lines.length > 0
      ? scene.lines
      : [
          {
            ...(story.cast[0]?.id ? { who: story.cast[0].id } : {}),
            say: story.tagline || story.synopsis || fallbackEmptyLine,
          },
        ]

  const beats: SoloBeat[] = rawLines.map((ln) => ({
    ...(ln.who && story.cast.some((c) => c.id === ln.who) ? { who: ln.who } : {}),
    say: (ln.say || fallbackEmptyLine).slice(0, 320),
    ...(ln.pose ? { pose: ln.pose } : {}),
    ...(ln.stage ? { stage: ln.stage } : {}),
    place,
  }))
  if (!ending && state.sandboxExchange) {
    beats.push({
      ...(state.sandboxExchange.speakerId ? { who: state.sandboxExchange.speakerId } : {}),
      say: state.sandboxExchange.replyText.slice(0, 320),
      place,
    })
  }

  const next: SoloTurnResponse['next'] = ending
    ? {
        kind: 'ending',
        id: ending.id,
        tone: ending.tone,
        title: ending.title || 'Ending',
        text: ending.text || fallbackEmptyLine,
        total: Math.max(1, story.endings.length),
      }
    : scene?.after.kind === 'minigame'
      ? {
          kind: 'answer',
          prompt: scene.after.prompt || scene.name || '',
          options: [],
          challenge: {
            kind: 'minigame',
            widgetId: scene.after.widgetId,
            timerSec: scene.after.timerSec ?? 20,
            winOption: 0,
            loseOption: 1,
          },
        }
      : scene?.after.kind === 'ask' && scene.after.options.length > 0
        ? {
            kind: 'answer',
            prompt: scene.after.prompt || scene.name || '',
            options: scene.after.options.map((opt, index) => ({
              index,
              label: opt.label || `Choice ${index + 1}`,
              ...(opt.tone ? { tone: opt.tone } : {}),
            })),
          }
        : {
            kind: 'answer',
            prompt: scene?.name || '',
            options: [],
          }

  return {
    title: story.title || 'Preview',
    ...(story.theme ? { theme: story.theme } : {}),
    state: {
      nodeId: ending ? `ending-${ending.id}` : `s-${scene?.id ?? 'scene-1'}`,
      bonds: Object.fromEntries(
        Object.entries(state.meters).map(([k, v]) => [
          k,
          Math.max(-BOND_LIMIT, Math.min(BOND_LIMIT, Math.round(v))),
        ]),
      ),
      clues: [],
      flags: state.picks,
      usedWords: [],
    },
    act: {
      now: Math.min(Math.max(1, scenes.length), sceneIdx + 1),
      total: Math.max(1, scenes.length),
    },
    cast,
    meters,
    beats,
    ...(story.effects?.length ? { effects: story.effects } : {}),
    ...(story.rigs?.length ? { rigs: story.rigs } : {}),
    ...(story.widgets?.length ? { widgets: story.widgets } : {}),
    next,
  }
}
