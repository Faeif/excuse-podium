import type { CreatedStory, StoryMediaAsset } from './createdStory.ts'

export interface DirectedSceneWarning {
  /** 1-based line number in the script editor. */
  line: number
  kind: 'inline-token-text' | 'unknown-tag' | 'unknown-asset'
  token: string
}

export interface ParsedDirectedScene {
  lines: CreatedStory['scenes'][number]['lines']
  /** Resolved backdrop asset id if a `{bg::...}` tag matched a media asset or asset id. */
  backdrop?: string | undefined
  /** Resolved BGM asset id if a `{bg::...}` matched a media asset with `bgmAssetId`. */
  bgm?: string | undefined
  /** Maps each 0-based raw text line to the corresponding 0-based beat/frame index in `lines`. */
  lineToFrame: number[]
  /** Total rendered dialogue/narration frames (`lines.length`). */
  frameCount: number
  warnings: DirectedSceneWarning[]
}

const VALID_TOKEN_RE = /^\{(bg|media)::([^}]+)\}(.*)$/i
const ANY_TAG_RE = /^\{([a-z0-9_-]+)::([^}]+)\}/i
const SPEAKER_LINE_RE = /^([^:{}[\]\n]{1,64})::\s*(.*)$/

const MOOD_SYNONYMS: Readonly<Record<string, string>> = {
  ยิ้ม: 'happy',
  หัวเราะ: 'happy',
  ดีใจ: 'happy',
  happy: 'happy',
  smile: 'happy',
  laugh: 'happy',
  เขิน: 'blush',
  เขินอาย: 'blush',
  blush: 'blush',
  shy: 'blush',
  โกรธ: 'angry',
  หงุดหงิด: 'angry',
  angry: 'angry',
  mad: 'angry',
  เศร้า: 'sad',
  ร้องไห้: 'sad',
  หงอย: 'sad',
  sad: 'sad',
  cry: 'sad',
  ตกใจ: 'shocked',
  ประหลาดใจ: 'shocked',
  shocked: 'shocked',
  surprised: 'shocked',
  ครุ่นคิด: 'thinking',
  สงสัย: 'thinking',
  thinking: 'thinking',
  เจ้าเล่ห์: 'smirk',
  ยิ้มมุมปาก: 'smirk',
  smirk: 'smirk',
  ปกติ: 'neutral',
  พื้นฐาน: 'neutral',
  neutral: 'neutral',
}

function stripQuotes(raw: string): string {
  const s = raw.trim()
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith('“') && s.endsWith('”')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1).trim()
  }
  return s
}

/** Replaces `{user}` and `{{user}}` tokens cleanly with the active player name. */
export function interpolateUserToken(text: string, playerName: string): string {
  const safe = playerName.trim() || 'คุณ'
  return text.replace(/\{\{?user\}?\}/gi, safe)
}

/**
 * Pure, <1ms deterministic compiler from Frontia-style Directed-Scene DSL (`1 line = 1 VN Frame`)
 * directly into `CreatedStory['scenes'][number]['lines']` — single source of truth for both
 * the Studio Editor and the 0ms Live Preview iframe.
 */
