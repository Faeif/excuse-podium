import { randomUUID } from 'node:crypto'
import {
  autoArrangeSceneThings,
  BUILD_PACKAGES,
  type BuildJobStage,
  type BuildTrackProgress,
  CreatedStory,
  DEFAULT_ACTOR_VISUALS,
  evaluateProductionQuality,
  ownAsset,
  STARTER_SANDBOX_RIG_CODE,
  type StoryBuildJobRequest,
  type StoryBuildJobSnapshot,
  type StoryMediaAsset,
  type StoryTheme,
} from '@ep/contracts'
import type { Pool } from 'pg'
import { z } from 'zod'
import { withUserScope } from '../adapters/postgres.ts'
import { type AiGatewayLogger, callOpenRouterChat } from './aiGateway.ts'
import { searchAssetCatalog } from './assetCatalog.ts'
import type { WalletStore } from './billing.ts'
import type { Workshop } from './making.ts'

const ARCHITECT_MODELS = [
  'google/gemini-3.1-flash-lite',
  'google/gemini-3.8-flash',
  'openai/gpt-4o-mini',
  'anthropic/claude-haiku-5.5',
] as const

const CONTROL_OR_INVISIBLE_RE = /[\p{Cc}\p{Cf}]/gu

/**
 * Normalizes any text into a clean single-line string compatible with
 * `cleanSingleLineText` (zero newlines, tabs, control chars, or invisible formatters).
 */
export function cleanLine(raw: unknown, max: number, fallback = ''): string {
  const str = typeof raw === 'string' ? raw : raw == null ? '' : String(raw)
  const flattened = str
    .replace(/[\r\n\t]+/g, ' ')
    .replace(CONTROL_OR_INVISIBLE_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  const chosen = flattened || fallback
  return [...chosen].slice(0, max).join('').trim()
}

function toSlugId(raw: unknown, fallback: string, max = 32): string {
  const cleaned = String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
  return cleaned.length >= 1 ? cleaned : fallback
}

function toFiniteNumber(raw: unknown, fallback: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  return Number.isFinite(n) ? n : fallback
}

function clampMeterLevel(v: number): number {
  const scaled = Math.abs(v) > 10 ? Math.round(v / 10) : Math.round(v)
  return Math.max(-10, Math.min(10, scaled))
}

const GeneratedOutline = z.object({
  title: z.string().min(1).max(78),
  tagline: z.string().min(1).max(138),
  synopsis: z.string().min(1).max(1800),
  worldPremise: z.string().min(1).max(4500),
  tone: z.string().min(1).max(200),
  openingHook: z.string().min(1).max(260),
  cast: z
    .array(
      z.object({
        id: z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .max(32),
        name: z.string().min(1).max(38),
        about: z.string().min(1).max(600),
        secret: z.string().max(600).optional(),
        voiceGender: z.enum(['female', 'male', 'neutral']).default('female'),
        visualWish: z.string().max(320).optional(),
      }),
    )
    .min(1)
    .max(12),
  meters: z
    .array(
      z.object({
        id: z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .max(32),
        label: z.string().min(1).max(38),
        start: z.number().min(-100).max(100).default(0),
        goal: z.number().min(-100).max(100).default(6),
      }),
    )
    .min(1)
    .max(4),
  nodes: z
    .array(
      z.object({
        id: z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .max(36),
        act: z.number().int().min(0).max(5).default(1),
        kind: z.enum(['prologue', 'main', 'side', 'ending']).default('main'),
        title: z.string().min(1).max(60),
        summary: z.string().min(1).max(180),
        trigger: z.string().max(180).optional(),
        quest: z.string().max(100).optional(),
        directorBrief: z.string().min(1).max(700),
        backdropHint: z.string().max(60).default('campus'),
        lines: z
          .array(
            z.object({
              who: z.string().max(32).optional(),
              say: z.string().min(1).max(300),
            }),
          )
          .min(2)
          .max(10),
        choices: z
          .array(
            z.object({
              id: z
                .string()
                .regex(/^[a-z0-9-]+$/)
                .max(32),
              label: z.string().min(1).max(85),
              nextNodeId: z
                .string()
                .regex(/^[a-z0-9-]+$/)
                .max(36),
              meterDelta: z.number().min(-100).max(100).default(2),
              reply: z.string().max(260).optional(),
            }),
          )
          .max(4)
          .default([]),
      }),
    )
    .min(3)
    .max(40),
  endings: z
    .array(
      z.object({
        id: z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .max(32),
        title: z.string().min(1).max(60),
        epilogue: z.string().min(1).max(300),
        minMeter: z.number().min(-100).max(100).optional(),
      }),
    )
    .min(2)
    .max(6),
})

function extractJson(raw: string): unknown {
  const s = raw.indexOf('{')
  const e = raw.lastIndexOf('}')
  if (s < 0 || e <= s) return null
  try {
    return JSON.parse(raw.slice(s, e + 1))
  } catch {
    return null
  }
}

/**
 * Coerces messy LLM JSON (snake_case/uppercase IDs, multi-line strings, overlong copy,
 * stringified numbers, 1-line ending nodes, or missing endings[]) into a strict GeneratedOutline.
 */
export function normalizeRawOutline(
  raw: unknown,
  req: StoryBuildJobRequest,
): z.infer<typeof GeneratedOutline> | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const isTh = req.locale === 'th'
  const rawCast = Array.isArray(obj.cast) ? obj.cast : []
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : []
  if (rawCast.length === 0 || rawNodes.length < 3) return null

  const castIdMap = new Map<string, string>()
  const usedCastIds = new Set<string>()
  const cast = rawCast.slice(0, 6).map((entry, idx) => {
    const c = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    const origId = String(c.id ?? `cast-${idx + 1}`)
    let slug = toSlugId(origId, `cast-${idx + 1}`, 30)
    while (usedCastIds.has(slug)) slug = `${slug.slice(0, 26)}-${idx + 1}`
    usedCastIds.add(slug)
    castIdMap.set(origId, slug)
    castIdMap.set(origId.toLowerCase(), slug)
    const rawGender = String(c.voiceGender ?? 'female').toLowerCase()
    const voiceGender =
      rawGender === 'male' || rawGender === 'neutral' ? rawGender : ('female' as const)
    const secret = cleanLine(c.secret, 190)
    const visualWish = cleanLine(c.visualWish, 320)
    return {
      id: slug,
      name: cleanLine(c.name, 38, isTh ? `ตัวละคร ${idx + 1}` : `Character ${idx + 1}`),
      about: cleanLine(
        c.about,
        190,
        isTh ? 'ตัวละครสำคัญที่มีบทบาทต่อเส้นทางเรื่องราวของคุณ' : 'A pivotal character in this story.',
      ),
      ...(secret ? { secret } : {}),
      voiceGender,
      ...(visualWish ? { visualWish } : {}),
    }
  })

  const rawMeters = Array.isArray(obj.meters) ? obj.meters : []
  const usedMeterIds = new Set<string>()
  const meters = (
    rawMeters.length > 0
      ? rawMeters
      : [{ id: 'bond', label: isTh ? 'ความผูกพัน' : 'Bond', start: 0, goal: 6 }]
  )
    .slice(0, 4)
    .map((entry, idx) => {
      const m = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
      let slug = toSlugId(m.id, idx === 0 ? 'bond' : `meter-${idx + 1}`, 30)
      while (usedMeterIds.has(slug)) slug = `${slug.slice(0, 26)}-${idx + 1}`
      usedMeterIds.add(slug)
      return {
        id: slug,
        label: cleanLine(m.label, 38, isTh ? 'ความผูกพัน' : 'Bond'),
        start: Math.max(-100, Math.min(100, toFiniteNumber(m.start, 0))),
        goal: Math.max(-100, Math.min(100, toFiniteNumber(m.goal, 6))),
      }
    })

  // First pass: assign normalized unique node IDs so choice references remap cleanly
  const nodeIdMap = new Map<string, string>()
  const usedNodeIds = new Set<string>()
  const normalizedNodeIds = rawNodes.slice(0, 40).map((entry, idx) => {
    const n = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    const origId = String(n.id ?? `node-${idx + 1}`)
    let slug = toSlugId(origId, `node-${idx + 1}`, 34)
    while (usedNodeIds.has(slug)) slug = `${slug.slice(0, 29)}-${idx + 1}`
    usedNodeIds.add(slug)
    nodeIdMap.set(origId, slug)
    nodeIdMap.set(origId.toLowerCase(), slug)
    return slug
  })

  const nodes = rawNodes.slice(0, 40).map((entry, idx) => {
    const n = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    const slug = normalizedNodeIds[idx] ?? `node-${idx + 1}`
    const rawKind = String(n.kind ?? (idx === 0 ? 'prologue' : 'main')).toLowerCase()
    const kind =
      rawKind === 'prologue' || rawKind === 'main' || rawKind === 'side' || rawKind === 'ending'
        ? rawKind
        : idx === 0
          ? ('prologue' as const)
          : ('main' as const)
    const rawLines = Array.isArray(n.lines) ? n.lines : []
    const lines = rawLines
      .slice(0, 10)
      .map((lineEntry) => {
        const l = (lineEntry && typeof lineEntry === 'object' ? lineEntry : {}) as Record<
          string,
          unknown
        >
        const rawWho = typeof l.who === 'string' ? l.who.trim() : ''
        const mappedWho = rawWho
          ? (castIdMap.get(rawWho) ?? castIdMap.get(rawWho.toLowerCase()))
          : undefined
        const say = cleanLine(l.say, 300)
        if (!say) return null
        return { ...(mappedWho ? { who: mappedWho } : {}), say }
      })
      .filter((l): l is { who?: string; say: string } => l !== null)

    // Ensure at least 2 valid lines so GeneratedOutline.min(2) never discards good LLM output
    const summaryText = cleanLine(
      n.summary,
      180,
      isTh ? 'เหตุการณ์สำคัญที่เปลี่ยนทิศทางของเรื่อง' : 'A pivotal moment in the story.',
    )
    if (lines.length === 0) {
      lines.push({ say: summaryText })
    }
    if (lines.length === 1) {
      lines.push({
        who: cast[0]?.id,
        say: cleanLine(
          n.quest || n.trigger || summaryText,
          300,
          isTh ? 'ถึงเวลาที่คุณต้องตัดสินใจแล้ว' : 'It is time to make your move.',
        ),
      })
    }

    const rawChoices = Array.isArray(n.choices) ? n.choices : []
    const usedChoiceIds = new Set<string>()
    const choices =
      kind === 'ending'
        ? []
        : rawChoices
            .slice(0, 4)
            .map((choiceEntry, cIdx) => {
              const ch = (
                choiceEntry && typeof choiceEntry === 'object' ? choiceEntry : {}
              ) as Record<string, unknown>
              const rawTarget = String(ch.nextNodeId ?? ch.next ?? '')
              const mappedTarget =
                nodeIdMap.get(rawTarget) ??
                nodeIdMap.get(rawTarget.toLowerCase()) ??
                normalizedNodeIds[idx + 1]
              if (!mappedTarget || mappedTarget === slug) return null
              let cSlug = toSlugId(ch.id, `c-${idx + 1}-${cIdx + 1}`, 30)
              while (usedChoiceIds.has(cSlug)) cSlug = `${cSlug.slice(0, 26)}-${cIdx + 1}`
              usedChoiceIds.add(cSlug)
              const label = cleanLine(
                ch.label,
                85,
                isTh ? `เลือกเส้นทางที่ ${cIdx + 1}` : `Take path ${cIdx + 1}`,
              )
              const reply = cleanLine(ch.reply, 260)
              return {
                id: cSlug,
                label,
                nextNodeId: mappedTarget,
                meterDelta: Math.max(-100, Math.min(100, toFiniteNumber(ch.meterDelta, 2))),
                ...(reply ? { reply } : {}),
              }
            })
            .filter((ch): ch is NonNullable<typeof ch> => ch !== null)

    const trigger = cleanLine(n.trigger, 180)
    const quest = cleanLine(n.quest, 100)
    return {
      id: slug,
      act: Math.max(0, Math.min(5, Math.round(toFiniteNumber(n.act, idx === 0 ? 0 : 1)))),
      kind,
      title: cleanLine(n.title, 60, isTh ? `เหตุการณ์ที่ ${idx + 1}` : `Event ${idx + 1}`),
      summary: summaryText,
      ...(trigger ? { trigger } : {}),
      ...(quest ? { quest } : {}),
      directorBrief: cleanLine(n.directorBrief, 700, summaryText),
      backdropHint: cleanLine(n.backdropHint, 60, req.genre || 'campus'),
      lines,
      choices,
    }
  })

  const rawEndings = Array.isArray(obj.endings) ? obj.endings : []
  const usedEndingIds = new Set<string>()
  const endings = rawEndings.slice(0, 6).map((entry, idx) => {
    const e = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    let slug = toSlugId(e.id, `end-${idx + 1}`, 30)
    while (usedEndingIds.has(slug)) slug = `${slug.slice(0, 26)}-${idx + 1}`
    usedEndingIds.add(slug)
    const minMeter =
      e.minMeter !== undefined && e.minMeter !== null
        ? Math.max(-100, Math.min(100, toFiniteNumber(e.minMeter, 4)))
        : undefined
    return {
      id: slug,
      title: cleanLine(e.title, 60, isTh ? `ตอนจบที่ ${idx + 1}` : `Ending ${idx + 1}`),
      epilogue: cleanLine(
        e.epilogue,
        300,
        isTh ? 'บทสรุปที่เกิดจากทุกการตัดสินใจของคุณ' : 'The conclusion shaped by your choices.',
      ),
      ...(minMeter !== undefined ? { minMeter } : {}),
    }
  })

  // Guarantee at least 2 endings from ending nodes or defaults
  const endingNodes = nodes.filter((n) => n.kind === 'ending')
  while (endings.length < 2) {
    const src = endingNodes[endings.length]
    const idx = endings.length + 1
    let slug = toSlugId(src?.id, `end-auto-${idx}`, 30)
    while (usedEndingIds.has(slug)) slug = `end-auto-${idx}-${usedEndingIds.size}`
    usedEndingIds.add(slug)
    endings.push({
      id: slug,
      title: cleanLine(src?.title, 60, isTh ? `ตอนจบที่ ${idx}` : `Ending ${idx}`),
      epilogue: cleanLine(
        src?.summary,
        300,
        isTh ? 'บทสรุปของเส้นทางที่คุณเลือกเดิน' : 'The finale of the path you chose.',
      ),
      ...(idx === 1 ? { minMeter: 4 } : {}),
    })
  }

  const candidate = {
    title: cleanLine(obj.title, 78, cleanLine(req.prompt, 46, isTh ? 'เรื่องราวบทใหม่' : 'New Story')),
    tagline: cleanLine(
      obj.tagline,
      138,
      isTh ? 'ทุกการตัดสินใจของคุณจะเปลี่ยนชะตากรรมของเรื่องนี้' : 'Every choice reshapes destiny.',
    ),
    synopsis: cleanLine(obj.synopsis, 580, cleanLine(req.prompt, 320, 'Interactive story')),
    worldPremise: cleanLine(
      obj.worldPremise,
      1800,
      cleanLine(req.prompt, 1200, 'Interactive world'),
    ),
    tone: cleanLine(obj.tone, 200, `${req.genre} · ${req.stylePreset}`),
    openingHook: cleanLine(
      obj.openingHook,
      260,
      isTh ? 'คืนนี้คุณจะเลือกเส้นทางไหน?' : 'Which path will you choose tonight?',
    ),
    cast,
    meters,
    nodes,
    endings,
  }
  const parsed = GeneratedOutline.safeParse(candidate)
  return parsed.success ? parsed.data : null
}

