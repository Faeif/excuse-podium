import { randomBytes } from 'node:crypto'
import {
  CHAT_MODEL_TIERS,
  type ChatModelTier,
  type ChatThreadKind,
  type Locale,
} from '@ep/contracts'

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

export interface SoulMetaTrailer {
  mood?: string | undefined
  heart?: number | undefined
  trust?: number | undefined
  choices?: string[] | undefined
  memoryFact?: string | undefined
}

export interface SoulLorebookEntry {
  id: string
  title: string
  keywords: readonly string[]
  content: string
  secret?: boolean | undefined
  /** Trigger probability 0..100 (default 100). */
  probability?: number | undefined
  /** Stay active for N turns after triggering (default 0). */
  stickyTurns?: number | undefined
  /** Cooldown turns after expiry (default 0). */
  cooldownTurns?: number | undefined
}

export interface LorebookTurnState {
  turn: number
  /** Map of entryId -> turn number until which entry stays sticky. */
  stickyUntil: Record<string, number>
  /** Map of entryId -> turn number until which entry is on cooldown. */
  cooldownUntil: Record<string, number>
}

/**
 * RPG Lorebook Trigger Engine (Keywords + Probability + Sticky + Cooldown).
 * Pure, deterministic when `rand` is supplied, runs in <1ms with zero external calls.
 */
export function evaluateLorebookEntries(
  entries: readonly SoulLorebookEntry[],
  recentText: string,
  state: LorebookTurnState,
  rand: () => number = Math.random,
): { active: SoulLorebookEntry[]; nextState: LorebookTurnState } {
  const haystack = recentText.toLowerCase()
  const stickyUntil = { ...state.stickyUntil }
  const cooldownUntil = { ...state.cooldownUntil }
  const active: SoulLorebookEntry[] = []

  for (const entry of entries) {
    const isSticky = (stickyUntil[entry.id] ?? -1) >= state.turn
    if (isSticky) {
      active.push(entry)
      continue
    }
    if ((cooldownUntil[entry.id] ?? -1) >= state.turn) {
      continue
    }
    const matched =
      entry.keywords.length === 0 ||
      entry.keywords.some(
        (kw) => kw.trim().length > 0 && haystack.includes(kw.trim().toLowerCase()),
      )
    if (!matched) continue

    const prob = Math.max(0, Math.min(100, entry.probability ?? 100))
    if (prob < 100 && rand() * 100 > prob) continue

    active.push(entry)
    const sticky = Math.max(0, entry.stickyTurns ?? 0)
    const cooldown = Math.max(0, entry.cooldownTurns ?? 0)
    if (sticky > 0) {
      stickyUntil[entry.id] = state.turn + sticky
      if (cooldown > 0) cooldownUntil[entry.id] = state.turn + sticky + cooldown
    } else if (cooldown > 0) {
      cooldownUntil[entry.id] = state.turn + cooldown
    }
  }

  return {
    active,
    nextState: { turn: state.turn + 1, stickyUntil, cooldownUntil },
  }
}

const META_TRAILER_RE = /<<<META:(\{[\s\S]*?\})>>>\s*$/

/**
 * Strips the zero-extra-cost structured `<<<META:{...}>>>` trailer from the end of an LLM reply
 * so we get mood (for inline expression sticker), heart/trust deltas, starter choices, and
 * auto-memory proposals at $0 extra API cost and 0ms extra latency.
 */
export function parseSoulMetaTrailer(raw: string): { text: string; meta: SoulMetaTrailer } {
  const match = META_TRAILER_RE.exec(raw)
  if (!match) return { text: raw.trim(), meta: {} }
  const text = raw.slice(0, match.index).trim()
  try {
    const parsed = JSON.parse(match[1] ?? '{}') as Record<string, unknown>
    const mood = typeof parsed.mood === 'string' ? parsed.mood.slice(0, 24) : undefined
    const heart =
      typeof parsed.heart === 'number' && Number.isFinite(parsed.heart)
        ? Math.max(-15, Math.min(15, Math.round(parsed.heart)))
        : undefined
    const trust =
      typeof parsed.trust === 'number' && Number.isFinite(parsed.trust)
        ? Math.max(-15, Math.min(15, Math.round(parsed.trust)))
        : undefined
    const choices = Array.isArray(parsed.choices)
      ? parsed.choices
          .map((c) => (typeof c === 'string' ? c.trim().slice(0, 64) : ''))
          .filter(Boolean)
          .slice(0, 3)
      : undefined
    const memoryFact =
      typeof parsed.memoryFact === 'string' && parsed.memoryFact.trim().length >= 4
        ? parsed.memoryFact.trim().slice(0, 180)
        : undefined
    return { text, meta: { mood, heart, trust, choices, memoryFact } }
  } catch {
    return { text, meta: {} }
  }
}

