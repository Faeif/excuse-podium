import { STORY_PARTS, type StoryChange } from '@ep/contracts/story-tools'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { IconCheck, IconCopy } from '../../ui/StudioIcons.tsx'
import { PictureCard, PlanCard, PlayedCard, QuestionCard, SkillRow } from './Cards.tsx'
import type { AiEntry, Step, StopReason } from './chatLog.ts'
import { Fold } from './Fold.tsx'
import { Rich } from './Rich.tsx'

export interface AnswerActions {
  isLatest: (entry: AiEntry) => boolean
  /** Answers a question, or lets the AI start on its plan. */
  onReply: (text: string, mode?: 'auto') => void
  onUndo: (entry: AiEntry) => void
  onRetry: (entry: AiEntry) => void
  onShow: (change: StoryChange) => void
  onPlay: () => void
  onTopUp: () => void
  /** Opens/triggers 1-click confirmed publish flow when AI presents a Publish Confirmation Card. */
  onPublishNow?: (() => void) | undefined
  /** A small picture of what was changed. */
  pictureOf: (change: StoryChange) => ReactNode
}

const UNFINISHED = new Set<StopReason>(['budget', 'too-long', 'failed', 'stopped'])
const MANY_ROWS = 4

type Block = Exclude<Step, { kind: 'change' }> | { kind: 'changes'; changes: StoryChange[] }

/** Changes that follow each other are one list. */
function blocksOf(steps: readonly Step[]): Block[] {
  const blocks: Block[] = []
  for (const step of steps) {
    const last = blocks.at(-1)
    if (step.kind !== 'change') blocks.push(step)
    else if (last?.kind === 'changes') last.changes.push(step.change)
    else blocks.push({ kind: 'changes', changes: [step.change] })
  }
  return blocks
}

/** What the AI thought, said and did, in the order it happened. */
export function Answer({
  entry,
  isLast,
  onGoOn,
  ...actions
}: { entry: AiEntry; isLast: boolean; onGoOn: () => void } & AnswerActions) {
  const { t } = useTranslation('studio')
  const { steps, end } = entry
  const blocks = blocksOf(steps)
  const isWaiting = isLast && end !== undefined
  const why = end && end.why !== 'done' ? t(`chat.why.${end.why}`) : ''
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, i) => {
        const key = `${i}-${block.kind}`
        const isLive = !end && i === blocks.length - 1
        if (block.kind === 'thought') return <Thought key={key} thought={block} />
        if (block.kind === 'text') return <Rich key={key} text={block.text} />
        if (block.kind === 'changes')
          return <Changes key={key} changes={block.changes} isLive={isLive} {...actions} />
        if (block.kind === 'skill') return <SkillRow key={key} skill={block.skill} />
        if (block.kind === 'picture') return <PictureCard key={key} picture={block.picture} />
        if (block.kind === 'played') return <PlayedCard key={key} played={block.played} />
        if (block.kind === 'plan') {
          const plan =
            end?.why === 'done' && steps.some((s) => s.kind === 'change')
              ? {
                  ...block.plan,
                  steps: block.plan.steps.map((item) => ({ ...item, state: 'done' as const })),
                }
              : block.plan
          return <PlanCard key={key} plan={plan} isWaiting={isWaiting} onReply={actions.onReply} />
        }
        if (block.kind === 'publish_card')
          return (
            <div
              key={key}
              className="flex flex-col gap-3 rounded-card border border-marquee/40 bg-marquee/[0.08] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-small font-semibold text-cream">
                  {t('v4.publish.cardTitle')}
                </strong>
                <span className="rounded-pill bg-marquee/20 px-2.5 py-0.5 font-mono text-caption font-semibold text-marquee tabular-nums">
                  {block.score}/100 · {t(`v4.publish.tier_${block.tier}`)}
                </span>
              </div>
              {block.missingPolish.length > 0 && (
                <p className="text-caption text-cream/70">
                  {t('v4.publish.missingHint')}: {block.missingPolish.join(', ')}
                </p>
              )}
              {actions.onPublishNow && (
                <button
                  type="button"
                  onClick={actions.onPublishNow}
                  className="h-10 w-full cursor-pointer rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee text-small font-semibold text-ink transition-opacity hover:opacity-95"
                >
                  {t('v4.publish.confirmAndPlay')}
                </button>
              )}
            </div>
          )
        if (block.kind === 'ask')
          return (
            <QuestionCard
              key={key}
              questions={block.questions}
              isWaiting={isWaiting}
              onReply={actions.onReply}
            />
          )
        return null
      })}
      {!end && <Working entry={entry} />}
      {why && (
        <p role="alert" className="text-label font-bold text-marquee">
          {why}
        </p>
      )}
      {end && <Foot entry={entry} onGoOn={onGoOn} {...actions} />}
    </div>
  )
}