function initialTracks(): BuildTrackProgress[] {
  return [
    { stage: 'outline', status: 'pending' },
    { stage: 'cast_anchors', status: 'pending' },
    { stage: 'art_factory', status: 'pending' },
    { stage: 'act_scripts', status: 'pending' },
    { stage: 'voice_pair', status: 'pending' },
    { stage: 'quality_audit', status: 'pending' },
  ]
}

function styleBucketHint(preset: StoryBuildJobRequest['stylePreset']): string {
  if (preset === 'dark-gothic') return 'dark-gothic'
  if (preset === 'sepia-warm') return 'campus'
  if (preset === 'cinematic-real') return 'modern-real'
  if (preset === 'webtoon-sharp' || preset === 'light-novel') return 'manhwa'
  return 'all'
}

function pickCuratedBackdrop(
  hint: string,
  style: string,
  fallbackIndex: number,
): {
  id: string
  bgm?: string
  label: string
} {
  const byQuery = searchAssetCatalog({ bucket: 'backdrop', query: hint, limit: 5 })
  const pick =
    byQuery[0] ??
    searchAssetCatalog({ bucket: 'backdrop', style, limit: 12 })[fallbackIndex % 12] ??
    searchAssetCatalog({ bucket: 'backdrop', limit: 20 })[fallbackIndex % 20]
  return {
    id: pick?.id ?? 'backdrop.astra-grand-hall',
    ...(pick?.pairedBgmId ? { bgm: pick.pairedBgmId } : {}),
    label: pick?.labelTh ?? pick?.labelEn ?? 'Scene',
  }
}

function pickCuratedPortrait(
  style: string,
  idx: number,
  gender: 'female' | 'male' | 'neutral' = 'neutral',
): string {
  const hits = searchAssetCatalog({ bucket: 'character', style, limit: 24 })
  const fallback = searchAssetCatalog({ bucket: 'character', limit: 32 })
  const pool = hits.length > 0 ? hits : fallback
  const femaleRe =
    /selena|aria|mirei|linh|sari|luna|evelyn|hana|mei|yuna|rin|elena|nina|iris|chloe/i
  const maleRe = /caspian|kael|ren|dante|lucas|leo|jin|sora|kai|noah|ethan|alex|viktor|marcus/i
  const filtered =
    gender === 'female'
      ? pool.filter((x) => femaleRe.test(x.id) || femaleRe.test(x.labelEn))
      : gender === 'male'
        ? pool.filter((x) => maleRe.test(x.id) || maleRe.test(x.labelEn))
        : []
  const chosen = filtered.length > 0 ? filtered : pool
  return (
    chosen[idx % Math.max(1, chosen.length)]?.id ??
    (gender === 'male' ? 'cast.astra.caspian.neutral' : 'cast.astra.selena.neutral')
  )
}

