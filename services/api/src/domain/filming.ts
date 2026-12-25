import { setTimeout as wait } from 'node:timers/promises'
import type { ClipRules } from '@ep/scenarios'
import { z } from 'zod'

const FILM_URL = 'https://openrouter.ai/api/v1/videos'
const CALL_TIMEOUT_MS = 30_000

const Ordered = z.object({ id: z.string().regex(/^[\w-]+$/) })
const Progress = z.object({
  status: z.string(),
  error: z.string().nullish(),
  usage: z.object({ cost: z.number().nonnegative().optional() }).nullish(),
})
const OVER = ['completed', 'failed', 'cancelled', 'expired']

export interface Filmed {
  /** Nothing when it did not turn out as a clip the game can play. */
  bytes: Uint8Array<ArrayBuffer> | null
  /** Null when it was given up on while it may still have cost something. */
  usd: number | null
  /** What the service said when it would not film it. */
  why?: string
}

interface FilmDeps {
  apiKey: string
  rules: ClipRules
  fetchFn: typeof fetch
}

/** Every MP4 says so in its first bytes. */
const isMp4 = (bytes: Uint8Array) => Buffer.from(bytes.subarray(4, 8)).toString() === 'ftyp'

/** Has a few seconds filmed that begin with this picture. */
export async function filmClip(
  { picture, wish }: { picture: Uint8Array; wish: string },
  model: ClipRules['models'][number],
  { apiKey, rules, fetchFn }: FilmDeps,
): Promise<Filmed> {
  const deadline = Date.now() + rules.timeoutMs
  const ask = async (path: string, body?: unknown) => {
    const response = await fetchFn(`${FILM_URL}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    })
    if (!response.ok) throw new Error(`filming refused with ${response.status}`)
    return response
  }
  const url = `data:image/jpeg;base64,${Buffer.from(picture).toString('base64')}`
  const order = await ask('', {
    model: model.id,
    ...model.ask,
    prompt: rules.prompt.replace('{wish}', () => wish.replaceAll('"', "'")),
    frame_images: [{ type: 'image_url', image_url: { url }, frame_type: 'first_frame' }],
  })
  const { id } = Ordered.parse(await order.json())
  while (Date.now() < deadline) {
    // A single lost answer is no reason to give up on something that is being paid for.
    const progress = await ask(`/${id}`)
      .then(async (response) => Progress.parse(await response.json()))
      .catch(() => null)
    if (progress && OVER.includes(progress.status)) {
      const usd = progress.usage?.cost ?? null
      if (progress.status !== 'completed')
        return { bytes: null, usd: usd ?? 0, why: progress.error ?? progress.status }
      const file = await ask(`/${id}/content?index=0`).then((response) => response.arrayBuffer())
      const bytes = new Uint8Array(file)
      return { bytes: isMp4(bytes) && bytes.length <= rules.maxBytes ? bytes : null, usd }
    }
    await wait(rules.pollMs)
  }
  return { bytes: null, usd: null }
}
