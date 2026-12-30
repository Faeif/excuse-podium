/**
 * 4-Tier Hybrid Memory Engine (Mem0 + Zep + Ebbinghaus Decay + Hiyam Private/Shared Scoping).
 *
 * Design principles:
 * - Generous Storage (up to 500 active memories/thread in Postgres) vs Strict Prompt Budget (Top-K <= ~900 chars).
 * - Zero external dependencies: uses built-in V8 `Intl.Segmenter('th', { granularity: 'word' })` + char trigrams
 *   so Thai (spaceless), English, and mixed-script retrieval runs in < 2ms.
 * - Score(m, q) = 0.45 * Relevance + 0.30 * Salience(importance, accessCount) + 0.25 * EbbinghausRecency(age, importance).
 */

export type MemoryKind = 'memory' | 'pin' | 'semantic' | 'episodic' | 'auto'
export type MemoryVisibility = 'private' | 'shared'

export interface StoredMemory {
  id: string
  characterId: string
  kind: MemoryKind
  content: string
  importance: number
  visibility: MemoryVisibility
  accessCount: number
  lastAccessedAt: Date
  createdAt: Date
  supersededBy?: string | null
}

export interface RankedMemoryResult {
  pinned: StoredMemory[]
  ranked: StoredMemory[]
  selectedIds: string[]
}

export const MAX_ACTIVE_MEMORIES_PER_THREAD = 500
export const MAX_PINNED_IN_PROMPT = 5
export const MAX_RANKED_IN_PROMPT = 10
export const ROLLING_SUMMARY_INTERVAL = 16

const DAY_MS = 24 * 60 * 60_000
const thaiSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('th', { granularity: 'word' })
    : null

/** Normalize and segment mixed Thai/English text into meaningful tokens + character trigrams. */
export function tokenizeText(raw: string): Set<string> {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const tokens = new Set<string>()
  if (!cleaned) return tokens

  if (thaiSegmenter) {
    for (const seg of thaiSegmenter.segment(cleaned)) {
      if (!seg.isWordLike) continue
      const word = seg.segment.trim()
      if (word.length >= 2) tokens.add(word)
    }
  } else {
    for (const word of cleaned.split(' ')) {
      if (word.length >= 2) tokens.add(word)
    }
  }

  // Add character trigrams for robust Thai/typo substring recall.
  const compact = cleaned.replace(/\s+/g, '')
  if (compact.length >= 3) {
    const cap = Math.min(compact.length - 2, 180)
    for (let i = 0; i < cap; i++) {
      tokens.add(compact.slice(i, i + 3))
    }
  }
  return tokens
}

/** Symmetric Dice/overlap similarity in [0, 1] between two token sets. */
export function tokenSimilarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let hits = 0
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a]
  for (const tok of smaller) {
    if (larger.has(tok)) hits += 1
  }
  return (2 * hits) / (a.size + b.size)
}

/** Query-oriented recall score in [0, 1]: how well memory `m` matches query `q`. */
export function computeRelevance(queryTokens: ReadonlySet<string>, memoryContent: string): number {
  if (queryTokens.size === 0) return 0
  const memTokens = tokenizeText(memoryContent)
  if (memTokens.size === 0) return 0
  let hits = 0
  for (const tok of queryTokens) {
    if (memTokens.has(tok)) hits += 1
  }
  const recall = hits / Math.min(queryTokens.size, 14)
  const dice = tokenSimilarity(queryTokens, memTokens)
  return Math.min(1, recall * 0.65 + dice * 0.35)
}

/** Salience in [0, 1]: importance (1..5) reinforced logarithmically by access count. */
export function computeSalience(importance: number, accessCount: number): number {
  const imp = Math.max(1, Math.min(5, importance))
  const base = imp / 5
  const boost = Math.min(1.5, 1 + 0.12 * Math.log1p(Math.max(0, accessCount)))
  return Math.min(1, (base * boost) / 1.2)
}

/**
 * Ebbinghaus forgetting curve scaled by importance^2:
 * - importance 1 (trivial): half-life ~2 days
 * - importance 3 (preference/trait): half-life ~19 days
 * - importance 5 (secret/promise/milestone): half-life ~52 days
 */
export function computeEbbinghausRecency(
  lastAccessedAt: Date,
  importance: number,
  now = new Date(),
): number {
  const imp = Math.max(1, Math.min(5, importance))
  const ageDays = Math.max(0, (now.getTime() - lastAccessedAt.getTime()) / DAY_MS)
  const tau = 3 * imp * imp
  return Math.exp(-ageDays / tau)
}

/**
 * Filters memories by channel visibility scope (Hiyam OFF-CAMERA / ON-CAMERA bridge)
 * and ranks candidates with Hybrid Score = 0.45*Relevance + 0.30*Salience + 0.25*Recency.
 */
