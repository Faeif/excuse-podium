import { randomUUID } from 'node:crypto'
import {
  CreatedStory,
  evaluateProductionQuality,
  playTest,
  quoteBuildCoins,
  StoryBuildJobRequest,
  type StoryBuildJobSnapshot,
} from '@ep/contracts'
import { blankStory } from '@ep/contracts/story-edit'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Pool } from 'pg'
import { z } from 'zod'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import type { AiGatewayLogger } from '../domain/aiGateway.ts'
import { type CatalogAssetBucket, searchAssetCatalog } from '../domain/assetCatalog.ts'
import type { WalletStore } from '../domain/billing.ts'
import { MAX_IMAGE_UPLOAD_BYTES, processUploadedImage } from '../domain/imageProcessor.ts'
import type { Workshop } from '../domain/making.ts'
import { createBuildJobId, runStoryBuildPipeline } from '../domain/storyBuildEngine.ts'
import { analyzeReferenceImage } from '../domain/visionDna.ts'
import { type ApiEnv, chatKey } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import { addStory } from './createdStories.ts'

const HOUR_MS = 60 * 60_000

export interface BuildJobRouteDeps {
  env: ApiEnv
  pool?: Pool | undefined
  files?: FileStore | undefined
  walletStore?: Pick<WalletStore, 'holdAiCoins' | 'settleAiCoins' | 'getOrInitWallet'> | undefined
  workshop?: Workshop | undefined
  getAuthUserId?: ((req: Request) => Promise<string | null>) | undefined
  rateLimiter?: RateLimiterStore | undefined
  fetchFn?: typeof fetch
  logger?: AiGatewayLogger | undefined
}