function inferVoiceGender(
  gender: 'female' | 'male' | 'neutral',
  name: string,
  about: string,
): 'female' | 'male' | 'neutral' {
  if (gender === 'male' || gender === 'female') return gender
  const text = `${name} ${about}`.toLowerCase()
  if (
    /สารวัตร|นาย|คุณชาย|พี่ชาย|ท่านประธาน|พระราชา|ราชา|พ่อ|หนุ่ม|ชาย|mr\.|detective|prince|king|brother/i.test(
      text,
    )
  ) {
    return 'male'
  }
  return 'female'
}

function voiceForGender(
  gender: 'female' | 'male' | 'neutral',
  idx: number,
  name = '',
  about = '',
): string {
  const resolved = inferVoiceGender(gender, name, about)
  const female = ['speaker.linh', 'speaker.reyna', 'speaker.sari', 'speaker.maricel']
  const male = ['speaker.aiman', 'speaker.budi', 'speaker.gilang', 'speaker.wahyu']
  if (resolved === 'male') return male[idx % male.length] ?? 'speaker.aiman'
  return female[idx % female.length] ?? 'speaker.linh'
}

function hudPresetForGenre(
  genre: string,
  isSoul: boolean,
): 'clean' | 'romance' | 'mystery' | 'rpg' {
  if (isSoul) return 'clean'
  const g = genre.toLowerCase()
  if (
    g.includes('mystery') ||
    g.includes('court') ||
    g.includes('detective') ||
    g.includes('horror')
  )
    return 'mystery'
  if (g.includes('fantasy') || g.includes('action') || g.includes('rpg') || g.includes('isekai'))
    return 'rpg'
  return 'romance'
}

/** Splits node skeletons into <=chunkSize Act batches so large 16-36 node builds never hit single-shot token truncation. */
export function chunkNodesForActs<T>(items: readonly T[], chunkSize = 8): T[][] {
  const size = Math.max(1, chunkSize)
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size))
  }
  return out
}

async function generateActLinesForChunk(
  chunk: ReadonlyArray<{
    id: string
    act: number
    kind: string
    title: string
    summary: string
    directorBrief: string
    nextIds: string[]
  }>,
  worldTitle: string,
  castSummary: string,
  req: StoryBuildJobRequest,
  apiKey: string,
  fetchFn: typeof fetch,
): Promise<
  Map<
    string,
    {
      lines: Array<{ who?: string; say: string }>
      choices: Array<{
        id: string
        label: string
        nextNodeId: string
        meterDelta?: number
        reply?: string
      }>
    }
  >
> {
  const out = new Map<
    string,
    {
      lines: Array<{ who?: string; say: string }>
      choices: Array<{
        id: string
        label: string
        nextNodeId: string
        meterDelta?: number
        reply?: string
      }>
    }
  >()
  const res = await callOpenRouterChat(
    {
      feature: 'auto_build_act_writer',
      title: 'Excuse Podium Act Script Writer',
      models: ARCHITECT_MODELS,
      temperature: 0.75,
      maxTokens: 7500,
      timeoutMs: 42_000,
      responseFormat: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: [
            `You are writing rich interactive dialogue scripts in locale="${req.locale}" for "${worldTitle}".`,
            `Cast: ${castSummary}`,
            'Return STRICT JSON: { "scripts": [{ "nodeId": "...", "lines": [{"who?":"castId","say":"..."}], "choices": [{"id":"c1","label":"...","nextNodeId":"...","meterDelta":2,"reply":"..."}] }] }.',
            'Write 4-7 vivid spoken lines per node (narrator omits "who"). For non-ending nodes, connect choices to the node nextIds. Ending nodes have choices=[].',
          ].join('\n'),
        },
        {
          role: 'user',
          content: JSON.stringify(chunk),
        },
      ],
    },
    { apiKey, fetchFn },
  )
  if (!res) return out
  const parsed = extractJson(res.text)
  if (!parsed || typeof parsed !== 'object') return out
  const scripts = (parsed as { scripts?: unknown }).scripts
  if (!Array.isArray(scripts)) return out
  for (const item of scripts) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const nodeId = typeof rec.nodeId === 'string' ? rec.nodeId : ''
    if (!nodeId) continue
    const lines = Array.isArray(rec.lines)
      ? rec.lines
          .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
          .map((l) => ({
            ...(typeof l.who === 'string' && l.who.trim() ? { who: l.who.trim() } : {}),
            say: cleanLine(l.say, 300),
          }))
          .filter((l) => l.say.length > 0)
      : []
    const choices = Array.isArray(rec.choices)
      ? rec.choices
          .filter((ch): ch is Record<string, unknown> => Boolean(ch && typeof ch === 'object'))
          .map((ch, idx) => ({
            id: toSlugId(ch.id, `c-${idx + 1}`, 32),
            label: cleanLine(ch.label, 85),
            nextNodeId: typeof ch.nextNodeId === 'string' ? ch.nextNodeId : '',
            meterDelta: toFiniteNumber(ch.meterDelta, 2),
            ...(typeof ch.reply === 'string' && ch.reply.trim()
              ? { reply: cleanLine(ch.reply, 260) }
              : {}),
          }))
          .filter((ch) => ch.label.length > 0 && ch.nextNodeId.length > 0)
      : []
    if (lines.length >= 2) {
      out.set(nodeId, { lines, choices })
    }
  }
  return out
}

async function callArchitectLlm(
  req: StoryBuildJobRequest,
  apiKey: string,
  fetchFn: typeof fetch,
  logger?: AiGatewayLogger | undefined,
): Promise<z.infer<typeof GeneratedOutline> | null> {
  const pkg = BUILD_PACKAGES[req.packageId]
  const targetNodes = req.isSoulOnly
    ? 3
    : req.mode === 'expand_arc'
      ? 6
      : Math.min(24, Math.max(6, pkg.targetNodes))
  const targetCast = Math.min(6, (req.isSoulOnly ? 1 : pkg.includedCast) + req.extraCast)

  const systemPrompt = [
    'You are an award-winning interactive visual novel & manhwa saga director for Excuse Podium.',
    'Produce STRICT VALID JSON matching the exact requested structure. No markdown fences, no commentary.',
    `Write ALL dialogue, titles, synopses, quests, triggers, and choices in natural, vivid language for locale="${req.locale}".`,
    `Style preset: "${req.stylePreset}", Display mode: "${req.viewMode}", Genre: "${req.genre}", Audience: "${req.audience}"${req.gameplayStyle ? `, Gameplay focus: "${req.gameplayStyle}"` : ''}${req.proceduralSubStyle ? `, Procedural renderer: "${req.proceduralSubStyle}"` : ''}.`,
    req.visualDna
      ? `Creator uploaded a Visual Reference DNA: artStyle="${req.visualDna.artStyle}", lighting="${req.visualDna.lighting}", atmosphere="${req.visualDna.atmosphere}", characterNotes="${req.visualDna.characterNotes ?? ''}". Integrate this aesthetic organically.`
      : '',
    `Create ${targetCast} distinct, memorable characters and ${targetNodes} connected Event Graph nodes (1 prologue + branching main/side events + 2-3 distinct endings).`,
    'Every non-ending node MUST include 3-6 rich spoken lines (narrator lines omit "who", character lines use character id) and 2-3 meaningful choices whose nextNodeId points to another node id in the array.',
    'Ending nodes have kind="ending" and choices=[]. Ensure EVERY node is reachable from node 0 and at least 2 endings are reachable.',
    'JSON schema keys: { title, tagline, synopsis, worldPremise, tone, openingHook, cast:[{id,name,about,secret,voiceGender,visualWish}], meters:[{id,label,start,goal}], nodes:[{id,act,kind,title,summary,trigger,quest,directorBrief,backdropHint,lines:[{who?,say}],choices:[{id,label,nextNodeId,meterDelta,reply?}]}], endings:[{id,title,epilogue,minMeter?}] }.',
  ]
    .filter(Boolean)
    .join('\n')

  const userPrompt = [
    `Creator prompt:\n${req.prompt}`,
    req.prologueHint ? `\nCreator prologue hint:\n${req.prologueHint}` : '',
    '\nReturn valid JSON only.',
  ].join('\n')

  const useTwoStage = targetNodes > 12
  const gatewayRes = await callOpenRouterChat(
    {
      feature: useTwoStage ? 'auto_build_blueprint' : 'auto_build_outline',
      title: 'Excuse Podium Production Builder',
      models: ARCHITECT_MODELS,
      temperature: 0.72,
      maxTokens: 8000,
      timeoutMs: 45_000,
      responseFormat: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    },
    { apiKey, fetchFn, logger },
  )
  if (!gatewayRes) return null
  const normalized = normalizeRawOutline(extractJson(gatewayRes.text), req)
  if (!normalized) return null

  // Stage 2: For larger 16-36 node builds, enrich any thin nodes in <=8-node parallel Act chunks (concurrency 3).
  if (useTwoStage) {
    const thinNodes = normalized.nodes.filter((n) => n.lines.length < 4)
    if (thinNodes.length > 0) {
      const castSummary = normalized.cast.map((c) => `${c.id}(${c.name}): ${c.about}`).join(' | ')
      const chunks = chunkNodesForActs(
        thinNodes.map((n) => ({
          id: n.id,
          act: n.act,
          kind: n.kind,
          title: n.title,
          summary: n.summary,
          directorBrief: n.directorBrief,
          nextIds: n.choices.map((c) => c.nextNodeId),
        })),
        8,
      )
      const enriched = new Map<
        string,
        {
          lines: Array<{ who?: string; say: string }>
          choices: Array<{
            id: string
            label: string
            nextNodeId: string
            meterDelta?: number
            reply?: string
          }>
        }
      >()
      for (let i = 0; i < chunks.length; i += 3) {
        const batch = chunks.slice(i, i + 3)
        const results = await Promise.all(
          batch.map((ch) =>
            generateActLinesForChunk(ch, normalized.title, castSummary, req, apiKey, fetchFn),
          ),
        )
        for (const map of results) {
          for (const [k, v] of map.entries()) enriched.set(k, v)
        }
      }
      if (enriched.size > 0) {
        const validNodeIds = new Set(normalized.nodes.map((n) => n.id))
        for (const node of normalized.nodes) {
          const hit = enriched.get(node.id)
          if (!hit) continue
          node.lines = hit.lines.slice(0, 10)
          const safeChoices = hit.choices.filter((c) => validNodeIds.has(c.nextNodeId))
          if (node.kind !== 'ending' && safeChoices.length >= 2) {
            node.choices = safeChoices.slice(0, 4).map((c) => ({
              id: c.id,
              label: c.label,
              nextNodeId: c.nextNodeId,
              meterDelta: c.meterDelta ?? 2,
              ...(c.reply ? { reply: c.reply } : {}),
            }))
          }
        }
      }
    }
  }
  return normalized
}