function Foot({
  entry,
  onGoOn,
  isLatest,
  onUndo,
  onRetry,
  onPlay,
  onTopUp,
}: { entry: AiEntry; onGoOn: () => void } & AnswerActions) {
  const { t } = useTranslation('studio')
  const { steps, end, order } = entry
  if (!end) return null
  const seconds = Math.round(end.ms / 1000)
  const hasChanged = steps.some(({ kind }) => kind === 'change')
  const canGoOn = UNFINISHED.has(end.why) && hasChanged
  return (
    <div className="flex flex-wrap items-center gap-2">
      {isLatest(entry) && (
        <>
          {end.why === 'no-coins' && (
            <Button size="sm" onClick={onTopUp}>
              {t('chat.topUp')}
            </Button>
          )}
          {canGoOn && (
            <Button size="sm" onClick={onGoOn}>
              {t('chat.goOn')}
            </Button>
          )}
          {hasChanged && (
            <>
              <Button
                size="sm"
                variant={canGoOn || end.why === 'no-coins' ? 'secondary' : 'primary'}
                onClick={onPlay}
              >
                {t('chat.play')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onUndo(entry)}>
                {t('chat.undo')}
              </Button>
            </>
          )}
          {order && (
            <Button size="sm" variant="ghost" onClick={() => onRetry(entry)}>
              {t('chat.retry')}
            </Button>
          )}
        </>
      )}
      {end.coins > 0 && (
        <span className="text-caption text-cream-dim tabular-nums">
          {end.model.replace(/^.*: /, '')} · {t('chat.coins', { count: end.coins })}
          {seconds > 0 && ` · ${t('chat.seconds', { count: seconds })}`}
        </span>
      )}
    </div>
  )
}

/** Shows its last lines while it is being thought, and folds away after that. */
function Thought({ thought }: { thought: Extract<Step, { kind: 'thought' }> }) {
  const { t } = useTranslation('studio')
  const [isOpen, setIsOpen] = useState(false)
  const { text, ms } = thought
  if (ms === undefined)
    return (
      <div className="flex max-h-20 flex-col justify-end overflow-hidden mask-t-from-40% border-l-2 border-cream/20 pl-3">
        <p className="whitespace-pre-wrap break-words text-label text-cream-dim">{text.trim()}</p>
      </div>
    )
  return (
    <Fold
      title={t('chat.thought', { count: Math.max(1, Math.round(ms / 1000)) })}
      isOpen={isOpen}
      onToggle={() => setIsOpen(!isOpen)}
    >
      <p className="whitespace-pre-wrap break-words border-l-2 border-cream/20 pl-3 text-label text-cream-dim">
        {text.trim()}
      </p>
    </Fold>
  )
}

/** Changing one thing five times is one line for the reader. */
function lastPerItem(changes: readonly StoryChange[]): StoryChange[] {
  const byItem = new Map<string, StoryChange>()
  for (const change of changes) {
    const key = `${change.part}:${change.id}`
    const first = byItem.get(key)
    const did = first?.did === 'added' && change.did === 'changed' ? 'added' : change.did
    byItem.set(key, { ...change, did })
  }
  return [...byItem.values()]
}

function CodeChangeBox({
  code,
  isLive,
  part,
}: {
  code: string
  isLive: boolean
  part: StoryChange['part']
}) {
  const { t } = useTranslation('studio')
  const [open, setOpen] = useState(() => isLive)
  const [copied, setCopied] = useState(false)
  const lineCount = code.split('\n').length
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore clipboard errors
    }
  }
  return (
    <div className="mx-2 mb-2 overflow-hidden rounded-md border border-cream/15 bg-ink">
      <div className="flex items-center justify-between gap-2 border-b border-cream/10 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-micro text-marquee hover:underline"
        >
          <span className="rounded-sm bg-marquee/15 px-1.5 py-0.5 text-marquee">
            {part === 'widget' ? 'WIDGET JS' : part === 'rig' ? 'RIG JS' : 'FX JS'}
          </span>
          <span className="text-cream/70 tabular-nums">
            {t('chat.code.lines', { count: lineCount })}
          </span>
          <span>{open ? t('chat.code.hide') : t('chat.code.show')}</span>
        </button>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex cursor-pointer items-center gap-1 rounded-sm px-1.5 py-0.5 text-micro text-cream/65 hover:bg-cream/10 hover:text-cream"
        >
          {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
          <span>{copied ? t('chat.code.copied') : t('chat.code.copy')}</span>
        </button>
      </div>
      {open && (
        <pre className="max-h-60 overflow-auto p-2.5 font-mono text-micro leading-relaxed text-cream/90 [scrollbar-width:thin]">
          <code>{code}</code>
        </pre>
      )}
    </div>
  )
}

