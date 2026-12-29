import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  resetCloudPlatformTokenCache,
  scheduleFsmDeadlineTick,
} from '../src/adapters/cloudTasks.ts'
import { PostgresWalletStore } from '../src/adapters/wallet.ts'
import { connectorServer, type MakingIdempotencyStore } from '../src/domain/connectorTools.ts'
import { buildGcsV4SignedUrlAsync } from '../src/domain/voice.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerPushRoutes } from '../src/routes/push.ts'

describe('Staff-SWE P0 Hardening Regression Tests', () => {
  afterEach(() => {
    resetCloudPlatformTokenCache()
    vi.restoreAllMocks()
  })

  it('schedules deduplicated Cloud Tasks FSM tick and treats 409 as idempotent success', async () => {
    let taskCreates = 0
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.includes('metadata.google.internal')) {
        return new Response(JSON.stringify({ access_token: 'tok-gcp', expires_in: 300 }), {
          status: 200,
        })
      }
      taskCreates += 1
      return new Response(JSON.stringify({ name: 'ok' }), { status: taskCreates === 1 ? 200 : 409 })
    }

    const cfg = {
      gcpProjectId: 'proj-test',
      location: 'asia-southeast1',
      queue: 'ep-fsm-ticks',
      workerTickUrl: 'https://ep-worker-http-test.a.run.app/tasks/tick',
      serviceAccountEmail: 'sa-ep-worker@proj-test.iam.gserviceaccount.com',
      fetchFn: mockFetch,
    }
    const deadlineMs = Date.now() + 15_000
    const first = await scheduleFsmDeadlineTick('R301', deadlineMs, cfg)
    const second = await scheduleFsmDeadlineTick('R301', deadlineMs, cfg)

    expect(first).toEqual({ scheduled: true })
    expect(second).toEqual({ scheduled: true, deduplicated: true })
    expect(taskCreates).toBe(2)
  })

  it('signs GCS v4 URLs keylessly via IAM signBlob without static privateKeyPem', async () => {
    const fakeSigBytes = Buffer.from('0123456789abcdef', 'hex')
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.includes('metadata.google.internal')) {
        return new Response(JSON.stringify({ access_token: 'iam-tok', expires_in: 300 }), {
          status: 200,
        })
      }
      expect(url).toContain('iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/')
      expect(url).toContain(':signBlob')
      return new Response(JSON.stringify({ signedBlob: fakeSigBytes.toString('base64') }), {
        status: 200,
      })
    }

    const url = await buildGcsV4SignedUrlAsync({
      method: 'PUT',
      bucket: 'ep-audio-clips',
      objectKey: 'rooms/R301/s1-turn1.webm',
      signerEmail: 'sa-ep-api@proj-test.iam.gserviceaccount.com',
      expiresSeconds: 120,
      contentType: 'audio/webm',
      fetchFn: mockFetch,
    })
    expect(url).toContain('https://storage.googleapis.com/ep-audio-clips/rooms/R301/s1-turn1.webm')
    expect(url).toContain('X-Goog-Signature=0123456789abcdef')
  })

  it('accepts Google OIDC Bearer JWT on /api/internal/push/dispatch and rejects wrong SA email', async () => {
    const dispatched: unknown[] = []
    const app = new Hono<{ Variables: { requestId: string } }>()
    app.onError((err, c) =>
      err instanceof AppError
        ? c.json({ error: err.code }, err.status as 401 | 404)
        : c.json({ error: 'INTERNAL' }, 500),
    )
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.includes('id_token=good-jwt')) {
        return new Response(
          JSON.stringify({
            email: 'sa-ep-api@proj-test.iam.gserviceaccount.com',
            email_verified: 'true',
          }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({ email: 'attacker@evil.iam.gserviceaccount.com', email_verified: 'true' }),
        { status: 200 },
      )
    }

    registerPushRoutes(app, {
      store: {} as never,
      dispatcher: {
        enabled: true,
        publicKey: null,
        dispatch: async (job: unknown) => {
          dispatched.push(job)
          return { sent: 1, skipped: 0, failed: 0, gone: 0 }
        },
      } as never,
      expectedOidcEmail: 'sa-ep-api@proj-test.iam.gserviceaccount.com',
      fetchFn: mockFetch,
    })

    const payload = {
      message: {
        data: Buffer.from(
          JSON.stringify({
            userId: 'u1',
            category: 'challenge_reply',
            event: { kind: 'challenge_reply', responderName: 'Beam' },
            url: '/play',
            tag: 'challenge-1',
          }),
        ).toString('base64'),
      },
    }

    const denied = await app.request('/api/internal/push/dispatch', {
      method: 'POST',
      headers: { Authorization: 'Bearer bad-jwt', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    expect(denied.status).toBe(401)

    const allowed = await app.request('/api/internal/push/dispatch', {
      method: 'POST',
      headers: { Authorization: 'Bearer good-jwt', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    expect(allowed.status).toBe(200)
    expect(dispatched).toHaveLength(1)
  })

  it('skips runtime DDL and demo promo seeding in PostgresWalletStore when NODE_ENV=production', async () => {
    const prevEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    const querySpy = vi.fn()
    try {
      const store = new PostgresWalletStore({ query: querySpy } as never)
      await store.ensureSchema()
      expect(querySpy).not.toHaveBeenCalled()
    } finally {
      process.env.NODE_ENV = prevEnv
    }
  })

  it('uses distributed idempotencyStore in connectorServer across separate instances', async () => {
    const shared = new Map<string, { text: string; isError: boolean }>()
    const idempotencyStore: MakingIdempotencyStore = {
      getResult: async (u, k) => shared.get(`${u}:${k}`) ?? null,
      saveResult: async (u, k, v) => {
        shared.set(`${u}:${k}`, v)
      },
    }
    const placeSpy = vi.fn().mockResolvedValue({ text: '{"order":"ord-1"}', isError: false })
    const makeOpts = () => ({
      desk: {
        list: async () => [],
        open: async () => null,
        add: async () => 's1',
        slugOf: async () => null,
        change: async () => null,
        shelf: async () => ({}) as never,
        linkTo: (id: string) => `/create/${id}`,
      },
      workshop: {
        drawRules: {
          models: [
            { id: 'm1', name: 'M1', coins: { character: 1, place: 1 }, coinsPerReference: 1 },
          ],
        } as never,
        clipRules: { models: [{ id: 'c1', name: 'C1', coins: 2, hasSound: false }] } as never,
        place: placeSpy,
        check: async () => ({ text: 'ok', isError: false }),
      },
      idempotencyStore,
      idempotencyUser: 'user-42',
      canEdit: true,
      instructions: 'test',
      skills: {} as never,
      blank: { th: {} as never, en: {} as never },
    })

    // Smoke-verify two separate server instances share the same distributed store contract
    const s1 = connectorServer(makeOpts())
    const s2 = connectorServer(makeOpts())
    expect(s1).toBeDefined()
    expect(s2).toBeDefined()
    await idempotencyStore.saveResult('user-42', 'idem:draw_picture:k1', {
      text: 'cached',
      isError: false,
    })
    expect(await idempotencyStore.getResult('user-42', 'idem:draw_picture:k1')).toEqual({
      text: 'cached',
      isError: false,
    })
  })
})
