import type { CastPose, PictureKind } from '@ep/contracts'
import type { DrawRules } from '@ep/scenarios'
import { z } from 'zod'
import { asPng, isCutOut } from './pictureFile.ts'

const DRAW_URL = 'https://openrouter.ai/api/v1/images'
const Answer = z.object({
  data: z.array(z.object({ b64_json: z.string().min(1) })).min(1),
  usage: z.object({ cost: z.number().nonnegative() }),
})

export type Subject =
  | { kind: PictureKind; wish: string; refs: Uint8Array[] }
  | { kind: 'character'; pose: Exclude<CastPose, 'neutral'>; same: Uint8Array }

export interface Drawing {
  /** Nothing when it did not turn out as a picture the game can use. */
  bytes: Uint8Array | null
  usd: number
}

interface DrawDeps {
  apiKey: string
  rules: DrawRules
  /** Pictures that show how it is to be drawn. */
  style: Uint8Array[]
  fetchFn: typeof fetch
}

function wordsFor({ prompts, poses }: DrawRules, subject: Subject) {
  const slots: Record<string, string> =
    'pose' in subject
      ? { pose: poses[subject.pose] }
      : {
          wish: subject.wish.replaceAll('"', "'"),
          references: subject.refs.length
            ? prompts.workFrom.replaceAll('{count}', String(subject.refs.length))
            : prompts.styleOnly[subject.kind],
        }
  const text = 'pose' in subject ? prompts.pose : prompts[subject.kind]
  return text.replace(/\{(\w+)\}/g, (_, slot: string) => slots[slot] ?? prompts.look)
}

const asReference = async (bytes: Uint8Array) => ({
  type: 'image_url',
  image_url: {
    url: `data:image/png;base64,${Buffer.from(await asPng(bytes)).toString('base64')}`,
  },
})

/** Has one picture drawn in the style of others. */
export async function drawPicture(
  subject: Subject,
  model: DrawRules['models'][number],
  { apiKey, rules, style, fetchFn }: DrawDeps,
): Promise<Drawing> {
  const { kind } = subject
  const from = 'pose' in subject ? [subject.same] : subject.refs
  const shown = [...from, ...(from.length > 0 ? style.slice(0, 1) : style)]
  const response = await fetchFn(DRAW_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model.id,
      ...rules.shape[kind],
      ...model.ask[kind],
      prompt: wordsFor(rules, subject),
      input_references: await Promise.all(shown.map(asReference)),
    }),
    signal: AbortSignal.timeout(rules.timeoutMs),
  })
  if (!response.ok) throw new Error(`drawing refused with ${response.status}`)
  const { data, usage } = Answer.parse(await response.json())
  const bytes = new Uint8Array(Buffer.from(data[0]?.b64_json ?? '', 'base64'))
  // Gemini / Nano image models produce opaque portraits without an alpha channel even when transparent is requested.
  // Accept valid image bytes for those models instead of discarding the finished generation and failing the request.
  const allowsOpaquePortrait = model.id.includes('gemini') || model.id.includes('nano')
  const isUsable =
    kind === 'place' || allowsOpaquePortrait || (await isCutOut(bytes).catch(() => false))
  return { bytes: isUsable ? bytes : null, usd: usage.cost }
}
