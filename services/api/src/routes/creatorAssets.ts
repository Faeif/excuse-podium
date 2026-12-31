import { createHash } from 'node:crypto'
import type { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Pool } from 'pg'
import {
  InMemoryRateLimiterStore,
  type RateLimiterStore,
  rateLimitHeaders,
} from '../adapters/distributedLimits.ts'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import {
  casAssetId,
  MAX_CODE_BUNDLE_BYTES,
  MAX_GLB_BYTES,
  validateGlbBuffer,
} from '../domain/glbValidator.ts'
import { type ImageUploadPreset, processUploadedImage } from '../domain/imageProcessor.ts'
import type { Bulkhead } from '../lib/bulkhead.ts'
import { AppError } from '../lib/errors.ts'

const HOUR_MS = 60 * 60_000
const CAS_ID_RE = /^cas\.(glb|vrm|code|face-mesh|avatar|banner|post-image|story-ref)\.[a-f0-9]{32}$/

export interface CreatorAssetDeps {
  pool?: Pool | undefined
  files?: FileStore | undefined
  getUserId?: ((req: Request) => Promise<string | null>) | undefined
  rateLimiter?: RateLimiterStore | undefined
  publicReadBulkhead?: Bulkhead | undefined
}

type AssetKind =
  'glb' | 'vrm' | 'code' | 'face-mesh' | 'avatar' | 'banner' | 'post-image' | 'story-ref'

interface CreatorAssetRow {
  id: string
  author_id: string
  kind: AssetKind
  sha256: string
  bytes: number
  tri_count: number | null
  meta: Record<string, unknown>
  created_at: Date
}

function extForKind(kind: AssetKind): 'glb' | 'vrm' | 'js' | 'json' | 'webp' {
  if (kind === 'code') return 'js'
  if (kind === 'face-mesh') return 'json'
  if (kind === 'avatar' || kind === 'banner' || kind === 'post-image' || kind === 'story-ref')
    return 'webp'
  return kind
}

function contentTypeForKind(kind: AssetKind): string {
  if (kind === 'code') return 'application/javascript; charset=utf-8'
  if (kind === 'face-mesh') return 'application/json; charset=utf-8'
  if (kind === 'avatar' || kind === 'banner' || kind === 'post-image' || kind === 'story-ref')
    return 'image/webp'
  return 'model/gltf-binary'
}