export function parseDirectedSceneScript(
  script: string,
  opts: {
    cast: ReadonlyArray<{ id: string; name: string }>
    mediaAssets?: readonly StoryMediaAsset[] | undefined
    playerName?: string | undefined
  },
): ParsedDirectedScene {
  const rawLines = script.split('\n')
  const lines: CreatedStory['scenes'][number]['lines'] = []
  const lineToFrame: number[] = []
  const warnings: DirectedSceneWarning[] = []
  const media = opts.mediaAssets ?? []
  const castByLower = new Map<string, string>()
  for (const c of opts.cast) {
    castByLower.set(c.id.toLowerCase(), c.id)
    castByLower.set(c.name.trim().toLowerCase(), c.id)
  }

  let resolvedBackdrop: string | undefined
  let resolvedBgm: string | undefined
  let currentFrame = 0

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = (rawLines[i] ?? '').trim()
    if (!trimmed) {
      lineToFrame.push(Math.max(0, currentFrame - 1))
      continue
    }

    // Check {bg::...} or {media::...}
    const tokenMatch = VALID_TOKEN_RE.exec(trimmed)
    if (tokenMatch) {
      const tagKind = (tokenMatch[1] ?? '').toLowerCase()
      const targetName = (tokenMatch[2] ?? '').trim()
      const trailing = (tokenMatch[3] ?? '').trim()
      if (trailing.length > 0) {
        warnings.push({
          line: i + 1,
          kind: 'inline-token-text',
          token: `{${tagKind}::${targetName}}`,
        })
      }
      if (tagKind === 'bg') {
        const hit = media.find(
          (m) =>
            m.name.trim().toLowerCase() === targetName.toLowerCase() ||
            (m.assetId ?? '').toLowerCase() === targetName.toLowerCase(),
        )
        if (hit) {
          if (hit.assetId) resolvedBackdrop = hit.assetId
          if (hit.bgmAssetId) resolvedBgm = hit.bgmAssetId
        } else if (targetName.startsWith('backdrop.') || targetName.startsWith('own.')) {
          resolvedBackdrop = targetName
        } else if (media.length > 0) {
          warnings.push({ line: i + 1, kind: 'unknown-asset', token: `{bg::${targetName}}` })
        }
      } else if (tagKind === 'media') {
        const hit = media.find(
          (m) =>
            m.name.trim().toLowerCase() === targetName.toLowerCase() ||
            (m.assetId ?? '').toLowerCase() === targetName.toLowerCase(),
        )
        if (
          !hit &&
          !targetName.startsWith('prop.') &&
          !targetName.startsWith('own.') &&
          media.length > 0
        ) {
          warnings.push({ line: i + 1, kind: 'unknown-asset', token: `{media::${targetName}}` })
        }
      }
      lineToFrame.push(Math.max(0, currentFrame))
      continue
    }

    // Catch unknown {foo::bar} tags (Frontia rule: rendered literally + flagged as warning)
    const anyTag = ANY_TAG_RE.exec(trimmed)
    if (anyTag) {
      warnings.push({ line: i + 1, kind: 'unknown-tag', token: anyTag[0] })
    }

    // Check `Speaker_Situation_Emotion::"dialogue"` or `{user}::"dialogue"`
    const speakerMatch = SPEAKER_LINE_RE.exec(trimmed)
    if (speakerMatch) {
      const rawSpeaker = (speakerMatch[1] ?? '').trim()
      const rawSay = stripQuotes(speakerMatch[2] ?? '')
      const sayText = opts.playerName ? interpolateUserToken(rawSay, opts.playerName) : rawSay

      // Split on first `_` per Frontia rule: Speaker_Situation_Emotion
      const segments = rawSpeaker
        .split('_')
        .map((s) => s.trim())
        .filter(Boolean)
      const speakerBase = segments[0] ?? rawSpeaker
      const emotionToken = segments.length >= 2 ? segments[segments.length - 1] : undefined
      const mappedMood = emotionToken ? MOOD_SYNONYMS[emotionToken.toLowerCase()] : undefined

      const isUserSpeaker = /^\{?\{?user\}?\}?$/i.test(speakerBase)
      const matchedCastId = isUserSpeaker ? undefined : castByLower.get(speakerBase.toLowerCase())

      const formattedSay = isUserSpeaker
        ? `${opts.playerName || '{user}'}: “${sayText}”`
        : matchedCastId
          ? sayText
          : `${speakerBase}: “${sayText}”`

      lines.push({
        ...(matchedCastId ? { who: matchedCastId } : {}),
        say: formattedSay.slice(0, 320) || '...',
        ...(mappedMood ? { mood: mappedMood } : {}),
      })
      lineToFrame.push(currentFrame)
      currentFrame += 1
      continue
    }

    // Plain narration line -> 1 frame
    const narration = opts.playerName ? interpolateUserToken(trimmed, opts.playerName) : trimmed
    lines.push({ say: narration.slice(0, 320) })
    lineToFrame.push(currentFrame)
    currentFrame += 1
  }

  return {
    lines,
    ...(resolvedBackdrop ? { backdrop: resolvedBackdrop } : {}),
    ...(resolvedBgm ? { bgm: resolvedBgm } : {}),
    lineToFrame,
    frameCount: lines.length,
    warnings,
  }
}

/**
 * Serializes a `CreatedStory` scene cleanly into Frontia-style Directed-Scene DSL
 * so existing stories open in the live editor with zero data loss.
 */
export function serializeSceneToDirectedScript(
  scene: Pick<CreatedStory['scenes'][number], 'backdrop' | 'lines'>,
  opts: {
    cast: ReadonlyArray<{ id: string; name: string }>
    mediaAssets?: readonly StoryMediaAsset[] | undefined
  },
): string {
  const out: string[] = []
  const bgAsset = (opts.mediaAssets ?? []).find((m) => m.assetId === scene.backdrop)
  if (bgAsset) {
    out.push(`{bg::${bgAsset.name}}`)
  }
  const castNameById = new Map(opts.cast.map((c) => [c.id, c.name]))
  for (const ln of scene.lines) {
    const say = ln.say.trim()
    if (!say) continue
    if (ln.who) {
      const name = castNameById.get(ln.who) ?? ln.who
      out.push(`${name}::"${say}"`)
    } else {
      out.push(say)
    }
  }
  return out.join('\n')
}