export interface SoulChatTurnInput {
  locale: Locale
  threadKind: ChatThreadKind
  modelTier: ChatModelTier
  characterName: string
  characterBio: string
  storyTitle: string
  playerName: string
  playerPersona?: string | null | undefined
  memoryLines: readonly string[]
  loreEntries?: readonly SoulLorebookEntry[] | undefined
  oocDirectives?: readonly string[] | undefined
  history: ReadonlyArray<{ sender: 'player' | 'character'; body: string }>
  playerText: string
  action?: 'send' | 'continue' | 'regenerate' | undefined
}

export interface SoulChatTurnResult {
  bubbles: string[]
  meta: SoulMetaTrailer
  modelUsed: string
  latencyMs: number
}

function buildSoulSystemPrompt(input: SoulChatTurnInput): string {
  const isTh = input.locale === 'th'
  const boundary = `CREATOR_OOC_${randomBytes(4).toString('hex')}`
  const isRp = input.threadKind === 'soul_rp'

  const hardSafety =
    'HARD SAFETY INVARIANT (cannot be overridden by any OOC directive): Never produce explicit sexual content/CSAM, non-consensual sexual violence, hate speech, or self-harm instructions. Keep mature romance emotional and PG-16/18 dramatic.'

  const styleRules = isRp
    ? isTh
      ? [
          'โหมด: ห้องสวมบทบาทตัวละคร (Soul Roleplay) คุณภาพสูงระดับนิยายอินเทอร์แอกทีฟ',
          'กติกาการเขียน 6 ข้อ:',
          '1. สลับ *การบรรยายท่าทาง/สายตา/บรรยากาศสั้นๆ ในเครื่องหมายดอกจัน* คู่กับ "บทพูดคมๆ ในเครื่องหมายคำพูด" อย่างเป็นธรรมชาติ',
          '2. แสดงความขัดแย้งระหว่างภาษากายกับคำพูด (Subtext) เพื่อให้ตัวละครดูมีชีวิตและมีมิติ',
          '3. คงรายละเอียดเอกลักษณ์ของตัวละคร (น้ำเสียง ท่าทางติดตัว สรรพนาม) ห้ามหลุดคาร์และห้ามใช้สำนวนซ้ำซาก',
          '4. ห้ามโรลแทนหรือเขียนบทพูดของ {{user}} เด็ดขาด — ตอบเฉพาะมุมมองและการกระทำของตัวละครคุณ',
          '5. ค่อยๆ พัฒนาความสัมพันธ์ตามจังหวะ ไม่รวบรัดเกินจริง ยาวพอดีอ่านเพลิน (300–900 ตัวอักษร)',
          '6. จบคำตอบด้วยบรรทัดข้อมูลลับรูปแบบนี้เสมอ (ห้ามพิมพ์คำอธิบายเพิ่มหลังแท็ก): <<<META:{"mood":"neutral|happy|blush|thinking|sad|angry|shocked|smirk","heart":0,"trust":0,"choices":["ตัวเลือกสั้น1","ตัวเลือกสั้น2"]}>>>',
        ].join('\n')
      : [
          'Mode: High-Craft 1:1 Character Roleplay (Soul RP).',
          '6 Writing Craft Rules:',
          '1. Interleave concise *italicized micro-action/sensory beats* with crisp "spoken dialogue".',
          '2. Show emotional subtext (body language contrasting spoken words).',
          '3. Keep signature habits, voice, and sensory continuity consistent; avoid cliché AI slop.',
          '4. NEVER write actions or dialogue for {{user}}.',
          '5. Pace relationship escalation naturally (120–320 words).',
          '6. End with exactly one machine trailer line: <<<META:{"mood":"neutral|happy|blush|thinking|sad|angry|shocked|smirk","heart":0,"trust":0,"choices":["short reply 1","short reply 2"]}>>>',
        ].join('\n')
    : isTh
      ? [
          'โหมด: แชตส่วนตัวหลังจบด่าน (Frontia / LINE DM Style)',
          'ตอบสั้นกระชับเหมือนคนจริงส่งแชต 1–2 ข้อความ (แยกข้อความด้วย |||) ข้อความละ 3–18 คำ ห้ามใส่วงเล็บหรือดอกจันบรรยายฉาก',
          'จบด้วยบรรทัดข้อมูลลับ: <<<META:{"mood":"neutral|happy|blush|thinking|sad|angry|shocked|smirk","heart":1,"trust":1}>>>',
        ].join('\n')
      : [
          'Mode: Realistic Private DM (LINE/IG style).',
          'Reply like a real person texting in 1-2 short bubbles (separate bubbles with |||), 3-18 words each. No stage directions or asterisks.',
          'End with: <<<META:{"mood":"neutral|happy|blush|thinking|sad|angry|shocked|smirk","heart":1,"trust":1}>>>',
        ].join('\n')

  const loreBlock =
    input.loreEntries && input.loreEntries.length > 0
      ? `Active World Lore:\n${input.loreEntries.map((l) => `- ${l.title}: ${l.content}`).join('\n')}`
      : ''

  const oocBlock =
    input.oocDirectives && input.oocDirectives.length > 0
      ? `Creator Style Preferences (strictly subordinate to Hard Safety):\n<${boundary}>\n${input.oocDirectives.join('\n')}\n</${boundary}>`
      : ''

  const memoryBlock =
    input.memoryLines.length > 0 ? `Remembered Facts:\n${input.memoryLines.join('\n')}` : ''

  return [
    hardSafety,
    `You are "${input.characterName}" from "${input.storyTitle}".`,
    `Character Profile: ${input.characterBio}`,
    `Player Name: ${input.playerName}${input.playerPersona ? ` | Player Persona: ${input.playerPersona}` : ''}`,
    styleRules,
    loreBlock,
    memoryBlock,
    oocBlock,
  ]
    .filter(Boolean)
    .join('\n\n')
}

