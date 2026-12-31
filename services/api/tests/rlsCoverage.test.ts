import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const MIGRATIONS_DIR = resolve(import.meta.dirname, '../../../migrations')

/**
 * Tables intentionally exempt from PostgreSQL FORCE ROW LEVEL SECURITY:
 * - Global public catalogs / read-only counters / public community boards
 * - Better Auth core tables (managed by Better Auth outside app GUC transactions)
 * - Schema migration bookkeeping
 *
 * Adding any new user-owned or tenant-scoped table MUST enable + force RLS in its migration;
 * adding a truly public/global table requires an explicit entry here with rationale.
 */
const EXEMPT_NON_TENANT_TABLES = new Set([
  'promo_codes', // Global promo catalog checked before user redemption
  'episodes', // Public & shared custom episode catalog (visibility enforced at query boundary)
  'episode_remixers', // Public remix attribution log
  'story_plays', // Public aggregate play & turn counters per story slug
  'story_remixers', // Public remix count per story slug
  'story_listings', // Publicly browsable story directory + review moderation state
  'story_reports', // Anonymous/keyed abuse reports (never queried by end-users)
  'creators', // Public creator profiles (bio, handle, avatar)
  'creator_followers', // Public follower counts / follow graph
  'story_hearts', // Public heart counts per story
  'pen_name_followers', // Public pen-name follower counts
  'catalog_hearts', // Public catalog story hearts
  'story_challenges', // Public daily/story challenges
  'story_challenge_replies', // Public community challenge replies
  'claimed_free_grants', // Global anti-resignup fingerprint ledger (never user-readable)
  'story_metrics', // Public pre-computed story engagement counters & feed scores (no user_id)
  'outbox_events', // Internal transactional outbox relay table (service-only)
  'vision_dna_cache', // Content-addressed SHA-256 visual style analysis cache (no user_id / PII)
])

describe('PostgreSQL Row-Level Security (RLS) migration coverage', () => {
  it('enforces ENABLE + FORCE RLS on every non-exempt table across all migrations', () => {
    const files = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort()
    const combinedSql = files.map((f) => readFileSync(join(MIGRATIONS_DIR, f), 'utf8')).join('\n')

    const createdTables = new Set<string>()
    for (const match of combinedSql.matchAll(
      /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?public"?\.)?"?([a-zA-Z0-9_]+)"?/gi,
    )) {
      const name = match[1]?.toLowerCase()
      if (name) createdTables.add(name)
    }

    const rlsEnabled = new Set<string>()
    for (const match of combinedSql.matchAll(
      /ALTER\s+TABLE\s+(?:"?public"?\.)?"?([a-zA-Z0-9_]+)"?\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi,
    )) {
      const name = match[1]?.toLowerCase()
      if (name) rlsEnabled.add(name)
    }

    const rlsForced = new Set<string>()
    for (const match of combinedSql.matchAll(
      /ALTER\s+TABLE\s+(?:"?public"?\.)?"?([a-zA-Z0-9_]+)"?\s+FORCE\s+ROW\s+LEVEL\s+SECURITY/gi,
    )) {
      const name = match[1]?.toLowerCase()
      if (name) rlsForced.add(name)
    }

    expect(createdTables.size).toBeGreaterThanOrEqual(20)

    const unprotected: string[] = []
    for (const table of [...createdTables].sort()) {
      if (EXEMPT_NON_TENANT_TABLES.has(table)) continue
      if (!rlsEnabled.has(table) || !rlsForced.has(table)) {
        unprotected.push(
          `${table} (enable=${rlsEnabled.has(table)}, force=${rlsForced.has(table)})`,
        )
      }
    }

    expect(unprotected).toEqual([])
  })
})
