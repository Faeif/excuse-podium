import type { CreatedStory } from './createdStory.ts'
import type { StagedSpot, StageSpot } from './staging.ts'
import type { StoryThing } from './thing.ts'

/**
 * Normalized stage safe-zone thresholds (percent of stage frame) calibrated for
 * both 390x844 mobile (Dynamic Island + bottom dialogue/choices) and 16:9 desktop.
 */
export const STAGE_SAFE_ZONE = {
  /** Top HUD / Dynamic Island no-go boundary (% from top). */
  topHudPct: 14,
  /** Bottom dialogue box & choice stack boundary (% from top). */
  bottomDialoguePct: 76,
  /** Left/right horizontal edge crop margin (% from edge). */
  edgeMarginPct: 8,
  /** Minimum horizontal/vertical separation (%) between two moved actors. */
  minActorGapPct: 12,
} as const

export type StageLayoutIssueCode =
  | 'duplicate-stand-spot'
  | 'actor-overlap'
  | 'thing-in-top-hud'
  | 'thing-behind-dialogue'
  | 'thing-edge-clipped'

export interface StageLayoutIssue {
  at: string
  code: StageLayoutIssueCode
  detail: string
  sceneId: string
  lineIndex?: number | undefined
  thingId?: string | undefined
}

/**
 * Deterministic <2ms layout & safe-zone linter for CreatedStory scenes.
 * Shared between Studio Tab 2 (visual warnings + 1-click auto-arrange) and
 * the Studio AI Agent self-healing verifier loop (`whatIsLeft`).
 */
export function findStageLayoutIssues(story: CreatedStory): StageLayoutIssue[] {
  const issues: StageLayoutIssue[] = []

  for (const scene of story.scenes) {
    // 1. Check interactive scene props/evidence against No-Go Safe Zones
    for (const thing of scene.things ?? []) {
      const at = `scene:${scene.id}/thing:${thing.id}`
      if (thing.y < STAGE_SAFE_ZONE.topHudPct) {
        issues.push({
          at,
          code: 'thing-in-top-hud',
          detail: `"${thing.name}" (y=${Math.round(thing.y)}%) overlaps top HUD safe zone`,
          sceneId: scene.id,
          thingId: thing.id,
        })
      } else if (thing.y > STAGE_SAFE_ZONE.bottomDialoguePct) {
        issues.push({
          at,
          code: 'thing-behind-dialogue',
          detail: `"${thing.name}" (y=${Math.round(thing.y)}%) is hidden behind bottom dialogue`,
          sceneId: scene.id,
          thingId: thing.id,
        })
      }
      if (
        thing.x < STAGE_SAFE_ZONE.edgeMarginPct ||
        thing.x > 100 - STAGE_SAFE_ZONE.edgeMarginPct
      ) {
        issues.push({
          at,
          code: 'thing-edge-clipped',
          detail: `"${thing.name}" (x=${Math.round(thing.x)}%) is too close to the 390px screen edge`,
          sceneId: scene.id,
          thingId: thing.id,
        })
      }
    }

    // 2. Check character standing spots & move keyframes per line
    scene.lines.forEach((line, lineIndex) => {
      const stage = line.stage
      if (!stage) return

      if (stage.stand && stage.stand.length > 1) {
        const seenSpot = new Map<StageSpot, string>()
        for (const entry of stage.stand) {
          if (entry.spot === 'away') continue
          const prevWho = seenSpot.get(entry.spot)
          if (prevWho && prevWho !== entry.who) {
            issues.push({
              at: `scene:${scene.id}/line:${lineIndex + 1}`,
              code: 'duplicate-stand-spot',
              detail: `${prevWho} and ${entry.who} share spot "${entry.spot}"`,
              sceneId: scene.id,
              lineIndex,
            })
          } else {
            seenSpot.set(entry.spot, entry.who)
          }
        }
      }

      if (stage.moves && stage.moves.length > 1) {
        const points = stage.moves
          .map((m) => ({ who: m.who, key: m.keys[0] }))
          .filter((p): p is { who: string; key: NonNullable<typeof p.key> } => Boolean(p.key))
        for (let i = 0; i < points.length; i++) {
          for (let j = i + 1; j < points.length; j++) {
            const a = points[i]
            const b = points[j]
            if (!a || !b || a.who === b.who) continue
            const dx = Math.abs(a.key.x - b.key.x)
            const dy = Math.abs(a.key.y - b.key.y)
            if (dx < STAGE_SAFE_ZONE.minActorGapPct && dy < STAGE_SAFE_ZONE.minActorGapPct) {
              issues.push({
                at: `scene:${scene.id}/line:${lineIndex + 1}`,
                code: 'actor-overlap',
                detail: `${a.who} and ${b.who} overlap on stage (dx=${Math.round(dx)}%, dy=${Math.round(dy)}%)`,
                sceneId: scene.id,
                lineIndex,
              })
            }
          }
        }
      }
    })
  }

  return issues
}

const BALANCED_SPOTS: Record<number, readonly StageSpot[]> = {
  1: ['centre'],
  2: ['left', 'right'],
  3: ['left', 'centre', 'right'],
  4: ['far-left', 'left', 'right', 'far-right'],
  5: ['far-left', 'left', 'centre', 'right', 'far-right'],
  6: ['far-left', 'left', 'back-left', 'back-right', 'right', 'far-right'],
}

/** Deterministically assigns collision-free stage spots for up to 6 active characters. */
export function autoArrangeStageStand(castIds: readonly string[]): StagedSpot[] {
  const unique = [...new Set(castIds)].slice(0, 6)
  const slots = BALANCED_SPOTS[unique.length] ?? BALANCED_SPOTS[6] ?? ['centre']
  return unique.map((who, idx) => ({
    who,
    spot: slots[idx] ?? 'centre',
  }))
}

/** Clamps and separates scene props cleanly inside the 390px/16:9 safe zone. */
export function autoArrangeSceneThings(things: readonly StoryThing[]): StoryThing[] {
  const placed: Array<{ x: number; y: number }> = []
  return things.map((thing) => {
    let x = Math.max(14, Math.min(86, Math.round(thing.x)))
    let y = Math.max(22, Math.min(66, Math.round(thing.y)))
    for (let guard = 0; guard < 8; guard++) {
      const collides = placed.some((p) => Math.abs(p.x - x) < 12 && Math.abs(p.y - y) < 12)
      if (!collides) break
      x = x + 14 <= 86 ? x + 14 : 18
      if (x === 18) y = y + 14 <= 66 ? y + 14 : 26
    }
    placed.push({ x, y })
    return { ...thing, x, y }
  })
}