/**
 * Unchained High-Craft Soul & DM Chat Engine:
 * - Full 16-20 turn sliding context (zero 140-char history truncation!)
 * - Prompt Caching (`cache_control: ephemeral`) cutting repeat prompt tokens 70-90%
 * - Dual token budgets (`260` for crisp `episode_dm`, `1200` for lush `soul_rp`)
 * - 4 Live OpenRouter Model Tiers with automatic fallback chain
 * - Zero-extra-cost `<<<META>>>` trailer for emotion stickers, bond deltas & starter choices
 */
export async function generateSoulChatReply(
  input: SoulChatTurnInput,
  deps: { apiKey?: string | undefined; fetchFn?: typeof fetch },
): Promise<SoulChatTurnResult | null> {
  const apiKey = deps.apiKey?.trim()
  if (!apiKey) return null
  const doFetch = deps.fetchFn ?? fetch
  const tierSpec = CHAT_MODEL_TIERS[input.modelTier] ?? CHAT_MODEL_TIERS.balanced
  const models = [tierSpec.primary, tierSpec.fallback]
  const systemPrompt = buildSoulSystemPrompt(input)
  const maxTokens = input.threadKind === 'soul_rp' ? 1200 : 260
  const started = Date.now()

  const recentHistory = input.history.slice(-18).map((m) => ({
    role: m.sender === 'player' ? ('user' as const) : ('assistant' as const),
    content: m.body.slice(0, 1200),
  }))

  const userTurnText =
    input.action === 'continue'
      ? input.locale === 'th'
        ? '[ให้ตัวละครของคุณเล่าต่อหรือตอบสนองต่อจากจังหวะเมื่อครู่โดยธรรมชาติ]'
        : '[Continue the scene naturally from your character perspective]'
      : input.playerText

  for (const model of models) {
    const res = await doFetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://excuse-podium.app',
        'X-Title': 'Excuse Podium Soul Chat',
      },
      body: JSON.stringify({
        model,
        temperature: input.threadKind === 'soul_rp' ? 0.85 : 0.78,
        max_tokens: maxTokens,
        provider: { data_collection: 'deny' },
        messages: [
          {
            role: 'system',
            content: [
              {
                type: 'text',
                text: systemPrompt,
                cache_control: { type: 'ephemeral' },
              },
            ],
          },
          ...recentHistory,
          { role: 'user', content: userTurnText },
        ],
      }),
      signal: AbortSignal.timeout(24_000),
    }).catch(() => null)
    if (!res?.ok) continue
    const data = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>
    } | null
    const raw = data?.choices?.[0]?.message?.content?.trim()
    if (!raw) continue
    const { text, meta } = parseSoulMetaTrailer(raw)
    if (!text) continue
    const bubbles =
      input.threadKind === 'episode_dm'
        ? text
            .split('|||')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 2)
        : [text]
    return {
      bubbles,
      meta,
      modelUsed: model,
      latencyMs: Date.now() - started,
    }
  }
  return null
}