function Changes({
  changes,
  isLive,
  onShow,
  pictureOf,
}: {
  changes: readonly StoryChange[]
  isLive: boolean
} & Pick<AnswerActions, 'onShow' | 'pictureOf'>) {
  const { t } = useTranslation('studio')
  const [wish, setWish] = useState<boolean | null>(null)
  const rows = lastPerItem(changes)
  const hasCode = rows.some((row) => Boolean(row.code))
  const summary = STORY_PARTS.flatMap((part) => {
    const count = rows.filter((row) => row.part === part).length
    return count > 0 ? [t(`chat.count.${part}`, { count })] : []
  }).join(' · ')
  const isOpen = wish ?? (isLive || hasCode || rows.length <= MANY_ROWS)
  return (
    <Fold
      title={
        <>
          <span aria-hidden="true" className="text-saved">
            ✓
          </span>
          {summary}
        </>
      }
      isOpen={isOpen}
      onToggle={() => setWish(!isOpen)}
    >
      <ul aria-label={t('chat.changes')} className="border-l-2 border-cream/20 pl-1">
        {rows.map((change) => (
          <li
            key={`${change.part}:${change.id}`}
            className="animate-arrive motion-reduce:animate-none"
          >
            <button
              type="button"
              disabled={change.did === 'removed'}
              onClick={() => onShow(change)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left text-label hover:bg-ink-soft focus-visible:outline-3 focus-visible:outline-cream disabled:pointer-events-none"
            >
              {pictureOf(change)}
              <span className="shrink-0 text-cream-dim">
                {t(`chat.did.${change.did}`)}
                {t(`chat.part.${change.part}`)}
              </span>
              <span className="min-w-0 truncate font-display font-bold">
                {change.part !== 'story' && change.name}
              </span>
            </button>
            {change.code && (
              <CodeChangeBox
                code={change.code}
                isLive={isLive || rows.length <= 2}
                part={change.part}
              />
            )}
          </li>
        ))}
      </ul>
    </Fold>
  )
}

const SECOND = 1000
const TOOLS = [
  'set_story',
  'set_theme',
  'put_character',
  'remove_character',
  'put_meter',
  'remove_meter',
  'put_scene',
  'remove_scene',
  'put_ending',
  'remove_ending',
  'put_thing',
  'remove_thing',
  'put_item',
  'remove_item',
  'put_effect',
  'remove_effect',
  'put_actor_rig',
  'remove_actor_rig',
  'put_widget',
  'remove_widget',
  'set_deals',
  'set_map',
  'set_old_lies',
  'set_world_bible',
  'upsert_cast_voice',
  'upsert_lore_entry',
  'upsert_event_node',
  'connect_event_edge',
  'register_event_cg',
  'set_manhwa_cover',
  'set_saga_openings',
  'upsert_saga_command',
  'set_node_video',
  'set_style_bible',
  'set_presentation',
  'put_cast_matrix_cell',
  'put_media_asset',
  'upsert_status_var',
  'set_prologue',
  'change_many',
  'audit_saga_graph',
  'prepare_publish_story',
  'search_assets',
  'direct_line',
  'plan_work',
  'ask_creator',
  'read_skill',
  'play_test',
  'suggest_next',
  'draw_picture',
  'draw_face',
  'film_clip',
  'show_clip',
] as const

/** What it is busy with right now, and for how long it has been at it. */
function Working({ entry: { doing, steps, since } }: { entry: AiEntry }) {
  const { t } = useTranslation('studio')
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), SECOND)
    return () => clearInterval(timer)
  }, [])
  const tool = TOOLS.find((name) => name === doing)
  const isThinking = steps.at(-1)?.kind !== 'text'
  return (
    <p className="flex items-center gap-2 text-label">
      <span role="status" className="animate-sheen text-sheen font-bold motion-reduce:animate-none">
        {tool ? t(`chat.doing.${tool}`) : t(isThinking ? 'chat.thinking' : 'chat.talking')}
      </span>
      <span aria-hidden="true" className="text-caption text-cream-dim tabular-nums">
        {t('chat.seconds', { count: Math.max(0, Math.round((now - since) / SECOND)) })}
      </span>
    </p>
  )
}