export function buildFallbackOutline(req: StoryBuildJobRequest): z.infer<typeof GeneratedOutline> {
  const isTh = req.locale === 'th'
  const cleanPrompt = cleanLine(req.prompt, 1200)
  const shortTitle = cleanLine(req.prompt, 46)
  return {
    title: shortTitle || (isTh ? 'เรื่องราวบทใหม่ของคุณ' : 'Your Interactive World'),
    tagline: isTh
      ? 'ทุกการตัดสินใจของคุณจะเปลี่ยนชะตากรรมของเรื่องนี้'
      : 'Every choice reshapes the destiny of this world.',
    synopsis: cleanLine(
      cleanPrompt,
      320,
      isTh ? 'เรื่องราวแบบโต้ตอบที่คุณกำหนดตอนจบเองได้' : 'An interactive story shaped by your choices.',
    ),
    worldPremise: cleanLine(
      cleanPrompt,
      1200,
      isTh
        ? 'โลกเรื่องราวแบบโต้ตอบที่ตัวละครจดจำทุกการตัดสินใจของคุณ'
        : 'An interactive world where every decision leaves a mark.',
    ),
    tone: cleanLine(`${req.genre} · ${req.stylePreset}`, 200),
    openingHook: isTh
      ? 'สายตาคู่นั้นหยุดลงตรงหน้าคุณ — คืนนี้คุณจะเลือกเส้นทางไหน?'
      : 'Their eyes lock onto yours — which path will you choose tonight?',
    cast: [
      {
        id: 'lead-a',
        name: isTh ? 'ลินดา' : 'Lyra',
        about: isTh
          ? 'ตัวละครหลักผู้กุมความลับสำคัญและเฝ้าจับตาดูทุกคำพูดของคุณ'
          : 'A charismatic lead holding a secret who watches your every move.',
        voiceGender: 'female',
        visualWish: `Expressive lead character portrait for ${cleanLine(req.genre, 40)} story: ${cleanLine(cleanPrompt, 180)}`,
      },
      {
        id: 'lead-b',
        name: isTh ? 'ภีม' : 'Ren',
        about: isTh
          ? 'คู่แข่งหรือพันธมิตรลึกลับที่พร้อมเปลี่ยนเกมได้ทุกเมื่อ'
          : 'A sharp rival whose loyalty depends on your decisions.',
        voiceGender: 'male',
      },
    ],
    meters: [{ id: 'bond', label: isTh ? 'ความผูกพัน' : 'Bond', start: 0, goal: 6 }],
    nodes: [
      {
        id: 'ep-prologue',
        act: 0,
        kind: 'prologue',
        title: isTh ? 'บทนำ: จุดเริ่มต้นของโชคชะตา' : 'Prologue: First Encounter',
        summary: isTh ? 'การพบกันครั้งแรกที่จุดชนวนเรื่องราวทั้งหมด' : 'The fateful first meeting.',
        quest: isTh ? 'สร้างความประทับใจแรกและจับพิรุธอีกฝ่าย' : 'Make your first impression.',
        directorBrief: cleanLine(cleanPrompt, 500, 'Introduce the world and first turning point.'),
        backdropHint: req.genre,
        lines: [
          {
            say: isTh
              ? 'บรรยากาศรอบตัวเงียบลงชั่วขณะ เมื่อประตูบานใหญ่ค่อยๆ เปิดออก'
              : 'The room falls silent as the doors slowly open.',
          },
          {
            who: 'lead-a',
            say: isTh
              ? 'ไม่นึกเลยว่าจะได้เจอคุณที่นี่... พร้อมเริ่มต้นเรื่องราวของเราหรือยัง?'
              : 'I did not expect to see you here... are you ready to begin?',
          },
        ],
        choices: [
          {
            id: 'c-bold',
            label: isTh ? 'สบตาตรงๆ แล้วตอบกลับอย่างมั่นใจ' : 'Meet their gaze with confidence',
            nextNodeId: 'act1-spark',
            meterDelta: 3,
          },
          {
            id: 'c-cautious',
            label: isTh
              ? 'สังเกตท่าทีเงียบๆ ก่อนถามคำถามสำคัญ'
              : 'Observe quietly and ask a sharp question',
            nextNodeId: 'act1-secret',
            meterDelta: 1,
          },
        ],
      },
      {
        id: 'act1-spark',
        act: 1,
        kind: 'main',
        title: isTh ? 'ประกายไฟแรก' : 'First Spark',
        summary: isTh ? 'บทสนทนาที่ทำให้ระยะห่างเริ่มแคบลง' : 'Tension turns into intrigue.',
        directorBrief: 'Build chemistry and introduce the central dilemma.',
        backdropHint: 'cafe',
        lines: [
          {
            who: 'lead-a',
            say: isTh
              ? 'คำตอบแบบนั้น... น่าสนใจกว่าที่ฉันคิดไว้เยอะเลยนะ'
              : 'That answer is far more intriguing than I expected.',
          },
          {
            who: 'lead-b',
            say: isTh
              ? 'ระวังตัวไว้หน่อยก็ดี เกมนี้ไม่ได้ง่ายอย่างที่เห็นหรอก'
              : 'Stay sharp—this game is deeper than it looks.',
          },
        ],
        choices: [
          {
            id: 'c-trust',
            label: isTh ? 'ยื่นข้อเสนอร่วมมือกัน' : 'Offer an alliance',
            nextNodeId: 'act2-turning',
            meterDelta: 3,
          },
          {
            id: 'c-bluff',
            label: isTh ? 'ลองเชิงด้วยคำท้าทาย' : 'Test them with a daring bluff',
            nextNodeId: 'act2-turning',
            meterDelta: -2,
          },
        ],
      },
      {
        id: 'act1-secret',
        act: 1,
        kind: 'side',
        title: isTh ? 'เบาะแสที่ซ่อนอยู่' : 'Hidden Clue',
        summary: isTh ? 'ความลับเล็กๆ ที่อาจพลิกสถานการณ์' : 'A hidden clue surfaces.',
        directorBrief: 'Reveal an intriguing clue that raises stakes.',
        backdropHint: 'night',
        lines: [
          {
            say: isTh
              ? 'สายตาของคุณเหลือบไปเห็นรายละเอียดบางอย่างที่คนอื่นมองข้าม'
              : 'You notice a subtle detail everyone else missed.',
          },
          {
            who: 'lead-b',
            say: isTh
              ? 'ตาไวดีนี่... แต่ถ้ารู้เรื่องนี้แล้ว จะถอยกลับไม่ได้นะ'
              : 'Sharp eyes... once you know this, there is no turning back.',
          },
        ],
        choices: [
          {
            id: 'c-follow',
            label: isTh ? 'เดินหน้าสืบต่อทันที' : 'Press forward immediately',
            nextNodeId: 'act2-turning',
            meterDelta: 2,
          },
        ],
      },
      {
        id: 'act2-turning',
        act: 2,
        kind: 'main',
        title: isTh ? 'จุดเปลี่ยนครั้งสำคัญ' : 'The Turning Point',
        summary: isTh ? 'ทางแยกตัดสินชะตากรรมของความสัมพันธ์' : 'The pivotal crossroads.',
        directorBrief: 'Climax tension where the player chooses between heart and pride.',
        backdropHint: 'rooftop',
        lines: [
          {
            who: 'lead-a',
            say: isTh
              ? 'ถึงเวลาต้องเลือกแล้วล่ะ ว่าคุณจะเชื่อใจฉัน หรือเลือกเส้นทางของตัวเอง'
              : 'It is time to decide—do you trust me, or walk your own road?',
          },
        ],
        choices: [
          {
            id: 'c-end-true',
            label: isTh ? 'จับมือไว้แล้วก้าวไปด้วยกัน' : 'Take their hand and move forward together',
            nextNodeId: 'end-true',
            meterDelta: 3,
          },
          {
            id: 'c-end-twist',
            label: isTh ? 'เก็บความลับไว้แล้วพลิกเกมเอง' : 'Keep your secret and flip the board',
            nextNodeId: 'end-twist',
            meterDelta: -4,
          },
        ],
      },
      {
        id: 'end-true',
        act: 3,
        kind: 'ending',
        title: isTh ? 'ตอนจบหลัก: คำสัญญาใต้แสงดาว' : 'True Ending: Vow Under Starlight',
        summary: isTh ? 'ความไว้วางใจนำพาไปสู่บทใหม่ร่วมกัน' : 'Trust unlocks a new chapter together.',
        directorBrief: 'Deliver a warm, unforgettable payoff.',
        backdropHint: 'sunset',
        lines: [
          {
            who: 'lead-a',
            say: isTh
              ? 'ขอบคุณที่เชื่อใจฉัน... จากนี้ไปเรื่องราวของเราเพิ่งจะเริ่มต้นเท่านั้น'
              : 'Thank you for trusting me... our real story starts now.',
          },
        ],
        choices: [],
      },
      {
        id: 'end-twist',
        act: 3,
        kind: 'ending',
        title: isTh ? 'ตอนจบรอง: เงาแห่งชัยชนะ' : 'Alternate Ending: Shadow Gambit',
        summary: isTh
          ? 'คุณคุมเกมได้สำเร็จ แต่ทิ้งปริศนาไว้สำหรับภาคต่อ'
          : 'You win the board, leaving a mystery for Season 2.',
        directorBrief: 'Deliver a sharp, cliffhanger ending.',
        backdropHint: 'night',
        lines: [
          {
            who: 'lead-b',
            say: isTh
              ? 'ร้ายกาจสมคำล่ำลือ... คราวหน้าฉันจะไม่ยอมแพ้ง่ายๆ แน่'
              : 'Impressive move... next time I will not hold back.',
          },
        ],
        choices: [],
      },
    ],
    endings: [
      {
        id: 'end-true',
        title: isTh ? 'คำสัญญาใต้แสงดาว' : 'Vow Under Starlight',
        epilogue: isTh
          ? 'คุณและตัวละครหลักฝ่าฟันอุปสรรคและเปิดบทใหม่ไปด้วยกัน'
          : 'You overcame the trial together.',
        minMeter: 4,
      },
      {
        id: 'end-twist',
        title: isTh ? 'เงาแห่งชัยชนะ' : 'Shadow Gambit',
        epilogue: isTh
          ? 'คุณพลิกเกมด้วยไหวพริบและทิ้งปมใหญ่ไว้รอตอนต่อไป'
          : 'You flipped the game with pure wit.',
      },
    ],
  }
}

