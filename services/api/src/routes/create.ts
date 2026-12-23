import {
  CREATE_TEXT_LIMITS,
  computeStoryBoardLayers,
  Locale,
  StoryBlockNode,
  validateEpisodeReachability,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import { writeEpisodeDraft } from '../domain/episodeDraft.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'

const DraftPromptRequest = z
  .object({
    idea: z.string().trim().min(4).max(CREATE_TEXT_LIMITS.idea),
    locale: Locale.default('th'),
  })
  .strict()

export type CreateRouteDeps = {
  env: ApiEnv
  getAuthUserId?: (req: Request) => Promise<string | null>
  fetchFn?: typeof fetch
  logger?: Logger
  draftLimiter?: SlidingWindowLimiter
}

export function registerCreateRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: CreateRouteDeps,
): void {
  // shortcut: counted per API instance, move to Redis when the API runs more than one
  const draftLimiter = deps.draftLimiter ?? new SlidingWindowLimiter(10, 60 * 60_000)

  const ensureCreateEnabled = () => {
    if (deps.env.flags.createMode !== 'on') {
      throw new AppError(403, 'FORBIDDEN')
    }
  }

  app.post('/api/create/draft', async (c) => {
    ensureCreateEnabled()
    const userId = deps.getAuthUserId ? await deps.getAuthUserId(c.req.raw) : null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = DraftPromptRequest.safeParse(raw)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const violation = checkSafeText(parsed.data.idea)
    if (violation === 'PG_VIOLATION') return c.json({ error: 'PG_VIOLATION' }, 422)
    if (violation === 'PROMPT_INJECTION') throw new AppError(400, 'BAD_REQUEST')

    if (!draftLimiter.allow(userId)) throw new AppError(429, 'RATE_LIMITED')

    const draft = await writeEpisodeDraft({
      ...parsed.data,
      env: deps.env,
      fetchFn: deps.fetchFn,
      isSafe: (text) => checkSafeText(text) === null,
      onFailure: (reason) =>
        deps.logger?.warn({ requestId: c.get('requestId'), reason }, 'episode_draft_failed'),
    })
    if (!draft) throw new AppError(503, 'INTERNAL_ERROR')
    return c.json({ ...draft, validation: validateEpisodeReachability(draft.blocks) })
  })

  app.post('/api/create/validate', async (c) => {
    ensureCreateEnabled()
    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = z
      .object({ blocks: z.array(StoryBlockNode).max(16) })
      .strict()
      .safeParse(raw)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const validation = validateEpisodeReachability(parsed.data.blocks)
    const layers = computeStoryBoardLayers(parsed.data.blocks).map((col) => col.map((n) => n.id))
    return c.json({ ...validation, layers })
  })
}
