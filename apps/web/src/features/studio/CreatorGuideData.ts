import {
  BOX_STYLES,
  DEVICE_KINDS,
  PROP_SLOTS,
  SKILL_IDS,
  STAGE_3D_PRESETS,
  STICKMAN_EYE_STYLES,
  STICKMAN_HAIR,
  STICKMAN_OUTFITS,
  TALK_MODES,
} from '@ep/contracts'
import { STORY_TOOLS } from '@ep/contracts/story-tools'

export type DocsSectionId =
  | 'overview'
  | 'connect-mcp'
  | 'visuals'
  | 'mechanics'
  | 'saga-canvas'
  | 'playground'
  | 'mcp-tools'
  | 'skills'
  | 'prompts'

export type ToolCategory = 'story' | 'saga' | 'media' | 'cast' | 'scenes' | 'items' | 'test'

const TOOL_CATEGORY_MAP: Record<string, ToolCategory> = {
  new_story: 'story',
  list_stories: 'story',
  open_story: 'story',
  set_story: 'story',
  set_theme: 'story',
  set_follows: 'story',
  set_openings: 'story',
  set_old_lies: 'story',
  set_map: 'story',
  set_deals: 'story',
  put_meter: 'story',
  remove_meter: 'story',
  set_world_bible: 'saga',
  upsert_cast_voice: 'saga',
  upsert_lore_entry: 'saga',
  upsert_event_node: 'saga',
  connect_event_edge: 'saga',
  register_event_cg: 'saga',
  set_manhwa_cover: 'saga',
  set_saga_openings: 'saga',
  upsert_saga_command: 'saga',
  set_node_video: 'saga',
  audit_saga_graph: 'saga',
  put_character: 'cast',
  remove_character: 'cast',
  put_actor_rig: 'cast',
  remove_actor_rig: 'cast',
  put_scene: 'scenes',
  remove_scene: 'scenes',
  direct_line: 'scenes',
  show_clip: 'scenes',
  put_ending: 'scenes',
  remove_ending: 'scenes',
  put_effect: 'scenes',
  remove_effect: 'scenes',
  put_thing: 'items',
  remove_thing: 'items',
  put_item: 'items',
  remove_item: 'items',
  put_widget: 'items',
  remove_widget: 'items',
  list_media_models: 'media',
  find_pictures: 'media',
  draw_picture: 'media',
  edit_picture: 'media',
  draw_face: 'media',
  film_clip: 'media',
  check_order: 'media',
  read_skill: 'test',
  play_test: 'test',
  change_many: 'test',
}

/** Strips raw markdown backticks & clips verbose LLM tool prompts into clean human-scannable docs summaries. */
function cleanToolSummary(raw: string): string {
  const firstSentence = raw.replaceAll('`', '').split(/\.(?:\s|$)/)[0] ?? raw
  return firstSentence.length > 150 ? `${firstSentence.slice(0, 147)}…` : `${firstSentence}.`
}

/** Extracts top-level parameter names cleanly from a Zod object schema without dumping raw internals. */
function extractParams(schema: unknown): { name: string; optional: boolean }[] {
  const shape = (schema as { shape?: Record<string, { isOptional?: () => boolean }> })?.shape
  if (!shape || typeof shape !== 'object') return []
  return Object.entries(shape).map(([name, field]) => ({
    name,
    optional: typeof field?.isOptional === 'function' ? field.isOptional() : true,
  }))
}