export function registerBuildJobRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: BuildJobRouteDeps,
): void {
  const { env, pool, files, walletStore, workshop, getAuthUserId, fetchFn = fetch, logger } = deps
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()

  // 1. Free Curated Asset Catalog Browser (535+ tagged built-in backdrops, characters, BGM, SFX, 3D stages)
  app.get('/api/create/assets/catalog', (c) => {
    const bucket = c.req.query('bucket') as CatalogAssetBucket | undefined
    const style = c.req.query('style') ?? undefined
    const mood = c.req.query('mood') ?? undefined
    const timeOfDay = c.req.query('timeOfDay') ?? undefined
    const query = c.req.query('q') ?? undefined
    const limit = Number(c.req.query('limit') ?? '48')
    const items = searchAssetCatalog({
      bucket,
      style,
      mood,
      timeOfDay,
      query,
      limit: Number.isFinite(limit) ? limit : 48,
    })
    return c.json({ items, total: items.length })
  })

  // 2. Upload Reference Image + Vision-to-VisualDNA Extraction (EXIF-stripped + SHA-256 cached)
  const limitImage = bodyLimit({
    maxSize: MAX_IMAGE_UPLOAD_BYTES + 64 * 1024,
    onError: () => {
      throw new AppError(413, 'BAD_REQUEST')
    },
  })
  app.post('/api/create/analyze-reference', limitImage, async (c) => {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    await enforceLimit(rateLimiter, 'vision-dna', user, 30, HOUR_MS)

    const raw = new Uint8Array(await c.req.arrayBuffer())
    let processed: Awaited<ReturnType<typeof processUploadedImage>>
    try {
      processed = await processUploadedImage(raw, 'story-ref')
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }

    const analysis = await analyzeReferenceImage({
      bytes: processed.buffer,
      sha256: processed.sha256,
      apiKey: chatKey(env),
      pool,
      fetchFn,
    })
    if (analysis.safetyVerdict === 'blocked') {
      throw new AppError(422, 'BAD_REQUEST')
    }

    const assetId = `cas.story-ref.${processed.sha256.slice(0, 32)}`
    if (pool && files) {
      const storageKey = `cas/${processed.sha256}.webp`
      await files.save(storageKey, new Uint8Array(processed.buffer)).catch(() => undefined)
      await withUserScope(pool, user, (db) =>
        db.query(
          `INSERT INTO creator_assets (id, author_id, kind, sha256, bytes, meta)
           VALUES ($1, $2, 'story-ref', $3, $4, $5::jsonb)
           ON CONFLICT (id) DO NOTHING`,
          [
            assetId,
            user,
            processed.sha256,
            processed.bytes,
            JSON.stringify({
              width: processed.width,
              height: processed.height,
              blurDataUrl: processed.blurDataUrl,
            }),
          ],
        ),
      ).catch(() => undefined)
    }

    return c.json({
      assetId,
      url: `/api/assets/${assetId}`,
      sha256: processed.sha256,
      width: processed.width,
      height: processed.height,
      visualDna: analysis.visualDna,
      safetyVerdict: analysis.safetyVerdict,
      cached: analysis.cached,
    })
  })

  const STALE_JOB_MINUTES = 4

  // Automatically refund and fail any orphaned job stuck >4 minutes (e.g. Cloud Run instance rollover)
  async function reapStaleJobs(user: string): Promise<void> {
    if (!pool) return
    const { rows } = await withUserScope(pool, user, (db) =>
      db.query<{ id: string; coin_hold_key: string | null }>(
        `UPDATE story_build_jobs
         SET status='failed', error_code='TIMED_OUT_REFUNDED', settled_coins=0, updated_at=now()
         WHERE author_id=$1
           AND status IN ('queued', 'running')
           AND updated_at < now() - ($2 * interval '1 minute')
         RETURNING id, coin_hold_key`,
        [user, STALE_JOB_MINUTES],
      ),
    ).catch(() => ({ rows: [] as Array<{ id: string; coin_hold_key: string | null }> }))
    for (const stale of rows) {
      if (stale.coin_hold_key && walletStore) {
        await walletStore.settleAiCoins(user, stale.coin_hold_key, 0).catch(() => undefined)
      }
    }
  }

  // 3. Create Fixed-Price Autonomous Build Job (returns 202 queued; execution runs unthrottled on /stream SSE)
  app.post('/api/create/build-jobs', async (c) => {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    await enforceLimit(rateLimiter, 'build-jobs', user, 15, HOUR_MS)
    await reapStaleJobs(user)

    const parsed = StoryBuildJobRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const req = parsed.data
    const quotedCoins = quoteBuildCoins(req)

    // Idempotency replay check
    const prior = await withUserScope(pool, user, (db) =>
      db.query<Record<string, unknown>>(
        'SELECT * FROM story_build_jobs WHERE author_id=$1 AND idempotency_key=$2',
        [user, req.idempotencyKey],
      ),
    )
    if (prior.rows[0]) {
      return c.json(rowToSnapshot(prior.rows[0]), 200)
    }

    // Create target draft story if not provided
    let targetStoryId = req.storyId
    if (!targetStoryId) {
      const initial = blankStory(req.locale, {
        scene: req.locale === 'th' ? 'ฉากเปิด' : 'Opening Scene',
        lead: req.locale === 'th' ? 'ตัวละครหลัก' : 'Lead Character',
        meter: req.locale === 'th' ? 'ความผูกพัน' : 'Bond',
      })
      const created = await withUserScope(pool, user, (db) =>
        addStory(db, user, randomUUID(), initial, null),
      )
      targetStoryId = created.id
    }

    // Hold fixed coin package upfront (100% refunded automatically if build fails)
    const coinHoldKey = quotedCoins > 0 ? `build-job:${randomUUID()}` : null
    if (quotedCoins > 0 && coinHoldKey && walletStore) {
      const held = await walletStore.holdAiCoins(user, coinHoldKey, quotedCoins)
      if (held < quotedCoins) {
        if (held > 0) await walletStore.settleAiCoins(user, coinHoldKey, 0)
        return c.json({ error: 'INSUFFICIENT_COINS', required: quotedCoins, available: held }, 402)
      }
    }

    const jobId = createBuildJobId()
    const inserted = await withUserScope(pool, user, (db) =>
      db.query<Record<string, unknown>>(
        `INSERT INTO story_build_jobs (
           id, story_id, author_id, idempotency_key, mode, package_id,
           status, stage, quoted_coins, settled_coins, coin_hold_key, progress_json, checkpoint_json
         ) VALUES ($1,$2,$3,$4,$5,$6,'queued','outline',$7,0,$8,'[]'::jsonb,$9::jsonb)
         RETURNING *`,
        [
          jobId,
          targetStoryId,
          user,
          req.idempotencyKey,
          req.mode,
          req.packageId,
          quotedCoins,
          coinHoldKey,
          JSON.stringify({ request: req }),
        ],
      ),
    )

    const jobRow = inserted.rows[0]
    if (!jobRow) throw new AppError(500, 'INTERNAL_ERROR')
    return c.json(rowToSnapshot(jobRow), 202)
  })

  // 3b. List Active & Recent Build Jobs for the Logged-In Creator (never lose track of a build!)
  app.get('/api/create/build-jobs', async (c) => {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    await reapStaleJobs(user)

    const storyIdParam = c.req.query('storyId')
    const storyFilter = storyIdParam ? z.uuid().safeParse(storyIdParam) : null
    const { rows } = await withUserScope(pool, user, (db) =>
      storyFilter?.success
        ? db.query<Record<string, unknown>>(
            `SELECT * FROM story_build_jobs
             WHERE author_id=$1 AND story_id=$2
             ORDER BY created_at DESC LIMIT 10`,
            [user, storyFilter.data],
          )
        : db.query<Record<string, unknown>>(
            `SELECT * FROM story_build_jobs
             WHERE author_id=$1
             ORDER BY created_at DESC LIMIT 12`,
            [user],
          ),
    )
    return c.json({ jobs: rows.map(rowToSnapshot) })
  })

  // 4. Poll Live Progress of a Build Job
  app.get('/api/create/build-jobs/:jobId', async (c) => {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const jobId = z.uuid().safeParse(c.req.param('jobId'))
    if (!jobId.success) throw new AppError(400, 'BAD_REQUEST')
    await reapStaleJobs(user)

    const { rows } = await withUserScope(pool, user, (db) =>
      db.query<Record<string, unknown>>(
        'SELECT * FROM story_build_jobs WHERE id=$1 AND author_id=$2',
        [jobId.data, user],
      ),
    )
    if (!rows[0]) throw new AppError(404, 'NOT_FOUND')
    return c.json(rowToSnapshot(rows[0]))
  })

  // 4b. Live SSE Execution & Progress Stream (holds HTTP request open so Cloud Run keeps 100% unthrottled CPU!)
  app.get('/api/create/build-jobs/:jobId/stream', async (c) => {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const jobId = z.uuid().safeParse(c.req.param('jobId'))
    if (!jobId.success) throw new AppError(400, 'BAD_REQUEST')
    await reapStaleJobs(user)

    // Verify ownership first
    const check = await withUserScope(pool, user, (db) =>
      db.query<Record<string, unknown>>(
        'SELECT * FROM story_build_jobs WHERE id=$1 AND author_id=$2',
        [jobId.data, user],
      ),
    )
    const initialRow = check.rows[0]
    if (!initialRow) throw new AppError(404, 'NOT_FOUND')

    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false
        const emit = (eventName: string, payload: unknown) => {
          if (closed) return
          try {
            controller.enqueue(
              encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`),
            )
          } catch {
            closed = true
          }
        }
        const heartbeat = setInterval(() => {
          if (!closed) {
            try {
              controller.enqueue(encoder.encode(': keepalive\n\n'))
            } catch {
              closed = true
            }
          }
        }, 5000)

        try {
          emit('progress', rowToSnapshot(initialRow))

          // Atomically claim queued job so ONLY one stream executes the pipeline at 100% CPU
          const claimed = await withUserScope(pool, user, (db) =>
            db.query<Record<string, unknown>>(
              `UPDATE story_build_jobs
               SET status='running', updated_at=now()
               WHERE id=$1 AND author_id=$2 AND status='queued'
               RETURNING *`,
              [jobId.data, user],
            ),
          )
          const claimedRow = claimed.rows[0]
          if (claimedRow) {
            const checkpoint = claimedRow.checkpoint_json as { request?: unknown } | null
            const parsedReq = StoryBuildJobRequest.safeParse(checkpoint?.request)
            if (parsedReq.success) {
              await runStoryBuildPipeline({
                jobId: jobId.data,
                storyId: claimedRow.story_id as string,
                userId: user,
                request: parsedReq.data,
                quotedCoins: Number(claimedRow.quoted_coins ?? 0),
                coinHoldKey: (claimedRow.coin_hold_key as string | null) ?? null,
                pool,
                apiKey: chatKey(env),
                walletStore,
                workshop,
                fetchFn,
                logger,
                onProgress: (snap) => emit('progress', snap),
              })
            } else {
              if (claimedRow.coin_hold_key && walletStore) {
                await walletStore
                  .settleAiCoins(user, claimedRow.coin_hold_key as string, 0)
                  .catch(() => undefined)
              }
              await withUserScope(pool, user, (db) =>
                db.query(
                  `UPDATE story_build_jobs SET status='failed', error_code='INVALID_CHECKPOINT', updated_at=now() WHERE id=$1 AND author_id=$2`,
                  [jobId.data, user],
                ),
              )
            }
            const finalRes = await withUserScope(pool, user, (db) =>
              db.query<Record<string, unknown>>(
                'SELECT * FROM story_build_jobs WHERE id=$1 AND author_id=$2',
                [jobId.data, user],
              ),
            )
            if (finalRes.rows[0]) emit('progress', rowToSnapshot(finalRes.rows[0]))
          } else {
            // Already running on another connection or already completed — tail DB snapshots cleanly
            for (let i = 0; i < 180 && !closed; i++) {
              const latest = await withUserScope(pool, user, (db) =>
                db.query<Record<string, unknown>>(
                  'SELECT * FROM story_build_jobs WHERE id=$1 AND author_id=$2',
                  [jobId.data, user],
                ),
              )
              const row = latest.rows[0]
              if (!row) break
              const snap = rowToSnapshot(row)
              emit('progress', snap)
              if (
                snap.status === 'completed' ||
                snap.status === 'failed' ||
                snap.status === 'cancelled'
              ) {
                break
              }
              await new Promise((r) => setTimeout(r, 1200))
            }
          }
        } finally {
          clearInterval(heartbeat)
          if (!closed) {
            closed = true
            try {
              controller.close()
            } catch {}
          }
        }
      },
    })

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    })
  })

  // 5. Automated Production Quality Audit + Simulated Playtest (unlocks 1-click publish!)
  app.post('/api/create/stories/:id/audit', async (c) => {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const storyId = z.uuid().safeParse(c.req.param('id'))
    if (!storyId.success) throw new AppError(400, 'BAD_REQUEST')

    const { rows } = await withUserScope(pool, user, (db) =>
      db.query<{ draft: unknown; rev: number; slug: string }>(
        'SELECT draft, rev, slug FROM created_stories WHERE id=$1 AND author_id=$2',
        [storyId.data, user],
      ),
    )
    const storyRow = rows[0]
    if (!storyRow) throw new AppError(404, 'NOT_FOUND')
    const story = CreatedStory.parse(storyRow.draft)

    let playtestPassed = false
    try {
      const sim = playTest(story)
      playtestPassed = sim.endings.length > 0
    } catch {
      playtestPassed = false
    }

    const report = evaluateProductionQuality(story, {
      playtestPassed,
      safetyPassed: true,
    })

    await withUserScope(pool, user, (db) =>
      db.query(
        `UPDATE created_stories
         SET ai_audit_passed=$3, production_score=$4, audit_report=$5::jsonb, audit_rev=$6
         WHERE id=$1 AND author_id=$2`,
        [
          storyId.data,
          user,
          report.aiAuditPassed,
          report.score,
          JSON.stringify(report),
          storyRow.rev,
        ],
      ),
    )

    return c.json({
      storyId: storyId.data,
      slug: storyRow.slug,
      report,
    })
  })
}

function rowToSnapshot(row: Record<string, unknown>): StoryBuildJobSnapshot {
  return {
    id: row.id as string,
    storyId: row.story_id as string,
    mode: row.mode as StoryBuildJobSnapshot['mode'],
    packageId: row.package_id as StoryBuildJobSnapshot['packageId'],
    status: row.status as StoryBuildJobSnapshot['status'],
    stage: row.stage as StoryBuildJobSnapshot['stage'],
    quotedCoins: Number(row.quoted_coins ?? 0),
    settledCoins: Number(row.settled_coins ?? 0),
    tracks: Array.isArray(row.progress_json)
      ? (row.progress_json as StoryBuildJobSnapshot['tracks'])
      : [],
    ...(typeof row.production_score === 'number' ? { productionScore: row.production_score } : {}),
    errorCode: (row.error_code as string | null) ?? null,
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at ?? new Date().toISOString()),
  }
}