export function rankMemoriesForPrompt(
  candidates: readonly StoredMemory[],
  opts: {
    query: string
    channel: 'dm' | 'scene'
    activeCharacterId: string
    allowGossipPrivate?: boolean
    now?: Date
    maxPinned?: number
    maxRanked?: number
  },
): RankedMemoryResult {
  const now = opts.now ?? new Date()
  const maxPinned = opts.maxPinned ?? MAX_PINNED_IN_PROMPT
  const maxRanked = opts.maxRanked ?? MAX_RANKED_IN_PROMPT
  const queryTokens = tokenizeText(opts.query)

  const visible = candidates.filter((m) => {
    if (m.supersededBy) return false
    if (opts.channel === 'dm') {
      // In private DM with character A: A knows shared scene memories + their own private DM memories.
      return (
        m.visibility === 'shared' ||
        m.characterId === opts.activeCharacterId ||
        m.characterId === 'lead'
      )
    }
    // In group scene: everyone knows shared memories; the addressed character (or gossip-risk cast) also bridges private DM memories.
    if (m.visibility === 'shared') return true
    if (opts.allowGossipPrivate) return true
    return m.characterId === opts.activeCharacterId || m.characterId === 'lead'
  })

  const pinned = visible
    .filter((m) => m.kind === 'pin')
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, maxPinned)
  const pinnedIds = new Set(pinned.map((m) => m.id))

  const scored = visible
    .filter((m) => !pinnedIds.has(m.id))
    .map((m) => {
      const rel = computeRelevance(queryTokens, m.content)
      const sal = computeSalience(m.importance, m.accessCount)
      const rec = computeEbbinghausRecency(m.lastAccessedAt, m.importance, now)
      const score = 0.45 * rel + 0.3 * sal + 0.25 * rec
      return { memory: m, score }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxRanked)
    .map((entry) => entry.memory)

  return {
    pinned,
    ranked: scored,
    selectedIds: [...pinned.map((m) => m.id), ...scored.map((m) => m.id)],
  }
}

/** Detects whether a candidate auto-extracted fact duplicates or supersedes an existing memory. */
export function classifyNewMemory(
  content: string,
  existing: readonly StoredMemory[],
): { action: 'skip' } | { action: 'add' } | { action: 'supersede'; targetId: string } {
  const trimmed = content.trim()
  if (trimmed.length < 4) return { action: 'skip' }
  const norm = trimmed.toLowerCase().replace(/\s+/g, ' ')
  const newTokens = tokenizeText(trimmed)

  let bestSupersede: { id: string; sim: number } | null = null
  for (const item of existing) {
    if (item.supersededBy) continue
    const oldNorm = item.content.trim().toLowerCase().replace(/\s+/g, ' ')
    if (oldNorm === norm) return { action: 'skip' }
    const sim = tokenSimilarity(newTokens, tokenizeText(item.content))
    if (sim >= 0.78) return { action: 'skip' }
    // Moderate overlap with an existing non-pinned semantic/auto fact suggests an update (Mem0 supersede).
    if (sim >= 0.48 && item.kind !== 'pin') {
      if (!bestSupersede || sim > bestSupersede.sim) {
        bestSupersede = { id: item.id, sim }
      }
    }
  }
  if (bestSupersede) return { action: 'supersede', targetId: bestSupersede.id }
  return { action: 'add' }
}

/** Infers importance (1..5) heuristically when LLM does not supply an explicit score. */
export function inferImportance(content: string): number {
  const lower = content.toLowerCase()
  if (
    /สัญญา|ความลับ|รัก|แฟน|ห้าม|ชื่อ|เกลียด|กลัว|secret|promise|love|hate|name|never|always/.test(lower)
  ) {
    return 5
  }
  if (/ชอบ|ไม่ชอบ|งาน|เรียน|บ้าน|หอ|เพื่อน|like|prefer|work|study|friend|allergic/.test(lower)) {
    return 4
  }
  return 3
}

/** Formats the strict token-budgeted memory block injected into the AI chat prompt. */
export function formatMemoryPrefixLines(opts: {
  playerPersona?: string | null
  summary?: string | null
  pinned: readonly StoredMemory[]
  ranked: readonly StoredMemory[]
  maxChars?: number
}): Array<{ from: 'them'; text: string }> {
  const maxChars = opts.maxChars ?? 1200
  const lines: Array<{ from: 'them'; text: string }> = []
  let used = 0

  const push = (tag: string, body: string) => {
    const clean = body.trim().slice(0, 180)
    if (!clean) return
    const text = `[${tag}] ${clean}`
    if (used + text.length > maxChars) return
    lines.push({ from: 'them', text })
    used += text.length
  }

  if (opts.playerPersona) push('Player Persona', opts.playerPersona)
  if (opts.summary) push('Story So Far', opts.summary)
  for (const m of opts.pinned) push('Pinned Memory', m.content)
  for (const m of opts.ranked) {
    const label = m.visibility === 'shared' ? 'Shared Memory' : 'Private Memory'
    push(label, m.content)
  }
  return lines
}

/** Deterministic lightweight rolling summary compressor (zero extra LLM cost fallback). */
export function buildCompactSummary(
  previousSummary: string | null | undefined,
  recentExchanges: readonly { sender: string; body: string }[],
  maxChars = 320,
): string {
  const highlights = recentExchanges
    .filter((m) => m.body.trim().length > 8)
    .slice(-6)
    .map((m) => `${m.sender === 'player' ? 'Player' : m.sender}: ${m.body.trim().slice(0, 60)}`)
  const merged = [previousSummary?.trim(), highlights.join(' | ')].filter(Boolean).join(' -> ')
  if (merged.length <= maxChars) return merged
  return `…${merged.slice(-(maxChars - 1))}`
}
