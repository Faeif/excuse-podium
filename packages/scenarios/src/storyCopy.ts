import {
  type CastPose,
  type CreatedScene,
  type CreatedStory,
  FINISH,
  type Locale,
  type SoloEpisode,
  type StoryOutcome,
} from '@ep/contracts'
import { getCase } from './cases.ts'
import { findsIn } from './finds.ts'
import { getPlay } from './plays.ts'
import {
  answerSwings,
  type Bilingual,
  type Context,
  contextOf,
  findWrittenStory,
  meterGoals,
  payoffLines,
  poseFor,
  type Swing,
} from './soloStory.ts'

const HEART = 'heart'
const CROWD = 'crowd'
const ENDING_TONES = {
  true_save: 'good',
  chaotic_save: 'funny',
  busted: 'bad',
  secret: 'secret',
} as const

const changeOf = (...swings: Swing[]) => ({
  [HEART]: swings.reduce((sum, { lead }) => sum + lead, 0),
  [CROWD]: swings.reduce((sum, { crowd }) => sum + crowd, 0),
})

function outcome(
  { t }: Context,
  who: string | undefined,
  said: Bilingual,
  pose: CastPose,
  next: string,
  ...swings: Swing[]
): StoryOutcome {
  return { change: changeOf(...swings), reply: { ...(who && { who }), say: t(said), pose }, next }
}

function actScene(context: Context, index: number, next: string): CreatedScene {
  const { episode, script, rules, t, field, lead } = context
  const chapter = episode.chapters[index] as SoloEpisode['chapters'][number]
  const things = findsIn(episode.id, context.locale).filter(({ act }) => act === index + 1)
  const scene = {
    id: chapter.id,
    name: field(chapter, 'locationHeader'),
    backdrop: chapter.backdropId,
    ...(things.length > 0 && { things: things.map(({ thing }) => thing) }),
    lines: [{ say: field(chapter, 'narration') }, { who: lead, say: field(chapter, 'leadLine') }],
  }
  if (chapter.choices.length === 0) return { ...scene, after: { kind: 'go', next } }
  const swings = answerSwings(chapter, rules.meterStep)
  const options = chapter.choices.map((choice, i) => {
    const swing = swings[i] as Swing
    const reaction = script.reactions[choice.id] as (typeof script.reactions)[string]
    const who = reaction.who === 'narrator' ? undefined : context[reaction.who]
    return {
      id: choice.id,
      label: field(choice, 'label'),
      tone: choice.tone,
      ...outcome(context, who, reaction, poseFor(swing), next, swing),
    }
  })
  const { believed, doubted } = rules.swings
  const [yes, no] = [script.believed[index], script.doubted[index]] as [Bilingual, Bilingual]
  const say = {
    to: lead,
    believed: outcome(context, lead, yes, 'roast-laugh', next, believed),
    doubted: outcome(context, lead, no, 'shocked-rage', next, doubted),
  }
  return { ...scene, after: { kind: 'ask', prompt: t(rules.copy.answer), options, say } }
}

/** Meeting one of the other two in private, and how they return the favour. */
function privateScenes(context: Context, role: 'ally' | 'gossip'): CreatedScene[] {
  const { episode, script, rules, t, field } = context
  const who = context[role]
  const talk = script[role]
  const [here, later] = [episode.chapters[2], episode.chapters[3]] as [
    SoloEpisode['chapters'][number],
    SoloEpisode['chapters'][number],
  ]
  const { rightOffer, wrongOffer } = rules.swings
  const payoff = rules.swings[`${role}Payoff`]
  const paysBack = `${role}-pays-back`
  const agrees = outcome(
    context,
    who,
    talk.right.reply,
    'roast-laugh',
    paysBack,
    rightOffer,
    payoff,
  )
  const refuses = outcome(context, who, talk.wrong.reply, 'facepalm-done', later.id, wrongOffer)
  const name = field(episode.cast[role === 'ally' ? 1 : 2], 'name')
  return [
    {
      id: `meet-${role}`,
      name: field(here, 'locationHeader'),
      backdrop: here.backdropId,
      lines: [{ who, say: t(talk.open) }],
      after: {
        kind: 'ask',
        prompt: t(rules.copy.offer).replace('{name}', name),
        options: [
          { id: `${role}-agrees`, label: t(talk.right.label), ...agrees },
          { id: `${role}-refuses`, label: t(talk.wrong.label), ...refuses },
        ],
        say: { to: who, believed: agrees, doubted: refuses },
      },
    },
    {
      id: paysBack,
      name: field(later, 'locationHeader'),
      backdrop: later.backdropId,
      lines: payoffLines(context, role),
      after: { kind: 'go', next: later.id },
    },
  ]
}

