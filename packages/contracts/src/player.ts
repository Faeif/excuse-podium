import { z } from 'zod'
import { AssetId } from './scenario.ts'

export const PLAYER_ROLES = ['host', 'defendant', 'jury', 'bot'] as const
export const PlayerRole = z.enum(PLAYER_ROLES)
export type PlayerRole = z.infer<typeof PlayerRole>

// Unambiguous 4-char uppercase room code (excludes O/0/I/1 for R301 projector legibility)
export const RoomCode = z.string().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/)
export type RoomCode = z.infer<typeof RoomCode>

// Collapse whitespace controls before stripping remaining Cc/Cf and invisible fillers
const WHITESPACE_CONTROL_RE = /[\r\n\t]+/g
const INVISIBLE_OR_CONTROL_RE =
  /(?:\p{Cf}|\p{Cc}|\u034F|[\u115F\u1160\u3164\uFFA0]|[\uFE00-\uFE0F])/gu
const MULTI_SPACE_RE = /\s+/g
const DECOMPOSED_SARA_AM_RE = /\u0E4D\u0E32/g
const HAS_VISIBLE_ALNUM_RE = /[\p{L}\p{N}]/u
const LEADING_MARK_RE = /^\p{M}/u
const TRAILING_THAI_LEAD_VOWEL_RE = /[เแโใไ]+$/u
const DEDUP_SUFFIX_RE = / #[1-9]\d?$/

export const DISPLAY_NAME_MIN_CHARS = 2
export const DISPLAY_NAME_MAX_CHARS = 16

// Includes \p{M} for Thai combining vowels/tones (e.g. บีม, อาจารย์เป้)
export const RAW_DISPLAY_NAME_RE = new RegExp(
  String.raw`^[\p{L}\p{M}\p{N}\s._-]{${DISPLAY_NAME_MIN_CHARS},${DISPLAY_NAME_MAX_CHARS}}$`,
  'u',
)
const GRAPHEME_SEGMENTER = new Intl.Segmenter('th', { granularity: 'grapheme' })

export function sanitizeDisplayName(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(DECOMPOSED_SARA_AM_RE, '\u0E33')
    .replace(WHITESPACE_CONTROL_RE, ' ')
    .replace(INVISIBLE_OR_CONTROL_RE, '')
    .replace(MULTI_SPACE_RE, ' ')
    .trim()
}

function isValidBaseName(name: string): boolean {
  const codePoints = [...name].length
  if (codePoints < DISPLAY_NAME_MIN_CHARS || codePoints > DISPLAY_NAME_MAX_CHARS) return false
  if (!RAW_DISPLAY_NAME_RE.test(name)) return false
  if (LEADING_MARK_RE.test(name)) return false
  return HAS_VISIBLE_ALNUM_RE.test(name)
}

function isValidDisplayName(name: string): boolean {
  const codePoints = [...name].length
  if (codePoints < DISPLAY_NAME_MIN_CHARS || codePoints > DISPLAY_NAME_MAX_CHARS) return false
  const base = name.replace(DEDUP_SUFFIX_RE, '')
  if (base.includes('#')) return false
  if (base === name) return isValidBaseName(base)
  return (
    [...base].length >= 1 &&
    /^[\p{L}\p{M}\p{N}\s._-]+$/u.test(base) &&
    !LEADING_MARK_RE.test(base) &&
    HAS_VISIBLE_ALNUM_RE.test(base)
  )
}

function truncateGraphemes(text: string, maxCodePoints: number): string {
  let acc = ''
  let count = 0
  for (const { segment } of GRAPHEME_SEGMENTER.segment(text)) {
    const segLen = [...segment].length
    if (count + segLen > maxCodePoints) break
    acc += segment
    count += segLen
  }
  return acc.replace(TRAILING_THAI_LEAD_VOWEL_RE, '').trimEnd()
}

export function deduplicateDisplayName(rawBase: string, existingNames: Iterable<string>): string {
  const base = sanitizeDisplayName(rawBase).replace(DEDUP_SUFFIX_RE, '').trim()
  const taken = new Set(Array.from(existingNames, (n) => n.toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base

  for (let suffix = 2; suffix <= 99; suffix++) {
    const tag = ` #${suffix}`
    const prefix = truncateGraphemes(base, DISPLAY_NAME_MAX_CHARS - tag.length)
    const candidate = `${prefix || 'P'}${tag}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
  throw new Error('Room display name suffix space exhausted')
}

export const DisplayName = z
  .string()
  .transform(sanitizeDisplayName)
  .refine(isValidDisplayName, {
    message: `displayName must be ${DISPLAY_NAME_MIN_CHARS}-${DISPLAY_NAME_MAX_CHARS} valid visible characters`,
  })
export type DisplayName = z.infer<typeof DisplayName>

export const RawDisplayNameInput = z
  .string()
  .transform(sanitizeDisplayName)
  .refine(isValidBaseName, {
    message: `displayName must be ${DISPLAY_NAME_MIN_CHARS}-${DISPLAY_NAME_MAX_CHARS} valid visible characters`,
  })

export function cleanSingleLineText(min: number, max: number) {
  return z
    .string()
    .refine((v) => !/[\p{Cc}\p{Cf}]/u.test(v), {
      message: 'must not contain control or invisible characters',
    })
    .transform((v) => v.trim())
    .refine((v) => {
      const len = [...v].length
      return len >= min && len <= max
    }, `length must be between ${min} and ${max} characters`)
}

export const Player = z
  .object({
    id: z.string().min(1).max(64),
    seat: z.number().int().min(0).max(64),
    role: PlayerRole,
    displayName: DisplayName,
    connected: z.boolean(),
    avatarId: AssetId.optional(),
    wantsStage: z.boolean().optional(),
  })
  .strict()
export type Player = z.infer<typeof Player>
