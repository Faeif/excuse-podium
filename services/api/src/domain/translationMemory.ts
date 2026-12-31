import { createHash } from 'node:crypto'
import { resolveFallbackChain } from '@ep/contracts'
import type { Pool } from 'pg'

export interface TranslationMemoryEntry {
  text: string
  createdAtMs: number
  hits: number
}

export interface PublishedStoryTranslation {
  storyId: string
  locale: string
  title: string
  tagline: string
  payload: Record<string, unknown>
}

export interface DeltaHashResult {
  changedIds: string[]
  unchangedIds: string[]
  nextHashes: Record<string, string>
}

const DEFAULT_TM_MAX_ENTRIES = 2_000
const STORY_OVERLAY_TTL_MS = 60_000
const STORY_OVERLAY_TIMEOUT_MS = 600

/** Computes a stable SHA-256 content hash for delta retranslation (only changed nodes re-translate). */
export function hashTranslatableSource(text: string): string {
  return createHash('sha256')
    .update(text.normalize('NFC').trim(), 'utf8')
    .digest('hex')
    .slice(0, 24)
}

/**
 * Compares previous per-node/per-field source hashes against current sources so editing 1 scene
 * never pays to re-translate an entire 55-node saga.
 */
export function computeDeltaNodes(
  previousHashes: Readonly<Record<string, string>>,
  currentSources: Readonly<Record<string, string>>,
): DeltaHashResult {
  const changedIds: string[] = []
  const unchangedIds: string[] = []
  const nextHashes: Record<string, string> = {}

  for (const [id, text] of Object.entries(currentSources)) {
    const hash = hashTranslatableSource(text)
    nextHashes[id] = hash
    if (previousHashes[id] === hash) unchangedIds.push(id)
    else changedIds.push(id)
  }
  return { changedIds, unchangedIds, nextHashes }
}

export function translationMemoryKey(
  sourceLocale: string,
  targetLocale: string,
  sourceText: string,
): string {
  const normalized = sourceText.normalize('NFC').trim()
  return createHash('sha256')
    .update(`${sourceLocale.toLowerCase()}\0${targetLocale.toLowerCase()}\0${normalized}`, 'utf8')
    .digest('hex')
}

/**
 * Global Content-Addressed Translation Memory with singleflight coalescing & bounded LRU eviction.
 * Translating a repeated phrase once makes reads 2..N free ($0) and prevents thundering-herd LLM calls.
 */
export function createTranslationMemory(maxEntries = DEFAULT_TM_MAX_ENTRIES) {
  const cache = new Map<string, TranslationMemoryEntry>()
  const inFlight = new Map<string, Promise<string>>()
  let hits = 0
  let misses = 0
  let coalesced = 0

  return {
    get(sourceLocale: string, targetLocale: string, sourceText: string): string | null {
      const key = translationMemoryKey(sourceLocale, targetLocale, sourceText)
      const hit = cache.get(key)
      if (!hit) return null
      hit.hits += 1
      hits += 1
      cache.delete(key)
      cache.set(key, hit)
      return hit.text
    },

    set(sourceLocale: string, targetLocale: string, sourceText: string, translated: string): void {
      const clean = translated.normalize('NFC').trim()
      if (!clean) return
      const key = translationMemoryKey(sourceLocale, targetLocale, sourceText)
      if (cache.size >= maxEntries && !cache.has(key)) {
        const oldest = cache.keys().next().value
        if (oldest) cache.delete(oldest)
      }
      cache.delete(key)
      cache.set(key, { text: clean, createdAtMs: Date.now(), hits: 0 })
    },

    async getOrTranslate(
      sourceLocale: string,
      targetLocale: string,
      sourceText: string,
      translateFn: () => Promise<string>,
    ): Promise<{ text: string; source: 'cache' | 'coalesced' | 'generated' }> {
      const key = translationMemoryKey(sourceLocale, targetLocale, sourceText)
      const existing = cache.get(key)
      if (existing) {
        existing.hits += 1
        hits += 1
        cache.delete(key)
        cache.set(key, existing)
        return { text: existing.text, source: 'cache' }
      }

      const pending = inFlight.get(key)
      if (pending) {
        coalesced += 1
        return { text: await pending, source: 'coalesced' }
      }

      misses += 1
      const promise = translateFn()
        .then((raw) => {
          const clean = raw.normalize('NFC').trim()
          if (clean) this.set(sourceLocale, targetLocale, sourceText, clean)
          return clean || sourceText
        })
        .finally(() => {
          inFlight.delete(key)
        })
      inFlight.set(key, promise)
      return { text: await promise, source: 'generated' }
    },

    stats() {
      return { size: cache.size, maxEntries, hits, misses, coalesced, inFlight: inFlight.size }
    },
  }
}

export type TranslationMemory = ReturnType<typeof createTranslationMemory>

const overlayCache = new Map<
  string,
  { expiresAt: number; value: PublishedStoryTranslation | null }
>()

/**
 * Loads the best published `story_translations` row following the canonical fallback chain
 * (e.g. `zh-TW -> zh -> en -> th`), cached briefly in-memory with a strict timeout guard.
 */
export async function loadPublishedStoryTranslation(
  pool: Pool | undefined,
  storyId: string,
  targetLocale: string,
): Promise<PublishedStoryTranslation | null> {
  if (!pool) return null
  const chain = resolveFallbackChain(targetLocale)
  const cacheKey = `${storyId}\0${chain.join(',')}`
  const cached = overlayCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return cached.value

  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('story_translation timeout')),
      STORY_OVERLAY_TIMEOUT_MS,
    )
  })
  try {
    const res = await Promise.race([
      pool.query<{
        story_id: string
        locale: string
        title: string
        tagline: string
        payload: Record<string, unknown> | null
      }>(
        `SELECT story_id, locale, title, tagline, payload
         FROM story_translations
         WHERE story_id = $1 AND status = 'published' AND locale = ANY($2::text[])`,
        [storyId, chain],
      ),
      timeout,
    ])

    let chosen: PublishedStoryTranslation | null = null
    for (const loc of chain) {
      const row = res.rows.find((r) => r.locale.toLowerCase() === loc.toLowerCase())
      if (row) {
        chosen = {
          storyId: row.story_id,
          locale: row.locale,
          title: row.title,
          tagline: row.tagline,
          payload: row.payload && typeof row.payload === 'object' ? row.payload : {},
        }
        break
      }
    }

    if (overlayCache.size > 500) overlayCache.clear()
    overlayCache.set(cacheKey, { expiresAt: Date.now() + STORY_OVERLAY_TTL_MS, value: chosen })
    return chosen
  } catch {
    overlayCache.set(cacheKey, { expiresAt: Date.now() + 10_000, value: null })
    return null
  } finally {
    clearTimeout(timer)
  }
}

export function clearStoryTranslationCache(storyId?: string): void {
  if (!storyId) {
    overlayCache.clear()
    return
  }
  const prefix = `${storyId}\0`
  for (const key of overlayCache.keys()) {
    if (key.startsWith(prefix)) overlayCache.delete(key)
  }
}