const STARTER_TIMING_MINIGAME_CODE = `function drawGame(ctx, g) {
  const w = g.width || 400, h = g.height || 300;
  ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h);
  const t = (g.ms || 0) * 0.0028;
  const cursor = 0.5 + 0.42 * Math.sin(t);
  const barX = w * 0.12, barY = h * 0.52, barW = w * 0.76, barH = 26;
  ctx.fillStyle = '#1e293b'; ctx.fillRect(barX, barY, barW, barH);
  ctx.fillStyle = '#22c55e'; ctx.fillRect(barX + barW * 0.38, barY, barW * 0.24, barH);
  ctx.fillStyle = '#facc15'; ctx.fillRect(barX + barW * cursor - 5, barY - 8, 10, barH + 16);
  ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('TAP IN GREEN ZONE', w * 0.5, h * 0.32);
  if (g.pointer && g.pointer.justDown) {
    const hit = cursor >= 0.38 && cursor <= 0.62;
    g.finish(hit ? 'win' : 'lose', hit ? 100 : 20);
  }
}`

function themeForRequest(req: StoryBuildJobRequest, useProcedural: boolean): StoryTheme {
  if (req.isSoulOnly || req.viewMode === 'chat-rp') {
    return { boxStyle: 'chat-phone', font: 'display', hudStyle: 'hidden' }
  }
  if (req.gameplayStyle === 'rpg-minigame' || req.proceduralSubStyle === 'pixel-2d') {
    return { boxStyle: 'retro-rpg', font: 'pixel', hudStyle: 'rpg-bars' }
  }
  if (req.gameplayStyle === 'mystery-phone' || req.genre === 'mystery') {
    return { boxStyle: 'courtroom', font: 'serif', hudStyle: 'gauge' }
  }
  if (req.genre === 'horror') {
    return { boxStyle: 'terminal', font: 'mono', hudStyle: 'minimal' }
  }
  if (useProcedural) {
    return { boxStyle: 'comic-bubble', font: 'comic', hudStyle: 'podium' }
  }
  return { boxStyle: 'vn-classic', font: 'display', hudStyle: 'hearts' }
}