function crossroads({ episode, rules, t, field }: Context): CreatedScene {
  const [here, later] = [episode.chapters[2], episode.chapters[3]] as [
    SoloEpisode['chapters'][number],
    SoloEpisode['chapters'][number],
  ]
  const see = (index: 1 | 2) =>
    t(rules.copy.see).replace('{name}', field(episode.cast[index], 'name'))
  return {
    id: 'who-to-see',
    name: field(here, 'locationHeader'),
    backdrop: here.backdropId,
    lines: [{ say: t(rules.copy.whoToSee) }],
    after: {
      kind: 'ask',
      prompt: t(rules.copy.whoToSee),
      options: [
        { id: 'see-ally', label: see(1), next: 'meet-ally' },
        { id: 'see-gossip', label: see(2), next: 'meet-gossip' },
        { id: 'alone', label: t(rules.copy.alone), next: later.id },
      ],
    },
  }
}

function copiedEndings({ episode, script, field }: Context, goals: Swing): CreatedStory['endings'] {
  const { picks, via } = script.secret
  const when = {
    secret: { meters: [], picked: [...picks, ...(via ? [`${via}-agrees`] : [])] },
    true_save: { meters: [{ id: HEART, min: goals.lead }], picked: [] },
    chaotic_save: { meters: [{ id: CROWD, min: goals.crowd }], picked: [] },
    busted: undefined,
  }
  return (['secret', 'true_save', 'chaotic_save', 'busted'] as const).flatMap((kind) => {
    const ending = episode.endings.find((item) => item.kind === kind)
    if (!ending) return []
    return {
      id: kind.replace('_', '-'),
      title: field(ending, 'title'),
      text: field(ending, 'epilogue'),
      tone: ENDING_TONES[kind],
      lines: [],
      when: when[kind],
    }
  })
}

/** A built-in story in the creators' format, so anyone can start from one and change it. */
export function copyWrittenStory(id: string, locale: Locale): CreatedStory | null {
  const play = getPlay(id, locale)
  if (play) return play.story
  const written = findWrittenStory(id)
  if (!written) return getCase(id, locale)
  const context = contextOf(written.episode, written.script, locale)
  const { episode, script, rules, field } = context
  const { start, goals } = meterGoals(episode, rules)
  const { relationship, chapters } = episode
  const next = [chapters[1]?.id, chapters[2]?.id, 'who-to-see', chapters[4]?.id, FINISH]
  const acts = chapters.map((_, index) => actScene(context, index, next[index] ?? FINISH))
  return {
    locale,
    title: field(episode, 'title'),
    tagline: field(chapters[0] as SoloEpisode['chapters'][number], 'locationHeader'),
    cast: episode.cast.map((member) => ({
      id: member.id,
      name: field(member, 'name'),
      portrait: member.assetId,
      about: field(member, 'personality'),
      secret: field(member, 'secretTip'),
    })),
    meters: [
      {
        id: HEART,
        label: field(relationship, 'primaryLabel'),
        start: start.lead,
        goal: goals.lead,
      },
      {
        id: CROWD,
        label: field(relationship, 'secondaryLabel'),
        start: start.crowd,
        goal: goals.crowd,
      },
    ],
    scenes: [
      ...acts.slice(0, 3),
      crossroads(context),
      ...privateScenes(context, 'ally'),
      ...privateScenes(context, 'gossip'),
      ...acts.slice(3),
    ],
    endings: copiedEndings(context, goals),
    words: locale === 'th' ? episode.words : script.wordsEn,
    rules: { judge: 'ai', rounds: rules.talk.rounds, strictness: 'normal' },
    remix: true,
  }
}
