export type DualToneSegment =
  | { kind: 'scene_header'; text: string }
  | { kind: 'narration'; text: string }
  | { kind: 'dialogue'; speaker: string | null; text: string }

const PLAYER_PLACEHOLDER_RE = /\{\{\s*(?:player|user)\s*\}\}/gi
const SCENE_HEADER_RE = /^(?:สถานที่:|Location:|ฉาก:|Scene:|—+\s*.+\s*—+)/i
const QUOTED_SPEECH_RE = /[“"]([^“”"]{1,260})[”"]/g

/** Safely inject player display name into `{{player}}` / `{{user}}` story templates. */
export function renderPlayerTemplate(template: string, playerName?: string | null): string {
  const cleanName = (playerName ?? '')
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .slice(0, 32)
  const fallback = cleanName || 'ผู้เล่น'
  return template.replace(PLAYER_PLACEHOLDER_RE, fallback)
}

/**
 * Parse KhuiAI-style dual-tone roleplay copy into typed display segments:
 * - `scene_header`: orange/gold scene divider (e.g. `สถานที่: ...` or `— Part 1 —`)
 * - `narration`: muted italic stage direction (`*...*` or unquoted prose)
 * - `dialogue`: bright left-bordered spoken speech (`"..."`, `“...”`, or `Name: "..."`)
 */
export function parseDualToneMessage(raw: string): DualToneSegment[] {
  const normalized = raw.normalize('NFC').replace(/\r\n/g, '\n').trim()
  if (!normalized) return []

  const segments: DualToneSegment[] = []
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  for (const line of lines) {
    if (SCENE_HEADER_RE.test(line)) {
      segments.push({ kind: 'scene_header', text: line.replace(/^—+\s*|\s*—+$/g, '').trim() })
      continue
    }

    // Speaker-prefixed quote: `อาจารย์แป๊ะ: "ไหนหลักฐาน?"`
    const speakerQuote = line.match(/^([^:“”"*]{1,32}):\s*[“"]([^“”"]+)[”"]$/)
    if (speakerQuote?.[1] && speakerQuote[2]) {
      segments.push({
        kind: 'dialogue',
        speaker: speakerQuote[1].trim(),
        text: speakerQuote[2].trim(),
      })
      continue
    }

    // Inline mix of *narration* and "dialogue" on the same line
    const tokenRe = /(\*[^*]{1,200}\*|[“"][^“”"]{1,260}[”"])/g
    let lastIdx = 0
    let matchedAny = false

    for (const m of line.matchAll(tokenRe)) {
      matchedAny = true
      const idx = m.index ?? 0
      const before = line.slice(lastIdx, idx).trim()
      if (before) {
        segments.push({ kind: 'narration', text: before })
      }
      const token = m[0]
      if (token.startsWith('*') && token.endsWith('*')) {
        const inner = token.slice(1, -1).trim()
        if (inner) segments.push({ kind: 'narration', text: inner })
      } else {
        const inner = token.slice(1, -1).trim()
        if (inner) segments.push({ kind: 'dialogue', speaker: null, text: inner })
      }
      lastIdx = idx + token.length
    }

    if (matchedAny) {
      const tail = line.slice(lastIdx).trim()
      if (tail) segments.push({ kind: 'narration', text: tail })
    } else if (lines.length === 1) {
      // Single plain spoken line (e.g. fast sitcom DM without stage directions)
      segments.push({ kind: 'dialogue', speaker: null, text: line })
    } else {
      segments.push({ kind: 'narration', text: line })
    }
  }

  return segments
}

/**
 * Extract ONLY spoken dialogue for Soniox TTS so stage actions (*smiles*, *whispers*)
 * and scene headers are NEVER read aloud awkwardly.
 */
export function extractSpokenDialogueOnly(raw: string): string {
  const segments = parseDualToneMessage(raw)
  const spoken = segments
    .filter((s): s is Extract<DualToneSegment, { kind: 'dialogue' }> => s.kind === 'dialogue')
    .map((s) => s.text.trim())
    .filter(Boolean)

  if (spoken.length > 0) {
    return spoken.join(' ')
  }

  // Fallback: extract quoted phrases directly if mixed format didn't yield dialogue segments
  const quoted = [...raw.matchAll(QUOTED_SPEECH_RE)].map((m) => m[1]?.trim() ?? '').filter(Boolean)
  if (quoted.length > 0) {
    return quoted.join(' ')
  }

  // Last resort: strip *narration* markers so TTS still has spoken text if LLM forgot quotes
  return raw
    .replace(/\*[^*]{1,120}\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizePromoCode(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 24)
}
