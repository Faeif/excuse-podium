import {
  auditSagaGraph,
  ChatPlan,
  type ChatQuestion,
  ChatQuestions,
  type CreatedStory,
  evaluateProductionQuality,
  findStoryProblems,
  NextIdeas,
  playTest,
  SkillId,
  type StoryChatEvent,
} from '@ep/contracts'
import type { Skill } from '@ep/scenarios'
import { z } from 'zod'
import { searchAssetCatalog } from './assetCatalog.ts'

/** What the AI can do besides changing the story. */
const TALK_TOOLS = {
  plan_work: {
    description:
      'Show the creator what you are going to do, step by step, or how far you are: send the whole list again with the new states.',
    input: ChatPlan,
  },
  ask_creator: {
    description:
      'Ask the creator one to three questions with 2-6 options each. They can also answer in their own words. `several` lets them pick more than one; `picture` shows a character or place from the library. Your turn ends here.',
    input: z.object({ questions: ChatQuestions }).strict(),
  },
  read_skill: {
    description: 'Read what experienced writers know about one craft.',
    input: z.object({ skill: SkillId }).strict(),
  },
  play_test: {
    description:
      'Play the story as it is now a few hundred times with random answers. Shows how often each ending comes up and how much an average player reads and decides.',
    input: z.object({}).strict(),
  },
  audit_saga_graph: {
    description:
      'Audit the Saga Event-Graph DAG for unreachable nodes, dead ends, missing start node, invalid turn bounds, or unknown CG/cast references.',
    input: z.object({}).strict(),
  },
  read_scene: {
    description:
      'Progressive disclosure reader: inspect the full lines, choices, staging, and linked saga event node of one specific scene by id (use this on large 15-60 scene stories instead of asking for the whole JSON).',
    input: z.object({ id: z.string().min(1).max(64) }).strict(),
  },
  search_assets: {
    description:
      'Search 535+ free built-in backdrops, characters, props, BGM, SFX, and 3D stage presets by bucket, style, mood, timeOfDay, or keyword (0 coins). Always prefer this before drawing new generic scenes.',
    input: z
      .object({
        bucket: z
          .enum([
            'character',
            'backdrop',
            'situation_cg',
            'prop',
            'cover',
            'bgm',
            'sfx',
            'stage_3d',
          ])
          .optional(),
        style: z.string().max(32).optional(),
        mood: z.string().max(32).optional(),
        timeOfDay: z.string().max(24).optional(),
        query: z.string().max(80).optional(),
        limit: z.number().int().min(1).max(40).default(15),
      })
      .strict(),
  },
  prepare_publish_story: {
    description:
      'Run the full Production Quality Audit (0-100 score, graph reachability, visual/audio/safety readiness) and show a 1-click Publish Confirmation Card in chat so the creator can confirm publishing and immediately launch into their playable world. Call this when the creator asks to publish or when the story is ready.',
    input: z.object({}).strict(),
  },
  suggest_next: {
    description:
      'Offer the creator one to three things they could ask you for next, each a short order in their words and about this very story. Use it as the last thing, in the same reply as your closing words. Your turn ends here.',
    input: z.object({ ideas: NextIdeas }).strict(),
  },
} as const
type TalkToolName = keyof typeof TALK_TOOLS

export const talkTools = Object.entries(TALK_TOOLS).map(([name, tool]) => ({ name, ...tool }))
export const isTalkTool = (name: string): name is TalkToolName => Object.hasOwn(TALK_TOOLS, name)

interface TalkResult {
  /** What the AI reads. */
  answer: string
  event?: StoryChatEvent
  /** It is the creator's turn now. */
  isOver?: boolean
}
interface TalkContext {
  story: CreatedStory
  skills: Record<SkillId, Skill>
  hasPicture: (id: string) => boolean
  isPlanning: boolean
}

const drawnOnly = (questions: ChatQuestion[], hasPicture: (id: string) => boolean) =>
  questions.map((question) => ({
    ...question,
    options: question.options.map(({ picture, ...option }) =>
      picture && hasPicture(picture) ? { ...option, picture } : option,
    ),
  }))

const problemsOf = (story: CreatedStory) =>
  findStoryProblems(story)
    .map(({ code, at }) => `${at}: ${code}`)
    .join(', ')

function runPlayTest(story: CreatedStory): TalkResult {
  const problems = problemsOf(story)
  if (problems) return { answer: `it cannot be played yet: ${problems}` }
  const played = playTest(story)
  return { answer: JSON.stringify(played), event: { kind: 'played', played } }
}

export function runTalkTool(name: TalkToolName, rawInput: unknown, context: TalkContext) {
  const parsed = TALK_TOOLS[name].input.safeParse(rawInput)
  if (!parsed.success) return { answer: `not done: ${z.prettifyError(parsed.error)}` }
  return runners[name](parsed.data as never, context)
}

const runners: {
  [Name in TalkToolName]: (
    input: z.output<(typeof TALK_TOOLS)[Name]['input']>,
    context: TalkContext,
  ) => TalkResult
} = {
  plan_work: (plan, { isPlanning }) => ({
    answer: 'shown',
    event: { kind: 'plan', plan },
    isOver: isPlanning,
  }),
  ask_creator: ({ questions }, { hasPicture }) => ({
    answer: 'shown',
    event: { kind: 'ask', questions: drawnOnly(questions, hasPicture) },
    isOver: true,
  }),
  read_skill: ({ skill }, { skills }) => ({
    answer: skills[skill].text,
    event: { kind: 'skill', skill },
  }),
  play_test: (_, { story }) => runPlayTest(story),
  audit_saga_graph: (_, { story }) => ({
    answer: story.saga
      ? JSON.stringify(auditSagaGraph(story.saga))
      : 'no SagaSpec yet; call set_world_bible and upsert_event_node first',
  }),
  read_scene: ({ id }, { story }) => {
    const scene = story.scenes.find((s) => s.id === id)
    const node = story.saga?.eventGraph.nodes.find((n) => n.id === id)
    if (!scene && !node) {
      return {
        answer: `scene "${id}" not found; available ids: ${story.scenes.map((s) => s.id).join(', ')}`,
      }
    }
    const edges = story.saga?.eventGraph.edges.filter((e) => e.from === id || e.to === id) ?? []
    return {
      answer: JSON.stringify({ ...(scene ? { scene } : {}), ...(node ? { node } : {}), edges }),
    }
  },
  search_assets: (query) => {
    const hits = searchAssetCatalog(query).map((a) => ({
      id: a.id,
      bucket: a.bucket,
      style: a.style,
      mood: a.mood,
      time: a.timeOfDay,
      label: a.labelEn,
      ...(a.pairedBgmId ? { bgm: a.pairedBgmId } : {}),
      ...(a.poses ? { poses: Object.keys(a.poses) } : {}),
    }))
    return { answer: JSON.stringify({ count: hits.length, items: hits }) }
  },
  prepare_publish_story: (_, { story }) => {
    const report = evaluateProductionQuality(story)
    return {
      answer: JSON.stringify(report),
      event: {
        kind: 'publish_card',
        score: report.score,
        tier: report.tier,
        aiAuditPassed: report.aiAuditPassed,
        missingPolish: report.missingPolish,
      },
      isOver: true,
    }
  },
  suggest_next: ({ ideas }, { story, isPlanning }) =>
    problemsOf(story) && !isPlanning
      ? { answer: 'noted; first finish what still keeps the story from being played' }
      : { answer: 'shown', event: { kind: 'next', ideas }, isOver: true },
}
