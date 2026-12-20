import { z } from 'zod'
import { WalletView } from './billing.ts'

// Browser mirror of services/api/src/domain/storyFormat.ts — keep both parsers in lockstep.

export type DualToneSegment =
  | { kind: 'scene_header'; text: string }
  | { kind: 'narration'; text: string }
  | { kind: 'dialogue'; speaker: string | null; text: string }

export const PLAYER_NAME_STORAGE_KEY = 'ep:playerName'
export const PLAYER_NAME_MAX_CHARS = 32

const PLAYER_PLACEHOLDER_RE = /\{\{\s*(?:player|user)\s*\}\}/gi
// Thai prefixes as escapes ("สถานที่:" / "ฉาก:") so apps/web/src stays free of Thai literals.
const SCENE_HEADER_RE =
  /^(?:\u0E2A\u0E16\u0E32\u0E19\u0E17\u0E35\u0E48:|Location:|\u0E09\u0E32\u0E01:|Scene:|—+\s*.+\s*—+)/i
const SPEAKER_QUOTE_RE = /^([^:“”"*]{1,32}):\s*[“"]([^“”"]+)[”"]$/
const INLINE_TOKEN_RE = /(\*[^*]{1,200}\*|[“"][^“”"]{1,260}[”"])/g
const QUOTED_SPEECH_RE = /[“"]([^“”"]{1,260})[”"]/g

export function sanitizePlayerName(raw: string | null | undefined): string {
  return (raw ?? '')
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .slice(0, PLAYER_NAME_MAX_CHARS)
}

/** `fallbackName` comes from i18n (`story.playerFallback`) since the API's Thai default can't live here. */
export function renderPlayerTemplate(
  template: string,
  playerName: string | null | undefined,
  fallbackName = 'Player',
): string {
  return template.replace(PLAYER_PLACEHOLDER_RE, sanitizePlayerName(playerName) || fallbackName)
}

function parseInlineLine(line: string): DualToneSegment[] | null {
  const out: DualToneSegment[] = []
  let lastIdx = 0
  for (const m of line.matchAll(INLINE_TOKEN_RE)) {
    const idx = m.index ?? 0
    const before = line.slice(lastIdx, idx).trim()
    if (before) out.push({ kind: 'narration', text: before })
    const inner = m[0].slice(1, -1).trim()
    if (inner) {
      out.push(
        m[0].startsWith('*')
          ? { kind: 'narration', text: inner }
          : { kind: 'dialogue', speaker: null, text: inner },
      )
    }
    lastIdx = idx + m[0].length
  }
  if (lastIdx === 0) return null
  const tail = line.slice(lastIdx).trim()
  if (tail) out.push({ kind: 'narration', text: tail })
  return out
}

export function parseDualToneMessage(raw: string): DualToneSegment[] {
  const lines = raw
    .normalize('NFC')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  return lines.flatMap((line): DualToneSegment[] => {
    if (SCENE_HEADER_RE.test(line)) {
      return [{ kind: 'scene_header', text: line.replace(/^—+\s*|\s*—+$/g, '').trim() }]
    }
    const speakerQuote = line.match(SPEAKER_QUOTE_RE)
    if (speakerQuote?.[1] && speakerQuote[2]) {
      return [{ kind: 'dialogue', speaker: speakerQuote[1].trim(), text: speakerQuote[2].trim() }]
    }
    const inline = parseInlineLine(line)
    if (inline) return inline
    // A lone unmarked line is a fast sitcom DM: treat it as speech, not narration.
    return [
      lines.length === 1
        ? { kind: 'dialogue', speaker: null, text: line }
        : { kind: 'narration', text: line },
    ]
  })
}

/** Only spoken lines go to Soniox TTS so stage directions are never read aloud. */
export function extractSpokenDialogueOnly(raw: string): string {
  const spoken = parseDualToneMessage(raw)
    .flatMap((s) => (s.kind === 'dialogue' ? [s.text.trim()] : []))
    .filter(Boolean)
  if (spoken.length > 0) return spoken.join(' ')

  const quoted = [...raw.matchAll(QUOTED_SPEECH_RE)].map((m) => m[1]?.trim() ?? '').filter(Boolean)
  if (quoted.length > 0) return quoted.join(' ')

  return raw
    .replace(/\*[^*]{1,120}\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function readSavedPlayerName(): string {
  if (typeof window === 'undefined') return ''
  try {
    return sanitizePlayerName(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY))
  } catch {
    return ''
  }
}

export function savePlayerName(name: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, sanitizePlayerName(name))
  } catch {
    // Storage blocked (Safari private mode): the name still works for this session.
  }
}

const OpeningScene = z.object({
  id: z.string().min(1),
  labelTh: z.string(),
  labelEn: z.string(),
  locationHeaderTh: z.string(),
  locationHeaderEn: z.string(),
  introTh: z.string(),
  introEn: z.string(),
})
export type OpeningScene = z.infer<typeof OpeningScene>

const SupportingCast = z.object({
  characterId: z.string().min(1),
  roleTh: z.string(),
  roleEn: z.string(),
  bioTh: z.string(),
  bioEn: z.string(),
  secretTipTh: z.string(),
  secretTipEn: z.string(),
  isGossipRisk: z.boolean(),
})
export type SupportingCast = z.infer<typeof SupportingCast>

const MeterValue = z.number().min(0).max(100)

export const StageLore = z.object({
  stageId: z.string().min(1),
  bgmTitleTh: z.string(),
  bgmTitleEn: z.string(),
  bgmDefaultVolume: MeterValue,
  relationship: z.object({
    primaryLabelTh: z.string(),
    primaryLabelEn: z.string(),
    primaryValue: MeterValue,
    secondaryLabelTh: z.string(),
    secondaryLabelEn: z.string(),
    secondaryValue: MeterValue,
    statusTh: z.string(),
    statusEn: z.string(),
  }),
  openingScenes: z.array(OpeningScene),
  supportingCast: z.array(SupportingCast),
})
export type StageLore = z.infer<typeof StageLore>

export const StageLoreResponse = z.object({ lore: StageLore })

export const RedeemCodeResponse = z.object({
  redeemed: z.literal(true),
  code: z.string(),
  coinsAwarded: z.number().int().nonnegative(),
  wallet: WalletView.nullable(),
})
export type RedeemCodeResponse = z.infer<typeof RedeemCodeResponse>

/** 409 body for already-redeemed or exhausted codes. */
export const RedeemConflictResponse = z.object({
  error: z.literal('QUOTA_EXCEEDED'),
  status: z.enum(['already_redeemed', 'exhausted']),
  wallet: WalletView.nullable(),
})

export function normalizePromoCode(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 24)
}