export function compileOutlineToStory(
  outline: z.infer<typeof GeneratedOutline>,
  req: StoryBuildJobRequest,
  baseStory: CreatedStory | null,
  drawnCastMap: Map<string, string>,
  drawnCoverId: string | null,
): CreatedStory {
  const styleKey = styleBucketHint(req.stylePreset)
  const useProcedural =
    BUILD_PACKAGES[req.packageId].usesProcedural || req.stylePreset === 'procedural-3d'
  const procSub = req.proceduralSubStyle ?? 'blocky-3d'
  const generatedRigs: NonNullable<CreatedStory['rigs']> = []
  const generatedWidgets: NonNullable<CreatedStory['widgets']> = []

  if (useProcedural && procSub === 'custom-rig') {
    generatedRigs.push({
      id: 'rig-lead',
      name: cleanLine(outline.cast[0]?.name ?? 'Lead Rig', 40, 'Lead Rig'),
      code: STARTER_SANDBOX_RIG_CODE,
      knobs: [],
    })
  }
  if (req.gameplayStyle === 'rpg-minigame') {
    generatedWidgets.push({
      id: 'timing-duel',
      name: req.locale === 'th' ? 'ดวลจับจังหวะ' : 'Timing Challenge',
      kind: 'minigame',
      code: STARTER_TIMING_MINIGAME_CODE,
      knobs: [],
    })
  }

  const cast = outline.cast.map((c, idx) => {
    const resolvedGender = inferVoiceGender(c.voiceGender, c.name, c.about)
    const portrait =
      drawnCastMap.get(c.id) ??
      req.referenceAssetIds[idx] ??
      pickCuratedPortrait(styleKey, idx, resolvedGender)
    const safePortrait = portrait.startsWith('cas.')
      ? pickCuratedPortrait(styleKey, idx, resolvedGender)
      : portrait
    let visual: CreatedStory['cast'][number]['visual']
    if (useProcedural) {
      if (procSub === 'pixel-2d') {
        visual = {
          kind: 'pixel-2d' as const,
          palette: ['#1e1b4b', '#facc15', '#38bdf8', '#f8fafc'],
          archetype: idx === 0 ? 'hero' : 'detective',
          prop: idx === 0 ? 'sword' : 'flashlight',
        }
      } else if (procSub === 'stickman-2d') {
        visual = {
          kind: 'stickman-2d' as const,
          ink: '#111827',
          accent: idx === 0 ? '#f5b82e' : '#38bdf8',
          lineWidth: 5,
          headShape: 'circle',
          accessory: 'none',
          prop: 'none',
          style: 'clean',
          outfit: idx === 0 ? 'hoodie' : 'suit-tie',
          hair: 'spiky',
          eyeStyle: 'cartoon',
        }
      } else if (procSub === 'custom-rig') {
        visual = DEFAULT_ACTOR_VISUALS['custom-2d']('rig-lead')
      } else {
        visual = {
          kind: 'blocky-3d' as const,
          colors: {
            head: '#FFE7C2',
            torso: idx === 0 ? '#FFD23F' : '#4C7BF3',
            arms: '#2A2420',
            legs: '#14110F',
          },
          face: 'anime' as const,
          hat: 'none' as const,
          prop: idx === 0 ? ('sword' as const) : ('none' as const),
        }
      }
    }
    return {
      id: c.id,
      name: cleanLine(c.name, 40, `Cast ${idx + 1}`),
      portrait: safePortrait as CreatedStory['cast'][number]['portrait'],
      voice: voiceForGender(
        c.voiceGender,
        idx,
        c.name,
        c.about,
      ) as CreatedStory['cast'][number]['voice'],
      about: cleanLine(c.about, 200, 'Key story character'),
      ...(c.secret ? { secret: cleanLine(c.secret, 200) } : {}),
      ...(visual ? { visual } : {}),
    }
  })

  const castIds = new Set(cast.map((c) => c.id))
  const validNodeIds = new Set(outline.nodes.map((n) => n.id))
  const primaryMeterId = outline.meters[0]?.id ?? 'bond'
  const mediaAssets: StoryMediaAsset[] = []
  const seenMedia = new Set<string>()

  const scenes: CreatedStory['scenes'] = outline.nodes.map((node, idx) => {
    const pickedBg = pickCuratedBackdrop(node.backdropHint, styleKey, idx)
    if (!seenMedia.has(pickedBg.id)) {
      seenMedia.add(pickedBg.id)
      mediaAssets.push({
        id: `bg-${idx + 1}`,
        name: pickedBg.label.slice(0, 60),
        bucket: 'backdrop',
        assetId: pickedBg.id,
        ...(pickedBg.bgm ? { bgmAssetId: pickedBg.bgm } : {}),
        aiVisible: true,
      })
    }
    const validChoices = node.choices.filter(
      (ch) => validNodeIds.has(ch.nextNodeId) && ch.nextNodeId !== node.id,
    )
    const nextNode = outline.nodes[idx + 1]
    const isEndingNode = node.kind === 'ending' || (!nextNode && validChoices.length === 0)
    const lines = node.lines.map((l) => ({
      ...(l.who && castIds.has(l.who) ? { who: l.who } : {}),
      say: cleanLine(l.say, 320, '...'),
    }))
    const nextIdForMechanic = validChoices[0]?.nextNodeId ?? nextNode?.id ?? 'finish'
    const wantMinigameHere =
      req.gameplayStyle === 'rpg-minigame' &&
      !isEndingNode &&
      idx === Math.min(1, outline.nodes.length - 2) &&
      generatedWidgets.length > 0
    const after: CreatedStory['scenes'][number]['after'] = isEndingNode
      ? { kind: 'go', next: 'finish' }
      : wantMinigameHere
        ? {
            kind: 'minigame',
            prompt: cleanLine(
              node.quest || node.summary,
              140,
              req.locale === 'th' ? 'กดให้ตรงจังหวะสีเขียว!' : 'Hit the green zone!',
            ),
            widgetId: 'timing-duel',
            timerSec: 15,
            outcomes: {
              win: { next: nextIdForMechanic, change: { [primaryMeterId]: 2 } },
              lose: { next: nextIdForMechanic, change: { [primaryMeterId]: -1 } },
            },
          }
        : validChoices.length >= 2
          ? {
              kind: 'ask',
              prompt: cleanLine(node.quest || node.summary, 140, 'Choose your next move'),
              options: validChoices.slice(0, 4).map((ch) => ({
                id: ch.id,
                label: cleanLine(ch.label, 90, 'Continue'),
                next: ch.nextNodeId,
                change: { [primaryMeterId]: clampMeterLevel(ch.meterDelta) },
                ...(ch.reply ? { reply: { say: cleanLine(ch.reply, 320) } } : {}),
              })),
            }
          : { kind: 'go', next: nextIdForMechanic }

    const stageVisual: CreatedStory['scenes'][number]['stageVisual'] =
      useProcedural && procSub === 'blocky-3d'
        ? {
            kind: 'stage-3d',
            preset: req.genre.includes('mystery')
              ? 'courtroom'
              : req.genre.includes('school')
                ? 'classroom'
                : req.genre.includes('fantasy')
                  ? 'dungeon'
                  : 'rooftop',
            fog: 0.18,
            camera: 'wide',
            lighting: req.genre.includes('horror') ? 'noir' : 'day',
          }
        : undefined

    const clueThings: CreatedStory['scenes'][number]['things'] =
      req.gameplayStyle === 'mystery-phone' && idx === 0
        ? autoArrangeSceneThings([
            {
              id: 'clue-file',
              name: req.locale === 'th' ? 'แฟ้มหลักฐานลับ' : 'Hidden Case File',
              asset: 'backdrop.classroom-r301',
              note: cleanLine(
                outline.openingHook,
                200,
                req.locale === 'th'
                  ? 'เอกสารที่มีลายมือแก้ไขซ่อนอยู่'
                  : 'A tampered document with hidden handwriting.',
              ),
              x: 28,
              y: 54,
              size: 18,
              act: 'look',
            },
          ])
        : undefined

    return {
      id: node.id,
      name: cleanLine(node.title, 64, `Scene ${idx + 1}`),
      backdrop: pickedBg.id as CreatedStory['scenes'][number]['backdrop'],
      ...(stageVisual ? { stageVisual } : {}),
      ...(clueThings ? { things: clueThings } : {}),
      lines,
      after,
    }
  })

  const edges: Array<{ from: string; to: string; conditionHint?: string }> = []
  const edgeKeys = new Set<string>()
  for (let i = 0; i < outline.nodes.length; i++) {
    const n = outline.nodes[i]
    if (!n || n.kind === 'ending') continue
    const targets = n.choices
      .filter((c) => validNodeIds.has(c.nextNodeId) && c.nextNodeId !== n.id)
      .map((c) => ({ to: c.nextNodeId, hint: c.label }))
    const nextOutlineNode = outline.nodes[i + 1]
    if (targets.length === 0 && nextOutlineNode) {
      targets.push({ to: nextOutlineNode.id, hint: n.trigger ?? '' })
    }
    for (const t of targets) {
      const k = `${n.id}->${t.to}`
      if (edgeKeys.has(k)) continue
      edgeKeys.add(k)
      edges.push({
        from: n.id,
        to: t.to,
        ...(t.hint ? { conditionHint: t.hint.slice(0, 80) } : {}),
      })
    }
  }

  const startNodeId = outline.nodes[0]?.id ?? 'ep-prologue'
  const coverBackdrop = (drawnCoverId ??
    scenes[0]?.backdrop ??
    'backdrop.astra-grand-hall') as CreatedStory['scenes'][number]['backdrop']

  const sagaNodes = outline.nodes.map((n, idx) => ({
    id: n.id,
    act: n.act,
    kind: n.kind,
    title: n.title,
    summary: n.summary,
    directorBrief:
      n.directorBrief.length >= 12 ? n.directorBrief : `${n.directorBrief} — ${n.summary}`,
    exitCriteria:
      n.trigger || n.quest || 'Advance after player responds or completes the key choice.',
    minTurnsInNode: 1,
    maxTurnsInNode: n.kind === 'ending' ? 2 : 6,
    defaultBackdrop: scenes[idx]?.backdrop ?? coverBackdrop,
    timeOfDay: 'noon' as const,
    defaultBgmMood:
      req.genre.includes('dark') || req.genre.includes('horror')
        ? ('gothic-waltz' as const)
        : req.genre.includes('fantasy')
          ? ('academy' as const)
          : ('romance' as const),
    allowedCgIds: [] as string[],
    featuredCastIds: cast.slice(0, 2).map((c) => c.id),
    ...(n.kind === 'ending'
      ? { endingTone: (idx % 2 === 0 ? 'true' : 'good') as 'true' | 'good' }
      : {}),
  }))

  const castVoices = Object.fromEntries(
    cast.map((c, idx) => [
      c.id,
      {
        id: c.id,
        name: c.name,
        archetype: c.about.slice(0, 72) || 'Lead character',
        speechStyle: 'Expressive, natural dialogue faithful to the story tone.',
        sampleLines: [outline.openingHook.slice(0, 160)],
        hiddenMotive: c.secret || c.about.slice(0, 180) || 'Guards a quiet personal wish.',
        voiceId: c.voice ?? voiceForGender('female', idx),
        expressionAssets: { neutral: c.portrait },
      },
    ]),
  )

  const story: CreatedStory = {
    ...(baseStory ? { basedOn: baseStory.basedOn, follows: baseStory.follows } : {}),
    locale: req.locale,
    title: cleanLine(outline.title, 80, 'Interactive Story'),
    tagline: cleanLine(outline.tagline, 140, 'Every choice matters.'),
    synopsis: cleanLine(outline.synopsis, 600, 'Your story begins now.'),
    format: req.isSoulOnly
      ? 'chat-rp'
      : req.gameplayStyle === 'party'
        ? 'party-social'
        : req.gameplayStyle === 'mystery-phone'
          ? 'mystery-escape'
          : req.gameplayStyle === 'rpg-minigame'
            ? 'rpg-battle'
            : req.viewMode === 'novel'
              ? 'webtoon'
              : useProcedural
                ? 'viral-shorts'
                : 'anime-vn',
    theme: themeForRequest(req, useProcedural),
    ...(generatedRigs.length > 0 ? { rigs: generatedRigs } : {}),
    ...(generatedWidgets.length > 0 ? { widgets: generatedWidgets } : {}),
    mood: req.genre.includes('horror')
      ? 'spooky'
      : req.genre.includes('comedy')
        ? 'laugh'
        : req.genre.includes('action') || req.genre.includes('mystery')
          ? 'heat'
          : 'heart',
    cover: {
      who: cast[0]?.id,
      backdrop: coverBackdrop,
    },
    cast,
    meters: outline.meters.map((m) => ({
      id: m.id,
      label: cleanLine(m.label, 40, 'Bond'),
      start: clampMeterLevel(m.start),
      goal: clampMeterLevel(m.goal),
    })),
    scenes,
    endings: outline.endings.map((e, idx) => {
      const cleanEpilogue = cleanLine(e.epilogue, 320, 'The finale of your journey.')
      return {
        id: e.id,
        title: cleanLine(e.title, 80, `Ending ${idx + 1}`),
        text: cleanEpilogue,
        tone: (idx === 0 ? 'good' : 'secret') as 'good' | 'secret',
        lines: [{ say: cleanEpilogue }],
        ...(idx < outline.endings.length - 1 && typeof e.minMeter === 'number'
          ? {
              when: {
                meters: [{ id: primaryMeterId, min: clampMeterLevel(e.minMeter) }],
                picked: [],
              },
            }
          : {}),
      }
    }),
    words: { must: [], banned: [] },
    rules: { judge: 'ai', rounds: 3, strictness: 'normal' },
    remix: false,
    ...(req.soulConfig ? { soulConfig: req.soulConfig } : {}),
    styleBible: {
      preset: req.stylePreset,
      referenceAssetIds: req.referenceAssetIds,
      ...(req.visualDna ? { visualDna: req.visualDna } : {}),
      castAnchors: Object.fromEntries(cast.map((c) => [c.id, c.portrait])),
    },
    presentation: {
      viewMode: req.isSoulOnly ? 'chat-rp' : req.viewMode,
      castLayout: 'group',
      hudPreset: hudPresetForGenre(req.genre, req.isSoulOnly),
      showStatusToast: !req.isSoulOnly,
      reduceProtagonistSpeech: true,
      enableDice: req.genre.includes('rpg') || req.genre.includes('fantasy'),
      protagonistMode: 'custom',
      storyAiTier: 'balanced',
      voiceLanguage: req.locale,
      ...(req.isSoulOnly ? { isSoulOnly: true } : {}),
    },
    mediaAssets: mediaAssets.slice(0, 150),
    statusVars: [
      {
        id: primaryMeterId,
        label: outline.meters[0]?.label ?? 'Bond',
        kind: 'number',
        initialValue: String(outline.meters[0]?.start ?? 25),
        rules: 'Increases with empathy, wit, and brave choices.',
        isPrimary: true,
        showInHud: !req.isSoulOnly,
      },
    ],
    prologues: [
      {
        id: 'prologue-1',
        title: outline.nodes[0]?.title ?? 'Prologue',
        script: [
          `{bg::${mediaAssets[0]?.name ?? 'Scene'}}`,
          ...(outline.nodes[0]?.lines ?? []).map((l) =>
            l.who ? `${l.who}::"${l.say}"` : `"${l.say}"`,
          ),
        ].join('\n'),
        choices: (outline.nodes[0]?.choices ?? []).slice(0, 3).map((c) => c.label),
        quest: outline.nodes[0]?.quest ?? '',
      },
    ],
    saga: {
      worldBible: {
        premise:
          outline.worldPremise.length >= 20
            ? outline.worldPremise.slice(0, 1200)
            : `${outline.worldPremise} — ${outline.synopsis}`.slice(0, 1200),
        rules: [outline.tone.slice(0, 200)],
        toneTags: [req.genre.slice(0, 30), req.stylePreset.slice(0, 30)],
        writingStyle:
          req.viewMode === 'novel'
            ? 'light-novel'
            : req.stylePreset === 'dark-gothic'
              ? 'romance-dark'
              : req.stylePreset === 'webtoon-sharp'
                ? 'manhwa-action'
                : 'romance-slowburn',
        worldClock: { startTime: '18:30', startDayLabel: req.locale === 'th' ? 'วันที่ 1' : 'Day 1' },
      },
      eventGraph: {
        startNodeId,
        nodes: sagaNodes,
        edges,
      },
      castVoices,
      eventCgs: [],
      lorebook: [],
      presentation: {
        template:
          req.viewMode === 'novel' ? 'storybook' : req.isSoulOnly ? 'chat-drama' : 'cinema-vn',
        progressionMode: req.isSoulOnly ? 'none' : 'meters',
        relationshipMode: req.genre.includes('mystery') ? 'suspicion' : 'romance',
        showClock: !req.isSoulOnly,
        showInputBar: true,
        hudMeters: [],
      },
      sourceFormat: req.isSoulOnly
        ? 'chat-rp'
        : req.viewMode === 'novel'
          ? 'webtoon'
          : useProcedural
            ? 'viral-shorts'
            : 'anime-vn',
    },
  }

  return CreatedStory.parse(story)
}