const EXTRA_MCP_TOOLS: readonly {
  name: string
  category: ToolCategory
  summary: string
  fullDescription: string
  params: { name: string; optional: boolean }[]
}[] = [
  {
    name: 'audit_saga_graph',
    category: 'saga',
    summary:
      'Audit a Saga Event-Graph DAG for unreachable nodes, dead ends, opening routes, slash commands, and unknown CG/cast references.',
    fullDescription:
      'Audit a Saga Event-Graph DAG for unreachable nodes, dead ends, opening routes, slash commands, and unknown CG/cast references before publishing.',
    params: [{ name: 'story_id', optional: false }],
  },
  {
    name: 'list_media_models',
    category: 'media',
    summary:
      'List all available image and video models with IDs, coin costs, max reference anchors (up to 4), and sound capabilities.',
    fullDescription:
      'List all available image and video models with IDs, coin costs, max reference anchors, and sound capabilities.',
    params: [],
  },
  {
    name: 'draw_picture',
    category: 'media',
    summary:
      'Generate a character sheet, backdrop, or Event CG with up to 4 reference anchors (like), aspect_ratio, and transparent toggle.',
    fullDescription:
      'Generate a character sheet, backdrop, or Event CG with up to 4 reference anchors, aspect_ratio, model choice, and idempotency_key.',
    params: [
      { name: 'kind', optional: false },
      { name: 'name', optional: false },
      { name: 'wish', optional: false },
      { name: 'like', optional: true },
      { name: 'aspect_ratio', optional: true },
      { name: 'transparent', optional: true },
      { name: 'model', optional: true },
    ],
  },
  {
    name: 'edit_picture',
    category: 'media',
    summary:
      'Iteratively refine an existing asset (source) with up to 3 extra reference anchors while preserving character identity.',
    fullDescription:
      'Iteratively refine an existing asset (source) with up to 3 extra reference anchors while preserving character identity.',
    params: [
      { name: 'source', optional: false },
      { name: 'name', optional: false },
      { name: 'wish', optional: false },
      { name: 'extra_refs', optional: true },
      { name: 'aspect_ratio', optional: true },
      { name: 'model', optional: true },
    ],
  },
  {
    name: 'draw_face',
    category: 'media',
    summary:
      'Generate an additional expression pose for an AI-drawn character while keeping hair and outfit geometry locked.',
    fullDescription:
      'Generate an additional expression pose for an AI-drawn character while keeping hair and outfit geometry locked.',
    params: [
      { name: 'portrait', optional: false },
      { name: 'pose', optional: false },
      { name: 'model', optional: true },
    ],
  },
  {
    name: 'film_clip',
    category: 'media',
    summary:
      'Render a short animated video cutscene from a start frame (place) with optional end_frame, duration_sec, and aspect_ratio.',
    fullDescription:
      'Render a short animated video cutscene from a start frame (place) with optional end_frame, duration_sec, and aspect_ratio.',
    params: [
      { name: 'place', optional: false },
      { name: 'name', optional: false },
      { name: 'wish', optional: false },
      { name: 'end_frame', optional: true },
      { name: 'duration_sec', optional: true },
      { name: 'aspect_ratio', optional: true },
      { name: 'model', optional: true },
    ],
  },
  {
    name: 'change_many',
    category: 'test',
    summary: 'Batch up to 30 story or Saga edits in a single atomic MCP tool call.',
    fullDescription: 'Batch up to 30 story or Saga edits in a single atomic MCP tool call.',
    params: [
      { name: 'story_id', optional: false },
      { name: 'steps', optional: false },
    ],
  },
  {
    name: 'play_test',
    category: 'test',
    summary: 'Simulate hundreds of randomized playthroughs to verify every ending is reachable.',
    fullDescription:
      'Simulate hundreds of randomized playthroughs to verify every ending is reachable.',
    params: [{ name: 'story_id', optional: false }],
  },
  {
    name: 'read_skill',
    category: 'test',
    summary: 'Load progressive craft guidance on demand for any genre, Saga, or visual pipeline.',
    fullDescription:
      'Load progressive craft guidance on demand for any genre, Saga, or visual pipeline.',
    params: [{ name: 'skill', optional: false }],
  },
]

export const MCP_TOOL_CATALOG = [
  ...Object.entries(STORY_TOOLS).map(([name, def]) => ({
    name,
    category: (TOOL_CATEGORY_MAP[name] ?? 'story') as ToolCategory,
    summary: cleanToolSummary(def.description),
    fullDescription: def.description.replaceAll('`', ''),
    params: extractParams(def.input),
  })),
  ...EXTRA_MCP_TOOLS,
]