export function registerCreatorAssetRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  { pool, files, getUserId, rateLimiter: providedLimiter, publicReadBulkhead }: CreatorAssetDeps,
): void {
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
  const runPublic = <T>(fn: () => Promise<T>) =>
    publicReadBulkhead ? publicReadBulkhead.run(fn) : fn()

  const limitUpload = bodyLimit({
    maxSize: MAX_GLB_BYTES + 256 * 1024,
    onError: () => {
      throw new AppError(400, 'BAD_REQUEST')
    },
  })

  app.get('/api/assets', async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) return c.json({ assets: [] })
    try {
      const { rows } = await pool.query<CreatorAssetRow>(
        `SELECT id, author_id, kind, sha256, bytes, tri_count, meta, created_at
         FROM creator_assets
         WHERE author_id=$1
         ORDER BY created_at DESC
         LIMIT 50`,
        [user],
      )
      return c.json({
        assets: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          sha256: r.sha256,
          bytes: r.bytes,
          triCount: r.tri_count,
          meta: r.meta,
          url: `/api/assets/${r.id}`,
          createdAt: r.created_at.toISOString(),
        })),
      })
    } catch (error) {
      if ((error as { code?: string } | null)?.code === '42P01') return c.json({ assets: [] })
      throw error
    }
  })

  app.post('/api/assets/upload', limitUpload, async (c) => {
    const user = await getUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool || !files) throw new AppError(503, 'INTERNAL_ERROR')

    const verdict = await rateLimiter.consume('asset-upload', user, 30, HOUR_MS)
    if (!verdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
    }

    const kindHeader = (c.req.header('x-asset-kind') ?? 'glb').toLowerCase()
    const allowedKinds = new Set([
      'glb',
      'vrm',
      'code',
      'avatar',
      'banner',
      'post-image',
      'story-ref',
    ])
    if (!allowedKinds.has(kindHeader)) {
      throw new AppError(400, 'BAD_REQUEST')
    }

    let buf: Uint8Array = new Uint8Array(await c.req.arrayBuffer())
    let kind = kindHeader as Exclude<AssetKind, 'face-mesh'>
    let sha256 = ''
    let triCount: number | null = null
    let meta: Record<string, unknown> = {}

    if (kind === 'avatar' || kind === 'banner' || kind === 'post-image' || kind === 'story-ref') {
      try {
        const processed = await processUploadedImage(buf, kind as ImageUploadPreset)
        buf = processed.buffer
        sha256 = processed.sha256
        meta = {
          width: processed.width,
          height: processed.height,
          bytes: processed.bytes,
          blurDataUrl: processed.blurDataUrl,
        }
      } catch (err) {
        const code = err instanceof Error ? err.message : 'INVALID_IMAGE'
        return c.json({ error: code, message: 'Invalid or oversized image file' }, 400)
      }
    } else if (kind === 'glb' || kind === 'vrm') {
      const check = validateGlbBuffer(buf)
      if (!check.ok) {
        return c.json({ error: check.code, message: check.reason }, 400)
      }
      kind = check.info.format
      sha256 = check.info.sha256
      triCount = check.info.triCount
      meta = {
        meshCount: check.info.meshCount,
        morphTargetCount: check.info.morphTargetCount,
        hasDraco: check.info.hasDraco,
      }
    } else {
      if (buf.byteLength === 0 || buf.byteLength > MAX_CODE_BUNDLE_BYTES) {
        return c.json(
          {
            error: 'CODE_TOO_LARGE',
            message: `Code bundle must be 1..${MAX_CODE_BUNDLE_BYTES} bytes`,
          },
          400,
        )
      }
      sha256 = createHash('sha256').update(buf).digest('hex')
      meta = { bytes: buf.byteLength }
    }

    const id =
      kind === 'avatar' || kind === 'banner' || kind === 'post-image' || kind === 'story-ref'
        ? `cas.${kind}.${sha256.slice(0, 32)}`
        : casAssetId(sha256, kind)
    const objectKey = `cas/${sha256}.${extForKind(kind)}`

    // Instant CAS deduplication: if sha256 already exists in GCS/DB, store $0 duplicate bytes!
    const existing = await pool.query<{ id: string }>(
      `SELECT id FROM creator_assets WHERE id=$1 LIMIT 1`,
      [id],
    )
    const deduplicated = existing.rows.length > 0
    if (!deduplicated) {
      await files.save(objectKey, new Uint8Array(buf))
      await withUserScope(pool, user, (db) =>
        db.query(
          `INSERT INTO creator_assets(id, author_id, kind, sha256, bytes, tri_count, meta)
           VALUES($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [id, user, kind, sha256, buf.byteLength, triCount, JSON.stringify(meta)],
        ),
      )
    }

    return c.json(
      {
        assetId: id,
        url: `/api/assets/${id}`,
        kind,
        sha256,
        bytes: buf.byteLength,
        triCount,
        meta,
        deduplicated,
      },
      deduplicated ? 200 : 201,
    )
  })

  app.get('/api/assets/:assetId', async (c) => {
    const assetId = c.req.param('assetId')
    if (!CAS_ID_RE.test(assetId)) throw new AppError(404, 'NOT_FOUND')
    if (!pool || !files) throw new AppError(503, 'INTERNAL_ERROR')

    const row = await runPublic(async () => {
      const { rows } = await pool.query<{ kind: AssetKind; sha256: string }>(
        `SELECT kind, sha256 FROM creator_assets WHERE id=$1 LIMIT 1`,
        [assetId],
      )
      return rows[0] ?? null
    })
    if (!row) throw new AppError(404, 'NOT_FOUND')

    const stream = await files.read(`cas/${row.sha256}.${extForKind(row.kind)}`)
    if (!stream) throw new AppError(404, 'NOT_FOUND')

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': contentTypeForKind(row.kind),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  })
}