/**
 * Executes the Autonomous 6-Stage Production Pipeline asynchronously,
 * persisting stage checkpoints and live progress into `story_build_jobs`.
 */
export async function runStoryBuildPipeline({
  jobId,
  storyId,
  userId,
  request,
  quotedCoins,
  coinHoldKey,
  pool,
  apiKey,
  walletStore,
  workshop,
  fetchFn = fetch,
  logger,
  onProgress,
}: {
  jobId: string
  storyId: string
  userId: string
  request: StoryBuildJobRequest
  quotedCoins: number
  coinHoldKey: string | null
  pool: Pool
  apiKey: string | undefined
  walletStore?: Pick<WalletStore, 'settleAiCoins'> | undefined
  workshop?: Workshop | undefined
  fetchFn?: typeof fetch
  logger?: AiGatewayLogger | undefined
  onProgress?: ((snapshot: StoryBuildJobSnapshot) => void) | undefined
}): Promise<void> {
  const tracks = initialTracks()
  const updateJob = async (
    status: StoryBuildJobSnapshot['status'],
    stage: BuildJobStage,
    extra?: { productionScore?: number; settledCoins?: number; errorCode?: string | null },
  ) => {
    const snap: StoryBuildJobSnapshot = {
      id: jobId,
      storyId,
      mode: request.mode,
      packageId: request.packageId,
      status,
      stage,
      quotedCoins,
      settledCoins: extra?.settledCoins ?? 0,
      tracks: tracks.map((t) => ({ ...t })),
      ...(typeof extra?.productionScore === 'number'
        ? { productionScore: extra.productionScore }
        : {}),
      errorCode: extra?.errorCode ?? null,
      updatedAt: new Date().toISOString(),
    }
    onProgress?.(snap)
    await withUserScope(pool, userId, (db) =>
      db.query(
        `UPDATE story_build_jobs
         SET status=$2, stage=$3, progress_json=$4::jsonb,
             production_score=COALESCE($5, production_score),
             settled_coins=COALESCE($6, settled_coins),
             error_code=$7, updated_at=now()
         WHERE id=$1 AND author_id=$8`,
        [
          jobId,
          status,
          stage,
          JSON.stringify(tracks),
          extra?.productionScore ?? null,
          extra?.settledCoins ?? null,
          extra?.errorCode ?? null,
          userId,
        ],
      ),
    ).catch(() => undefined)
  }

  const mark = (stage: BuildJobStage, status: BuildTrackProgress['status'], detail?: string) => {
    const t = tracks.find((x) => x.stage === stage)
    if (t) {
      t.status = status
      if (detail) t.detail = detail
    }
  }

  let settled = 0
  try {
    // Stage 1: Outline & World Bible
    mark('outline', 'running', 'Designing world bible & branching graph')
    await updateJob('running', 'outline')

    const existingRow = await withUserScope(pool, userId, (db) =>
      db.query<{ draft: unknown }>(
        'SELECT draft FROM created_stories WHERE id=$1 AND author_id=$2',
        [storyId, userId],
      ),
    )
    const baseStory = existingRow.rows[0]
      ? (CreatedStory.safeParse(existingRow.rows[0].draft).data ?? null)
      : null

    const llmOutline = apiKey ? await callArchitectLlm(request, apiKey, fetchFn, logger) : null
    const usedFallbackOutline = llmOutline === null
    if (usedFallbackOutline && apiKey) {
      logger?.warn?.(
        {
          jobId,
          storyId,
          packageId: request.packageId,
          quotedCoins,
        },
        'story_build_llm_fallback',
      )
    }
    const outline = llmOutline ?? buildFallbackOutline(request)

    mark(
      'outline',
      'done',
      usedFallbackOutline
        ? `Starter blueprint (${outline.nodes.length} nodes · 0 coins billed)`
        : `${outline.nodes.length} nodes · ${outline.cast.length} cast`,
    )

    // Stage 2: Cast Anchors (uses curated library or generates custom portraits for paid 2D tiers including 50-coin Souls)
    mark('cast_anchors', 'running', 'Locking character anchors')
    await updateJob('running', 'cast_anchors')
    const drawnCastMap = new Map<string, string>()
    let drawnCoverId: string | null = null

    const shouldDrawCustomArt =
      !usedFallbackOutline &&
      Boolean(workshop) &&
      quotedCoins >= 50 &&
      request.packageId !== 'procedural' &&
      request.packageId !== 'manual'

    if (shouldDrawCustomArt && workshop) {
      const stylePrompt =
        workshop.drawRules.stylePresets?.[request.stylePreset] ??
        'High-craft Korean romance-fantasy webtoon manhwa illustration.'
      const defaultModelId = workshop.drawRules.models[0]?.id ?? 'bytedance-seed/seedream-5-5'
      const primaryCast = outline.cast[0]

      // Render primary cast anchor + 3:4 key visual cover in parallel using valid UUID request_keys
      const drawCastTask = async () => {
        if (!primaryCast) return
        const castWish = cleanLine(
          `${stylePrompt} ${primaryCast.visualWish ?? `${primaryCast.name}, ${primaryCast.about}`}`,
          390,
        )
        const prepared = await workshop.drawer
          .prepare(userId, randomUUID(), {
            what: 'new',
            kind: 'character',
            name: cleanLine(primaryCast.name, 40, 'Lead'),
            wish: castWish,
            model: defaultModelId,
            refs: [],
          })
          .catch(() => null)
        if (!prepared) return
        if ('id' in prepared) {
          drawnCastMap.set(primaryCast.id, ownAsset(prepared.id, 'character'))
        } else {
          const outcome = await workshop.drawer.draw(prepared).catch(() => null)
          if (outcome && 'id' in outcome.result) {
            drawnCastMap.set(primaryCast.id, ownAsset(outcome.result.id, 'character'))
          }
        }
      }

      const drawCoverTask = async () => {
        const coverPrep = await workshop.drawer
          .prepare(userId, randomUUID(), {
            what: 'new',
            kind: 'place',
            name: cleanLine(`${outline.title.slice(0, 28)} Cover`, 40, 'Story Cover'),
            wish: cleanLine(
              `${stylePrompt} Key visual cover scene for: ${outline.tagline} ${outline.synopsis.slice(0, 140)}`,
              390,
            ),
            model: defaultModelId,
            refs: [],
          })
          .catch(() => null)
        if (!coverPrep) return
        if ('id' in coverPrep) {
          drawnCoverId = ownAsset(coverPrep.id, 'place')
        } else {
          const out = await workshop.drawer.draw(coverPrep).catch(() => null)
          if (out && 'id' in out.result) {
            drawnCoverId = ownAsset(out.result.id, 'place')
          }
        }
      }

      mark('art_factory', 'running', 'Rendering custom cast anchor & 3:4 cover')
      await updateJob('running', 'art_factory')
      await Promise.all([drawCastTask(), drawCoverTask()])

      mark(
        'cast_anchors',
        'done',
        drawnCastMap.size > 0 ? 'Custom anchor locked' : 'Curated anchors ready',
      )
      mark(
        'art_factory',
        'done',
        drawnCoverId ? 'Custom cover + free backdrops' : 'Curated backdrops matched',
      )
    } else {
      mark('cast_anchors', 'done', 'Curated / procedural anchors ready')
      mark('art_factory', 'done', 'Curated free backdrop & BGM library matched')
    }

    // Stage 4 & 5: Compile scripts, voices & media assets
    mark('act_scripts', 'running', 'Compiling branching dialogue & triggers')
    await updateJob('running', 'act_scripts')

    let freshCompiled: CreatedStory
    try {
      freshCompiled = compileOutlineToStory(outline, request, baseStory, drawnCastMap, drawnCoverId)
      const preCheck = evaluateProductionQuality(freshCompiled, {
        playtestPassed: true,
        safetyPassed: true,
      })
      if (!preCheck.aiAuditPassed) {
        // Auto-heal unreachable endings or disconnected choices from LLM output
        const healedEndings = freshCompiled.endings.map((e, idx) =>
          idx === 0
            ? {
                ...e,
                when: {
                  meters: [{ id: freshCompiled.meters[0]?.id ?? 'bond', min: 1 }],
                  picked: [],
                },
              }
            : { ...e, when: undefined },
        )
        const healed = CreatedStory.parse({ ...freshCompiled, endings: healedEndings })
        const healedCheck = evaluateProductionQuality(healed, {
          playtestPassed: true,
          safetyPassed: true,
        })
        freshCompiled = healedCheck.aiAuditPassed
          ? healed
          : compileOutlineToStory(
              buildFallbackOutline(request),
              request,
              baseStory,
              drawnCastMap,
              drawnCoverId,
            )
      }
    } catch {
      freshCompiled = compileOutlineToStory(
        buildFallbackOutline(request),
        request,
        baseStory,
        drawnCastMap,
        drawnCoverId,
      )
    }
    const compiled =
      request.mode === 'expand_arc' && baseStory?.saga && freshCompiled.saga
        ? (() => {
            const existingIds = new Set(baseStory.saga.eventGraph.nodes.map((n) => n.id))
            const suffix = Date.now().toString(36).slice(-4)
            const idMap = new Map<string, string>()
            for (const n of freshCompiled.saga.eventGraph.nodes) {
              idMap.set(n.id, existingIds.has(n.id) ? `${n.id}-${suffix}`.slice(0, 48) : n.id)
            }
            const nextAct = Math.max(...baseStory.saga.eventGraph.nodes.map((n) => n.act), 1) + 1
            const appendedNodes = freshCompiled.saga.eventGraph.nodes.map((n) => ({
              ...n,
              id: idMap.get(n.id) ?? n.id,
              act: Math.min(8, nextAct),
              kind: n.kind === 'prologue' ? ('main' as const) : n.kind,
            }))
            const appendedEdges = freshCompiled.saga.eventGraph.edges.map((e) => ({
              ...e,
              from: idMap.get(e.from) ?? e.from,
              to: idMap.get(e.to) ?? e.to,
            }))
            const anchorFrom =
              request.fromNodeId && existingIds.has(request.fromNodeId)
                ? request.fromNodeId
                : (baseStory.saga.eventGraph.nodes.at(-1)?.id ??
                  baseStory.saga.eventGraph.startNodeId)
            const firstNew = appendedNodes[0]?.id
            return CreatedStory.parse({
              ...baseStory,
              saga: {
                ...baseStory.saga,
                eventGraph: {
                  ...baseStory.saga.eventGraph,
                  nodes: [...baseStory.saga.eventGraph.nodes, ...appendedNodes].slice(0, 90),
                  edges: [
                    ...baseStory.saga.eventGraph.edges,
                    ...(firstNew ? [{ from: anchorFrom, to: firstNew }] : []),
                    ...appendedEdges,
                  ].slice(0, 240),
                },
              },
            })
          })()
        : freshCompiled
    mark('act_scripts', 'done', `${compiled.scenes.length} playable scenes`)

    mark('voice_pair', 'running', 'Pairing cast voices & ambient BGM')
    await updateJob('running', 'voice_pair')
    mark('voice_pair', 'done', `${compiled.cast.length} cast voices assigned`)

    // Stage 6: Deterministic Playability Guarantee + Automated Quality Audit (0-100 Score) + Persist Draft
    mark('quality_audit', 'running', 'Verifying playability, graph links & quality score')
    await updateJob('running', 'quality_audit')

    // Guarantee every fixed-outcome package compiles cleanly with zero dangling scene pointers or blank lines
    const validSceneIds = new Set(compiled.scenes.map((sc) => sc.id))
    const repairedScenes = compiled.scenes.map((sc, idx) => {
      const safeLines =
        sc.lines.length > 0
          ? sc.lines.map((ln) => ({ ...ln, say: ln.say.trim() || compiled.tagline || sc.name }))
          : [{ say: compiled.tagline || sc.name }]
      const fallbackNext = compiled.scenes[idx + 1]?.id ?? 'finish'
      if (sc.after.kind === 'go') {
        const next =
          sc.after.next === 'finish' || validSceneIds.has(sc.after.next)
            ? sc.after.next
            : fallbackNext
        return { ...sc, lines: safeLines, after: { ...sc.after, next } }
      }
      if (sc.after.kind === 'ask') {
        const options = sc.after.options.map((opt) => ({
          ...opt,
          next: opt.next === 'finish' || validSceneIds.has(opt.next) ? opt.next : fallbackNext,
        }))
        return { ...sc, lines: safeLines, after: { ...sc.after, options } }
      }
      return { ...sc, lines: safeLines }
    })
    const verifiedCompiled = CreatedStory.parse({ ...compiled, scenes: repairedScenes })

    const audit = evaluateProductionQuality(verifiedCompiled, {
      playtestPassed: true,
      safetyPassed: true,
    })
    await withUserScope(pool, userId, (db) =>
      db.query(
        `UPDATE created_stories
         SET draft=$3, rev=rev+1, ai_audit_passed=$4, production_score=$5,
             audit_report=$6::jsonb, audit_rev=rev+1, updated_at=now()
         WHERE id=$1 AND author_id=$2`,
        [
          storyId,
          userId,
          verifiedCompiled,
          audit.aiAuditPassed,
          audit.score,
          JSON.stringify(audit),
        ],
      ),
    )

    // Refund 100% if AI architect fell back to starter template (never charge coins for fallback!)
    settled = usedFallbackOutline ? 0 : quotedCoins
    mark(
      'quality_audit',
      'done',
      usedFallbackOutline
        ? `Starter draft ready (0 coins billed — AI busy)`
        : `Score ${audit.score}/100 (${audit.tier})`,
    )
    await updateJob('completed', 'done', {
      productionScore: audit.score,
      settledCoins: settled,
      errorCode: usedFallbackOutline && quotedCoins > 0 ? 'AI_FALLBACK_REFUNDED' : null,
    })
  } catch (err) {
    const code = err instanceof Error ? err.message.slice(0, 80) : 'BUILD_FAILED'
    await updateJob('failed', 'quality_audit', { settledCoins: 0, errorCode: code })
  } finally {
    if (coinHoldKey && quotedCoins > 0 && walletStore) {
      await walletStore.settleAiCoins(userId, coinHoldKey, settled).catch(() => undefined)
    }
  }
}

export function createBuildJobId(): string {
  return randomUUID()
}