export const ALL_SKILLS = SKILL_IDS
export const FEATURED_SAGA_SKILLS = new Set<string>([
  'light-novel-director',
  'saga-world-architect',
  'visual-consistency-pipeline',
])
export const ALL_3D_PRESETS = STAGE_3D_PRESETS
export const ALL_TALK_MODES = TALK_MODES
export const ALL_BOX_STYLES = BOX_STYLES
export const ALL_DEVICE_KINDS = DEVICE_KINDS
export const ALL_STICKMAN_OUTFITS = STICKMAN_OUTFITS
export const ALL_STICKMAN_HAIR = STICKMAN_HAIR
export const ALL_STICKMAN_EYES = STICKMAN_EYE_STYLES
export const ALL_PROPS = PROP_SLOTS

export interface DocsNavGroup {
  id: string
  labelKey:
    | 'guide.nav.groupStart'
    | 'guide.nav.groupBuild'
    | 'guide.nav.groupTools'
    | 'guide.nav.groupReference'
  items: readonly {
    id: DocsSectionId
    labelKey:
      | 'guide.nav.overview'
      | 'guide.nav.connectMcp'
      | 'guide.nav.visuals'
      | 'guide.nav.mechanics'
      | 'guide.nav.sagaCanvas'
      | 'guide.nav.playground'
      | 'guide.nav.prompts'
      | 'guide.nav.mcpTools'
      | 'guide.nav.skills'
    badge?: string
  }[]
}

export const DOCS_NAV_GROUPS: readonly DocsNavGroup[] = [
  {
    id: 'start',
    labelKey: 'guide.nav.groupStart',
    items: [
      { id: 'overview', labelKey: 'guide.nav.overview' },
      { id: 'connect-mcp', labelKey: 'guide.nav.connectMcp', badge: '60s' },
    ],
  },
  {
    id: 'build',
    labelKey: 'guide.nav.groupBuild',
    items: [
      { id: 'visuals', labelKey: 'guide.nav.visuals', badge: '2.5D/3D' },
      { id: 'mechanics', labelKey: 'guide.nav.mechanics' },
      { id: 'saga-canvas', labelKey: 'guide.nav.sagaCanvas', badge: 'Saga' },
    ],
  },
  {
    id: 'tools',
    labelKey: 'guide.nav.groupTools',
    items: [
      { id: 'playground', labelKey: 'guide.nav.playground', badge: 'Live' },
      { id: 'prompts', labelKey: 'guide.nav.prompts' },
    ],
  },
  {
    id: 'reference',
    labelKey: 'guide.nav.groupReference',
    items: [
      { id: 'mcp-tools', labelKey: 'guide.nav.mcpTools', badge: String(MCP_TOOL_CATALOG.length) },
      { id: 'skills', labelKey: 'guide.nav.skills', badge: String(ALL_SKILLS.length) },
    ],
  },
] as const

export const VALID_DOCS_SECTIONS = new Set<DocsSectionId>(
  DOCS_NAV_GROUPS.flatMap((g) => g.items.map((item) => item.id)),
)

export type McpClientId = 'claude' | 'cursor' | 'antigravity' | 'codex'

export function mcpClientSnippet(
  client: McpClientId,
  origin: string,
): { file: string; code: string } {
  const endpoint = `${origin}/api/mcp`
  if (client === 'cursor') {
    return {
      file: '.cursor/mcp.json',
      code: JSON.stringify({ mcpServers: { 'excuse-podium': { url: endpoint } } }, null, 2),
    }
  }
  if (client === 'antigravity') {
    return {
      file: '~/.gemini/config/mcp_config.json',
      code: JSON.stringify({ mcpServers: { 'excuse-podium': { serverUrl: endpoint } } }, null, 2),
    }
  }
  if (client === 'codex') {
    return {
      file: '~/.codex/config.toml',
      code: `[mcp_servers.excuse-podium]\nurl = "${endpoint}"\n`,
    }
  }
  return {
    file: 'claude_desktop_config.json',
    code: JSON.stringify({ mcpServers: { 'excuse-podium': { url: endpoint } } }, null, 2),
  }
}

