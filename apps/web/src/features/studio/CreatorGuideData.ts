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
  | 'playground'
  | 'mcp-tools'
  | 'skills'
  | 'prompts'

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
      { id: 'mcp-tools', labelKey: 'guide.nav.mcpTools', badge: '26' },
      { id: 'skills', labelKey: 'guide.nav.skills', badge: '22' },
    ],
  },
] as const

export const VALID_DOCS_SECTIONS = new Set<DocsSectionId>(
  DOCS_NAV_GROUPS.flatMap((g) => g.items.map((item) => item.id)),
)

export type ToolCategory = 'story' | 'cast' | 'scenes' | 'items' | 'test'

const TOOL_CATEGORY_MAP: Record<string, ToolCategory> = {
  new_story: 'story',
  list_stories: 'story',
  read_story: 'story',
  set_story: 'story',
  set_theme: 'story',
  set_follows: 'story',
  put_meter: 'story',
  remove_meter: 'story',
  put_character: 'cast',
  remove_character: 'cast',
  put_actor_rig: 'cast',
  remove_actor_rig: 'cast',
  put_scene: 'scenes',
  remove_scene: 'scenes',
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
  read_skill: 'test',
  play_test: 'test',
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

export const MCP_TOOL_CATALOG = Object.entries(STORY_TOOLS).map(([name, def]) => ({
  name,
  category: (TOOL_CATEGORY_MAP[name] ?? 'story') as ToolCategory,
  summary: cleanToolSummary(def.description),
  fullDescription: def.description.replaceAll('`', ''),
  params: extractParams(def.input),
}))

export const ALL_SKILLS = SKILL_IDS
export const ALL_3D_PRESETS = STAGE_3D_PRESETS
export const ALL_TALK_MODES = TALK_MODES
export const ALL_BOX_STYLES = BOX_STYLES
export const ALL_DEVICE_KINDS = DEVICE_KINDS
export const ALL_STICKMAN_OUTFITS = STICKMAN_OUTFITS
export const ALL_STICKMAN_HAIR = STICKMAN_HAIR
export const ALL_STICKMAN_EYES = STICKMAN_EYE_STYLES
export const ALL_PROPS = PROP_SLOTS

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
    (t) => `- \`${t.name}\` (${t.params.map((p) => p.name).join(', ')}): ${t.summary}`,
  ).join('\n')
  return [
    '# Excuse Podium — Open Game Engine & MCP Reference',
    '',
    `MCP Endpoint: ${origin}/api/mcp`,
    `Full Machine Spec: ${origin}/llms.txt`,
    '',
    '## Quickstart Steps',
    '1. Call `read_skill` (game-mechanics, visual-styles, human-dialogue, viral-hooks, game-feel).',
    '2. Create story via `new_story` -> `set_story` (with `format`, `tags[]`, `mood`, `genre`) -> `set_theme`.',
    '3. Batch up to 30 edits per call with `change_many` (cast<=10, lines<=16, meters<=5, endings<=12, rigs/widgets<=10, code<=160KB).',
    '4. Add scenes with `stage-3d` presets, `stage-2d` coded worlds, and 16:9 1280x720 sandboxes (`taps`, `pointer`, `keys`, interactive `knobs[]`).',
    '5. Run `play_test` before publishing.',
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
