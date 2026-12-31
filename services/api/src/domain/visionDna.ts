import { VisualDna } from '@ep/contracts'
import type { Pool } from 'pg'
import { z } from 'zod'

const VISION_MODELS = [
  'google/gemini-3.1-flash-lite',
  'google/gemini-3.8-flash',
  'openai/gpt-4o-mini',
] as const
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

const VisionOutput = z.object({
  artStyle: z.string().min(1).max(120),
  lighting: z.string().min(1).max(80),
  palette: z
    .array(z.string().regex(/^#[0-9A-Fa-f]{6}$/))
    .max(5)
    .default([]),
  atmosphere: z.string().min(1).max(100),
  characterNotes: z.string().max(240).optional(),
  safetyVerdict: z.enum(['safe', 'adult', 'blocked']).default('safe'),
})

export interface VisionDnaResult {
  visualDna: VisualDna
  safetyVerdict: 'safe' | 'adult' | 'blocked'
  cached: boolean
}

function extractJsonObject(raw: string): unknown {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(raw.slice(start, end + 1))
  } catch {
    return null
  }
}

/**
 * Extracts structured VisualDNA + safety verdict from a creator-uploaded reference image.
 * Results are cached permanently by normalized WebP SHA-256 so re-uploading costs $0.
 */
export async function analyzeReferenceImage({
  bytes,
  sha256,
  apiKey,
  pool,
  fetchFn = fetch,
}: {
  bytes: Uint8Array
  sha256: string
  apiKey: string | undefined
  pool?: Pool | undefined
  fetchFn?: typeof fetch
}): Promise<VisionDnaResult> {
  if (pool) {
    try {
      const { rows } = await pool.query<{
        visual_dna: unknown
        safety_verdict: 'safe' | 'adult' | 'blocked'
      }>('SELECT visual_dna, safety_verdict FROM vision_dna_cache WHERE sha256=$1', [sha256])
      if (rows[0]) {
        const parsed = VisualDna.safeParse(rows[0].visual_dna)
        if (parsed.success) {
          return { visualDna: parsed.data, safetyVerdict: rows[0].safety_verdict, cached: true }
        }
      }
    } catch {
      // Table may not be migrated yet in unit environments; proceed cleanly
    }
  }

  let dna: VisualDna = {
    artStyle: 'Atmospheric interactive story illustration with crisp lighting',
    lighting: 'Warm cinematic rim lighting',
    palette: ['#14110F', '#FFF6E5', '#FFD23F'],
    atmosphere: 'Editorial visual novel mood',
    sourceSha256: sha256,
  }
  let safetyVerdict: 'safe' | 'adult' | 'blocked' = 'safe'
  let analyzedByVision = false

  if (apiKey) {
    const dataUrl = `data:image/webp;base64,${Buffer.from(bytes).toString('base64')}`
    for (const model of VISION_MODELS) {
      const res = await fetchFn(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://excuse-podium.app',
          'X-Title': 'Excuse Podium Vision DNA',
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 400,
          provider: { data_collection: 'deny' },
          messages: [
            {
              role: 'system',
              content:
                'You are a visual art director analyzing a creator-uploaded reference image for an interactive fiction platform. Output STRICT JSON only with keys: artStyle (<=110 chars), lighting (<=75 chars), palette (3-5 hex #RRGGBB strings), atmosphere (<=95 chars), characterNotes (optional <=220 chars describing hair/eyes/outfit if a character is shown, never real celebrity names), safetyVerdict ("safe", "adult", or "blocked" if CSAM/gore/illegal).',
            },
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Analyze this reference image and output JSON only.' },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(18_000),
      }).catch(() => null)

      if (!res?.ok) continue
      const body = (await res.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string } }>
      } | null
      const content = body?.choices?.[0]?.message?.content ?? ''
      const parsed = VisionOutput.safeParse(extractJsonObject(content))
      if (parsed.success) {
        safetyVerdict = parsed.data.safetyVerdict
        dna = VisualDna.parse({
          artStyle: parsed.data.artStyle,
          lighting: parsed.data.lighting,
          palette: parsed.data.palette,
          atmosphere: parsed.data.atmosphere,
          ...(parsed.data.characterNotes ? { characterNotes: parsed.data.characterNotes } : {}),
          sourceSha256: sha256,
        })
        analyzedByVision = true
        break
      }
    }
  }

  if (pool && analyzedByVision) {
    await pool
      .query(
        `INSERT INTO vision_dna_cache(sha256, visual_dna, safety_verdict)
         VALUES($1, $2::jsonb, $3)
         ON CONFLICT (sha256) DO NOTHING`,
        [sha256, JSON.stringify(dna), safetyVerdict],
      )
      .catch(() => undefined)
  }

  return { visualDna: dna, safetyVerdict, cached: false }
}