export const STARTER_PROMPTS = [
  {
    id: 'saga60',
    titleKey: 'guide.prompts.saga60',
    bodyKey: 'guide.prompts.body.saga60',
    badge: '60-Node Saga · MCP v2',
  },
  {
    id: 'courtroom',
    titleKey: 'guide.prompts.courtroom',
    bodyKey: 'guide.prompts.body.courtroom',
    badge: 'courtroom · 2.5D Hybrid',
  },
  {
    id: 'coop-bomb',
    titleKey: 'guide.prompts.coopBomb',
    bodyKey: 'guide.prompts.body.coopBomb',
    badge: '2P Co-op · roleBriefs',
  },
  {
    id: 'stickman-boss',
    titleKey: 'guide.prompts.stickmanBoss',
    bodyKey: 'guide.prompts.body.stickmanBoss',
    badge: 'stickman-2d · viral-shorts',
  },
  {
    id: 'cyber-barista',
    titleKey: 'guide.prompts.cyberBarista',
    bodyKey: 'guide.prompts.body.cyberBarista',
    badge: 'pixel-2d · terminal',
  },
  {
    id: 'roblox-doors',
    titleKey: 'guide.prompts.robloxDoors',
    bodyKey: 'guide.prompts.body.robloxDoors',
    badge: 'Party >2 · blocky-3d',
  },
  {
    id: 'spyfall',
    titleKey: 'guide.prompts.spyfall',
    bodyKey: 'guide.prompts.body.spyfall',
    badge: 'Social Deduction · 3–16P',
  },
] as const

/** Generates a clean Markdown snapshot of the active docs view for Stripe-style "Copy for LLM". */
export function buildLlmMarkdownSummary(origin: string): string {
  const toolLines = MCP_TOOL_CATALOG.map(
    (t) =>
      `- \`${t.name}\` [${t.category}] (${t.params.map((p) => p.name).join(', ')}): ${t.summary}`,
  ).join('\n')
  return [
    '# Excuse Podium — Open Game Engine, Saga Canvas & MCP v2 Reference',
    '',
    `MCP Endpoint: ${origin}/api/mcp`,
    `Full Machine Spec: ${origin}/llms.txt`,
    '',
    '## Quickstart Steps',
    '1. Call `read_skill` (for Classic/Viral: game-mechanics, visual-styles, human-dialogue, viral-hooks; for Anime Sagas: saga-world-architect, light-novel-director, visual-consistency-pipeline).',
    '2. Inspect `list_media_models` before generating reference-locked cast sheets (`draw_picture`, `edit_picture`, `draw_face`, `film_clip`).',
    '3. Create story via `new_story` -> `set_story` (supports `remix` toggle) -> `set_world_bible` / `set_saga_openings` / `upsert_saga_command`.',
    '4. Batch up to 30 edits per call with `change_many` (nodes<=90, edges<=240, CGs<=60, lore<=80, scenes<=25, rigs/widgets<=10).',
    '5. Verify with `audit_saga_graph` (Sagas) or `play_test` (Classic) before publishing.',
    '',
    `## 3D Stages (${ALL_3D_PRESETS.length})`,
    ALL_3D_PRESETS.join(', '),
    '',
    `## Dialogue Themes (${ALL_BOX_STYLES.length})`,
    ALL_BOX_STYLES.join(', '),
    '',
    `## MCP Tools (${MCP_TOOL_CATALOG.length})`,
    toolLines,
    '',
    `## Skills (${ALL_SKILLS.length})`,
    ALL_SKILLS.join(', '),
  ].join('\n')
}
