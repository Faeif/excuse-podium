import {
  advanceStory,
  BOND_LIMIT,
  beenFlag,
  type CastPose,
  deviceInWords,
  type EndingKeepsake,
  findNode,
  type GraphDeal,
  goneFlag,
  type HeldItem,
  held,
  isInBag,
  isLyingThere,
  LIE,
  matchesLiveWord,
  matchSliderRange,
  matchTextInput,
  meetsCondition,
  OLD_LIE_LIMITS,
  phoneInWords,
  placed,
  quoteLie,
  SOLO_MEMORY_LIMITS,
  type SoloBeat,
  type SoloMemory,
  type SoloRules,
  type SoloState,
  type SoloTalk,
  type SoloTurnRequest,
  type SoloTurnResponse,
  type StoryItem,
  type StoryNode,
  type StoryState,
  saysWholeWord,
  startStory,
  ToldBefore,
  type VoiceTone,
} from '@ep/contracts'
import type { SoloStory } from '@ep/scenarios'
import { type HeardExcuse, questionAt, type SoloReaction } from './soloJudge.ts'
import { checkSafeText } from './textSafety.ts'

type Verdict = NonNullable<SoloTurnResponse['verdict']>
type Move = SoloTurnRequest['move']
type SoloLine = Omit<SoloBeat, 'place'>
export type Ask = (heard: HeardExcuse) => Promise<SoloReaction | null>

/** How far the listener has to lean your way when the argument runs out. */
const NEEDED_SWAY = { easy: 0, normal: 1, strict: 2 } as const

const METER_MIDDLE = 50
/** Enough of a phone for a character to see what it is about. */
const SHOWN_PHONE_CHARS = 1500
const toMeter = (bond: number) => METER_MIDDLE + (bond * METER_MIDDLE) / BOND_LIMIT

/** The saved position does not fit the story, for example after an episode was rewritten. */
export class InvalidSoloMoveError extends Error {}

export function judgeExcuse(
  text: string,
  words: SoloStory['words'],
  usedWords: readonly string[],
  rules: SoloRules,
): Verdict {
  const banned = words.banned.find((word) => saysWholeWord(text, word))
  if (banned) return { believed: false, reason: 'banned-word', word: banned }
  if (text.length < rules.minExcuseChars) return { believed: false, reason: 'too-short' }
  if (words.must.length === 0) return { believed: true }
  const word = words.must.find((item) => !usedWords.includes(item) && matchesLiveWord(text, item))
  return word ? { believed: true, word } : { believed: false, reason: 'no-word' }
}

function decisionAt(story: SoloStory, state: SoloState) {
  const node = story.nodes.find(({ id }) => id === state.nodeId)
  const known = [...story.cast, ...(story.meters ?? [])]
  const matches =
    Object.keys(state.bonds).length === known.length &&
    known.every(({ id }) => state.bonds[id] !== undefined)
  const question = questionAt(node)
  if (!question || !matches) throw new InvalidSoloMoveError()
  return question
}

type Decision = ReturnType<typeof decisionAt>
type Heard = {
  usedWords: string[]
  reply?: string
  tone?: VoiceTone | null | undefined
  leansTo?: number | null | undefined
  outcomeId?: string | null | undefined
  noted?: SoloMemory | undefined
  /** What they were talked into handing over. */
  deal?: number | undefined
} & ({ verdict: Verdict; talk?: undefined } | { verdict?: undefined; talk: SoloTalk })

/** Everything there is in a story, wherever it lies. */
function itemOf({ places, items = [] }: SoloStory, id: string | undefined): StoryItem | undefined {
  const all = [...items, ...places.flatMap(({ things = [] }) => things)]
  const found = id ? all.find((item) => item.id === id) : undefined
  if (!found) return undefined
  const { name, asset, note, as, phone, device, action, tool } = found
  return { id: found.id, name, asset, note, as, phone, device, action, tool }
}
const heldOf = (story: SoloStory, id: string | undefined): HeldItem | undefined => {
  const item = itemOf(story, id)
  return item && held(item)
}

/** Players can only hold up what they have found and still have. */
export function shownThing(
  story: SoloStory,
  { show, state }: { show?: string | undefined; state: Pick<SoloState, 'clues' | 'flags'> },
) {
  if (!show || !isInBag(state, show)) return undefined
  const thing = itemOf(story, show)
  if (!thing) return undefined
  const { name, note = '', phone, device } = thing
  const read = device
    ? deviceInWords(device).slice(0, SHOWN_PHONE_CHARS)
    : phone
      ? phoneInWords(phone).slice(0, SHOWN_PHONE_CHARS)
      : ''
  return { name, note: [note, read].filter(Boolean).join('\n') }
}

/** What the listener makes a note of, unless somebody knows it already. */
function newNote(
  story: SoloStory,
  { state: { nodeId, memory = [] }, near }: Extract<Move, { kind: 'say' }>,
  fact: string | null | undefined,
): SoloMemory | undefined {
  const to = questionAt(story.nodes.find(({ id }) => id === nodeId))?.say?.to
  if (!fact || !to || memory.some((entry) => entry.fact === fact)) return undefined
  const heard = near?.filter((id) => id !== to && story.cast.some((member) => member.id === id))
  return { to, fact, ...(heard && { heard }) }
}

/** Whoever the player pulled aside at this very question, if they have not spoken up yet. */
const witnessOf = ({ nodeId, pact }: SoloState) =>
  pact && pact.at === nodeId && !pact.done ? pact : undefined

/** The oldest claims are forgotten first. */
const withNote = (memory: readonly SoloMemory[] = [], noted?: SoloMemory) =>
  (noted ? [...memory, noted] : [...memory]).slice(-SOLO_MEMORY_LIMITS.entries)

const MAX_USED = 20
const proofMark = (thing = '') => `+${thing}`.slice(0, 32)

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

/** What the character in front of the player could hand over right now. */
function dealsWithListener(story: SoloStory, state: SoloState) {
  const node = questionAt(story.nodes.find(({ id }) => id === state.nodeId))
  return (node?.deals ?? []).flatMap((deal, index) =>
    deal.who === node?.say?.to && meetsCondition(state, deal.needs) ? [{ deal, index }] : [],
  )
}

/** A deal the way its character thinks of it. */
function offerInWords(story: SoloStory, { wants, gives, price, reply }: GraphDeal) {
  const meter = story.meters?.find(({ id }) => id === price?.meter)
  return {
    youGive: itemOf(story, gives)?.name,
    youGet: itemOf(story, wants)?.name ?? (price && meter && `${price.amount} ${meter.label}`),
    youThenSay: reply?.say,
  }
}

/** One round of the argument: the rules and the character's reply together move the listener. */
async function hearExcuse(
  story: SoloStory,
  move: Extract<Move, { kind: 'say' }>,
  rules: SoloRules,
  ask: Ask,
): Promise<Heard> {
  const { rounds, winAt, maxSway, wordBonus } = rules.talk
  const { usedWords, talk = { said: [], sway: 0 } } = move.state
  const ruling = judgeExcuse(move.text, story.words, usedWords, rules)
  const mustDoubt = ruling.reason === 'banned-word'
  const { judge = 'ai', strictness = 'normal' } = story.rules ?? {}
  const shown = shownThing(story, move)
  const open = dealsWithListener(story, move.state)
  // Proof convinces once; holding up the same thing again is only talk.
  const proof =
    shown && !usedWords.includes(proofMark(move.show)) ? proofMark(move.show) : undefined
  const heardBy = judge === 'ai' ? ask : () => null
  const pact = witnessOf(move.state)
  const witness = pact && {
    name: story.cast.find(({ id }) => id === pact.who)?.name ?? pact.who,
    asked: pact.asked,
    says: pact.line,
    isLoyal: pact.keeps,
  }
  const reaction = await heardBy({
    nodeId: move.state.nodeId,
    excuse: move.text,
    before: talk.said,
    lastChance: talk.said.length + 1 >= rounds,
    mustDoubt,
    shown,
    memory: move.state.memory,
    name: move.name,
    toldBefore: move.state.before,
    witness,
    couldGive: open.map(({ deal }) => offerInWords(story, deal)),
  })
  const word = ruling.believed ? ruling.word : undefined
  const heard = {
    usedWords: [...usedWords, ...(word ? [word] : []), ...(proof ? [proof] : [])].slice(-MAX_USED),
    ...(reaction && {
      reply: reaction.line,
      tone: reaction.tone,
      leansTo: reaction.leansTo,
      outcomeId: reaction.outcomeId,
      noted: newNote(story, move, reaction.remember),
    }),
  }
  if (mustDoubt) return { ...heard, verdict: ruling }
  // Without an AI to judge, a proper try is enough to be handed what they were waiting to give.
  const unheard =
    !reaction && ruling.reason !== 'too-short' ? open.find(({ deal }) => deal.byTalk) : undefined
  const agreed = reaction?.deal != null ? open[reaction.deal] : unheard
  if (agreed) {
    const { reply = '...' } = { reply: reaction?.line ?? agreed.deal.reply?.say }
    const said = [...talk.said, { you: move.text, them: reply }].slice(-rounds)
    return { ...heard, deal: agreed.index, talk: { said, sway: talk.sway } }
  }
  const backing = pact ? (pact.keeps ? 1 : -1) : 0
  if (!reaction) {
    if (talk.sway + backing > 0 || proof) return { ...heard, verdict: { believed: true } }
    return {
      ...heard,
      verdict: backing < 0 ? { believed: false, reason: 'not-convincing' } : ruling,
    }
  }

  const moved =
    clamp(Math.round(reaction.sway), maxSway) +
    (word ? wordBonus : 0) +
    (proof ? wordBonus : 0) +
    backing
  const sway = clamp(talk.sway + moved, winAt)
  const said = [...talk.said, { you: move.text, them: reaction.line }]
  const decisionNode = questionAt(story.nodes.find(({ id }) => id === move.state.nodeId))
  const declaredOutcomes = decisionNode?.say?.outcomes
  if (reaction.outcomeId && declaredOutcomes?.some(({ id }) => id === reaction.outcomeId)) {
    const idx = declaredOutcomes.findIndex(({ id }) => id === reaction.outcomeId)
    return {
      ...heard,
      verdict: { believed: idx === 0 || sway >= NEEDED_SWAY[strictness], ...(word && { word }) },
    }
  }
  if (Math.abs(sway) < winAt && said.length < rounds) return { ...heard, talk: { said, sway } }
  return {
    ...heard,
    verdict:
      sway >= NEEDED_SWAY[strictness]
        ? { believed: true, ...(word && { word }) }
        : { believed: false, reason: 'not-convincing' },
  }
}

function placeOf(story: SoloStory, placeId: string): SoloBeat['place'] {
  const place = story.places.find(({ id }) => id === placeId)
  if (!place) throw new RangeError(`unknown place ${placeId}`)
  const { name, backdrop, stageVisual, things, dark } = place
  return {
    name,
    backdrop,
    ...(stageVisual && { stageVisual }),
    ...(things && { things: things.map(placed) }),
    ...(dark && { dark }),
  }
}

/** Plays every scene up to the next thing the player has to decide. */
function playScenes(story: SoloStory, from: StoryState) {
  const beats: SoloBeat[] = []
  let state = from
  let node = findNode(story, state.nodeId)
  while (node.kind === 'scene') {
    const place = placeOf(story, node.place)
    beats.push(...node.lines.map((line) => ({ ...line, place })))
    state = advanceStory(story, state, { kind: 'next' })
    node = findNode(story, state.nodeId)
  }
  return { beats, state, node }
}

type Needs = GraphDeal['needs']

/** What would be enough, if it is all to be found around here. Searching does not ask the server. */
function missingHere(state: StoryState, needs: Needs, here: readonly string[]) {
  const missing = needs?.allClues?.filter((id) => !state.clues.includes(id)) ?? []
  const isHere = missing.length > 0 && missing.every((id) => here.includes(id))
  return isHere && meetsCondition({ ...state, clues: [...state.clues, ...missing] }, needs)
    ? { missing }
    : undefined
}

/** Deals that can be seen: one for which the story asks more first stays a secret. */
function dealsHere(
  story: SoloStory,
  deals: readonly GraphDeal[] = [],
  state: StoryState,
  here: readonly string[],
) {
  return deals.flatMap((deal) => {
    const { id, who, wants, gives, price, byTalk, needs } = deal
    const { allClues = [], allBonds = [], ...asked } = needs ?? {}
    // What it costs is shown before the player can pay it; what the story wants first is not.
    const first = {
      ...asked,
      ...(allClues.some((clue) => clue !== wants) && {
        allClues: allClues.filter((clue) => clue !== wants),
      }),
      ...(allBonds.length > (price ? 1 : 0) && {
        allBonds: price ? allBonds.slice(0, -1) : allBonds,
      }),
    }
    if (!meetsCondition(state, first)) return []
    const meter = story.meters?.find((one) => one.id === price?.meter)
    const wanted = heldOf(story, wants)
    const given = heldOf(story, gives)
    return [
      {
        id,
        who: story.cast.find((member) => member.id === who)?.name ?? who,
        ...(wanted && { wants: wanted }),
        ...(given && { gives: given }),
        ...(price && meter && { price: { label: meter.label, amount: price.amount } }),
        ...(byTalk && { byTalk }),
        canPay: meetsCondition(state, needs),
        ...missingHere(state, needs, here),
      },
    ]
  })
}

function mapFrom(
  story: SoloStory,
  { ways, place: here }: Decision,
  state: StoryState,
  around: readonly string[],
) {
  const onMap = ways?.filter(({ door }) => !door) ?? []
  if (onMap.length === 0 || !here) return undefined
  const placeAt = (id: string) => story.places.find((place) => place.id === id)
  const all = [{ place: here, needs: undefined }, ...onMap]
  return story.places.flatMap(({ id }) => {
    const way = all.find(({ place }) => place === id)
    const place = placeAt(id)
    if (!way || !place) return []
    const isHere = id === here
    return [
      {
        to: id,
        name: place.name,
        backdrop: place.backdrop,
        isHere,
        isOpen: isHere || meetsCondition(state, way.needs),
        ...missingHere(state, way.needs, around),
        isNew: !isHere && !state.flags.includes(beenFlag(id.replace(/^s-/, ''))),
      },
    ]
  })
}

const KEEPSAKE_POOL = [
  { asset: 'prop.gold-star-mug', th: 'แก้วกาแฟดาวทอง', en: 'Gold-star coffee mug' },
  { asset: 'prop.green-cream-tube', th: 'หลอดยาหม่องเขียว', en: 'Green ointment tube' },
  { asset: 'prop.pink-lighter', th: 'ไฟแช็กสีชมพู', en: 'Pink lighter' },
  { asset: 'prop.cassette-tape', th: 'ตลับเทปคาสเซต', en: 'Cassette tape' },
  { asset: 'prop.elephant-hat', th: 'หมวกลายช้าง', en: 'Elephant bucket hat' },
  { asset: 'prop.pomelo', th: 'ส้มโอผูกเชือก', en: 'Tied pomelo' },
  { asset: 'prop.yellow-card', th: 'ใบเหลืองกรรมการ', en: 'Referee yellow card' },
  { asset: 'prop.silver-bowl', th: 'ขันเงินโบราณ', en: 'Embossed silver bowl' },
  { asset: 'prop.folding-fan', th: 'พัดจีบแดงทอง', en: 'Red and gold fan' },
  { asset: 'prop.cat-tote', th: 'ถุงผ้าลายแมวส้ม', en: 'Orange cat tote bag' },
  { asset: 'prop.meatball-skewer', th: 'ลูกชิ้นปิ้งไม้เด็ด', en: 'Grilled meatball skewer' },
  { asset: 'prop.raffle-ticket', th: 'หางตั๋วชิงโชค', en: 'Raffle ticket stub' },
  { asset: 'prop.boxing-gloves', th: 'นวมมวยไทย', en: 'Muay Thai boxing gloves' },
  { asset: 'prop.floss-box', th: 'กล่องไหมขัดฟัน', en: 'Dental floss box' },
  { asset: 'prop.wristband', th: 'สายรัดข้อมือคนไข้', en: 'Patient wristband' },
  { asset: 'prop.bamboo-ladle', th: 'กระบวยกะลา', en: 'Coconut shell ladle' },
  { asset: 'prop.dart-blunt', th: 'ลูกดอกปาโป่ง', en: 'Carnival balloon dart' },
  { asset: 'prop.golden-trophy', th: 'ถ้วยดาวทอง', en: 'Golden star trophy' },
] as const

function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** Every ending awards one keepsake: creator-chosen if present, else a real prop from the story or keepsake pool. */
export function keepsakeForEnding(
  story: SoloStory,
  ending: { id: string; title: string; keepsake?: EndingKeepsake | undefined },
): EndingKeepsake {
  if (ending.keepsake) return ending.keepsake
  const storyProps = new Map<string, string>()
  for (const thing of [
    ...story.places.flatMap(({ things = [] }) => things),
    ...(story.items ?? []),
  ]) {
    if (thing.asset.startsWith('prop.') && !storyProps.has(thing.asset)) {
      const label = thing.name
        .replace(/[\r\n\t]+/g, ' ')
        .trim()
        .slice(0, 60)
      if (label && label !== ending.title) storyProps.set(thing.asset, label)
    }
  }
  const idx = hashString(`${story.id}:${ending.id}`)
  if (storyProps.size > 0) {
    const entries = [...storyProps.entries()]
    const [asset, name] = entries[idx % entries.length] ?? ['prop.golden-trophy', 'ถ้วยดาวทอง']
    return { asset, name }
  }
  const picked = KEEPSAKE_POOL[idx % KEEPSAKE_POOL.length] ?? KEEPSAKE_POOL[0]
  const isThai = /[\u0E00-\u0E7F]/.test(story.title)
  return { asset: picked.asset, name: isThai ? picked.th : picked.en }
}

function describeNext(
  story: SoloStory,
  node: Shown['node'],
  { state, usedWords, talk }: Pick<Shown, 'state' | 'usedWords' | 'talk'>,
  rules: SoloRules,
): SoloTurnResponse['next'] {
  if (node.kind === 'ending') {
    const { id, tone, title, text } = node
    const total = story.nodes.filter(({ kind }) => kind === 'ending').length
    const keepsake = keepsakeForEnding(story, node)
    return {
      kind: 'ending',
      id,
      tone,
      title,
      text,
      total,
      keepsake,
      ...(story.leadsTo && { leadsTo: story.leadsTo }),
    }
  }
  const question = questionAt(node)
  if (!question) throw new RangeError(`${node.id}: solo play cannot stop here`)
  const listener = story.cast.find(({ id }) => id === question.say?.to)
  const place = story.places.find(({ id }) => id === question.place)
  const here =
    place?.things?.flatMap(({ id, hidden }) => [id, ...(hidden ? [hidden.gives] : [])]) ?? []
  const deals = dealsHere(story, question.deals, state, here)
  const map = mapFrom(story, question, state, here)
  const choiceMeta = node.kind === 'choice' ? node : undefined
  return {
    kind: 'answer',
    prompt: question.prompt,
    ...(choiceMeta?.timerSec && { timerSec: choiceMeta.timerSec }),
    ...(choiceMeta?.timeoutOption !== undefined && { timeoutIndex: choiceMeta.timeoutOption }),
    ...(choiceMeta?.challenge && { challenge: choiceMeta.challenge }),
    options: question.options.flatMap(({ label, tone, watchers, hidden, needs, effect }, index) => {
      if (hidden) return []
      const stirs = stirredBy(story, effect?.bond)
      const option = {
        index,
        label,
        ...(tone && { tone }),
        ...(watchers?.length && { watchers }),
        ...(stirs.length > 0 && { stirs }),
      }
      if (meetsCondition(state, needs)) return [option]
      const missing = missingHere(state, needs, here)
      return missing ? [{ ...option, ...missing }] : []
    }),
    ...(deals.length > 0 && { deals }),
    ...(map && { map }),
    ...(listener && {
      say: {
        to: listener.name,
        id: listener.id,
        ...(question.say?.mode && { mode: question.say.mode }),
        ...(question.say?.goal && { goal: question.say.goal }),
        must: story.words.must.map((word) => ({ word, used: usedWords.includes(word) })),
        banned: [...story.words.banned],
        maxChars: rules.maxExcuseChars,
        ...(story.rules?.judge !== 'words' && {
          talk: {
            sway: talk?.sway ?? 0,
            goal: rules.talk.winAt,
            // The creator may have lowered the rounds while trying out a draft.
            left: Math.max(1, rules.talk.rounds - (talk?.said.length ?? 0)),
          },
        }),
      },
    }),
  }
}

type Shown = {
  before: StoryState
  state: StoryState
  node: StoryNode
  beats: SoloBeat[]
  usedWords: string[]
  talk?: SoloTalk | undefined
  verdict?: Verdict | undefined
  memory?: SoloState['memory']
  noted?: SoloMemory | undefined
  passed?: SoloTurnResponse['passed']
}

type ShownMeter = NonNullable<SoloStory['meters']>[number]

const metersOf = ({ cast, meters = [] }: SoloStory): Omit<ShownMeter, 'start'>[] => [
  ...cast.flatMap(({ id, meter }) => (meter ? [{ id, ...meter }] : [])),
  ...meters,
]

/** The meters an answer would move, by their place on screen. */
const stirredBy = (story: SoloStory, bond: Readonly<Record<string, number>> = {}) =>
  metersOf(story).flatMap(({ id }, index) => (bond[id] ? [index] : []))

/** Whoever is back in a place sees it, even when nobody there has anything new to say. */
function standingIn(story: SoloStory, node: StoryNode, beats: SoloBeat[]): SoloBeat[] {
  const question = questionAt(node)
  if (!question?.place) return beats
  const place = placeOf(story, question.place)
  const last = beats.at(-1)?.place
  if (last?.name === place.name && last.backdrop === place.backdrop) return beats
  return [...beats, { say: question.prompt ?? '...', place }]
}

/** Nothing lies where it was once it has been given away. */
const withoutGone =
  (state: StoryState) =>
  (beat: SoloBeat): SoloBeat => {
    const { things, ...place } = beat.place
    const left = things?.filter((thing) => isLyingThere(state, thing))
    return { ...beat, place: { ...place, ...(left?.length && { things: left }) } }
  }

function describeTurn(story: SoloStory, rules: SoloRules, shown: Shown): SoloTurnResponse {
  const { before, state, node, beats, usedWords, talk, verdict, noted, passed } = shown
  const memory = withNote(shown.memory, noted)
  const { nodeId, bonds, clues, flags } = state
  const played = new Set(beats.flatMap(({ stage }) => stage?.own?.map(({ id }) => id) ?? []))
  const found = story.places
    .flatMap(({ things = [] }) => things)
    .filter(({ id }) => clues.includes(id))
  const around = [...found, ...beats.flatMap(({ place }) => place.things ?? [])]
  const near = new Set(around.map(({ id }) => id))
  const inReach = new Set([...clues, ...around.flatMap(({ hidden }) => hidden?.gives ?? [])])
  const items = (story.items ?? []).filter(({ id }) => inReach.has(id))
  const phones = [...story.places.flatMap(({ things = [] }) => things), ...items].flatMap(
    ({ id, phone }) => (phone && (near.has(id) || inReach.has(id)) ? [[id, phone] as const] : []),
  )
  const devices = [...story.places.flatMap(({ things = [] }) => things), ...items].flatMap(
    ({ id, device }) =>
      device && (near.has(id) || inReach.has(id)) ? [[id, device] as const] : [],
  )
  const effects = story.effects?.filter(({ id }) => played.has(id)) ?? []
  const without = (['witness', 'bets'] as const).filter((part) => story.rules?.[part] === false)
  return {
    title: story.title,
    ...(story.theme && { theme: story.theme }),
    state: {
      nodeId,
      bonds: { ...bonds },
      clues: [...clues],
      flags: [...flags],
      usedWords,
      ...(talk && { talk }),
      ...(memory.length > 0 && { memory }),
    },
    act: {
      now: node.kind === 'ending' ? story.acts : (questionAt(node)?.act ?? 1),
      total: story.acts,
    },
    cast: story.cast.map(({ id, name, portrait, visual }) => ({
      id,
      name,
      portrait: portrait as string,
      ...(visual && { visual }),
    })),
    meters: metersOf(story).map(({ id, label, goal, look, about }) => {
      const value = toMeter(bonds[id] ?? 0)
      const change = value - toMeter(before.bonds[id] ?? 0)
      const face = { ...(look && { look }), ...(about && { about }) }
      return { label, value, goal: toMeter(goal), change, ...face }
    }),
    ...(verdict && { verdict }),
    beats: standingIn(story, node, beats).map(withoutGone(state)),
    ...(found.length > 0 && { found: found.map(placed) }),
    ...(items.length > 0 && { items: items.map(held) }),
    ...(passed && { passed }),
    ...(phones.length > 0 && { phones: Object.fromEntries(phones) }),
    ...(devices.length > 0 && { devices: Object.fromEntries(devices) }),
    ...(noted && { noted }),
    ...(effects.length > 0 && { effects }),
    ...(story.rigs && story.rigs.length > 0 && { rigs: [...story.rigs] }),
    ...(story.widgets && story.widgets.length > 0 && { widgets: [...story.widgets] }),
    ...(without.length > 0 && { without }),
    ...(story.helper && { helper: story.helper }),
    next: describeNext(story, node, { state, usedWords, talk }, rules),
  }
}

const saidWith = (tone: Heard['tone']) => (tone ? { stage: { voice: { tone } } } : {})

/** The listener has not decided yet, so nothing in the story moves except the argument. */
function keepTalking(
  story: SoloStory,
  node: Decision,
  talk: SoloTalk,
  before: number,
  tone: Heard['tone'],
) {
  const scene = story.nodes.find((item) => item.kind === 'scene' && item.act === node.act)
  const place = node.place ?? (scene?.kind === 'scene' ? scene.place : undefined)
  const last = talk.said.at(-1)
  if (!place || !last) throw new RangeError(`${node.id}: no scene to talk in`)
  const moved = Math.sign(talk.sway - before)
  const pose = (['shocked-rage', 'neutral', 'roast-laugh'] as const)[moved + 1]
  const here = placeOf(story, place)
  return [
    { who: 'you', say: last.you, place: here },
    { who: node.say?.to, say: last.them, pose, ...saidWith(tone), place: here },
  ]
}

/** A question with its own place keeps the reply there; otherwise the next scene is the reply. */
function goOn(
  story: SoloStory,
  from: StoryState,
  question: Decision,
  said: string,
  reply?: SoloLine,
) {
  const { beats, ...rest } = playScenes(story, from)
  if (question.place) {
    const place = placeOf(story, question.place)
    const heard = [{ who: 'you', say: said }, ...(reply ? [reply] : [])]
    return { ...rest, beats: [...heard.map((line) => ({ ...line, place })), ...beats] }
  }
  const [answer, ...later] = beats
  if (!answer) return { ...rest, beats }
  const you = { who: 'you', say: said, place: answer.place }
  const { say = answer.say, stage = answer.stage } = reply ?? {}
  return { ...rest, beats: [you, { ...answer, say, ...(stage && { stage }) }, ...later] }
}

/** Goods change hands, and whoever made the deal says something to it. */
function makeDeal(story: SoloStory, before: SoloState, node: Decision, index: number) {
  const deal = node.deals?.[index]
  if (!deal || !node.place) throw new InvalidSoloMoveError()
  const after = advanceStory(story, before, { kind: 'deal', index })
  const onward = playScenes(story, after)
  const [got, gave] = [heldOf(story, deal.gives), heldOf(story, deal.wants)]
  const place = placeOf(story, node.place)
  const answer = { who: deal.who, say: '...', ...deal.reply, place }
  return {
    ...onward,
    before,
    usedWords: before.usedWords,
    memory: before.memory,
    ...(before.talk && onward.node.id === node.id && { talk: before.talk }),
    passed: { ...(got && { got }), ...(gave && { gave }) },
    beats: [answer, ...onward.beats],
  }
}

const BACKS_UP: SoloBeat['stage'] = {
  effects: [{ id: 'hop' }, { id: 'spot' }, { id: 'idea', at: 0.1 }],
  sounds: [{ id: 'chime', power: 'soft' }],
}
const TELLS_ON: SoloBeat['stage'] = {
  effects: [{ id: 'lunge' }, { id: 'freeze', at: 0.5 }],
  sounds: [{ id: 'gasp' }, { id: 'scratch', at: 0.5 }],
}
/** For a line that quotes the player's old lie and has no effects of its own. */
const COMES_BACK: SoloBeat['stage'] = {
  effects: [{ id: 'pop' }, { id: 'rewind' }],
  sounds: [{ id: 'rewind', power: 'soft' }],
}

/** What was arranged in secret comes out right after the player's own words. */
function withWitness({ beats, ...turn }: SoloTurnResponse, state: SoloState): SoloTurnResponse {
  const pact = witnessOf(state)
  const [you, ...answer] = beats
  if (!pact || you?.who !== 'you') return { ...turn, beats }
  const pose = pact.keeps ? 'neutral' : 'facepalm-done'
  const stage = pact.keeps ? BACKS_UP : TELLS_ON
  const spoken = { who: pact.who, say: pact.line, pose, place: you.place, stage } as const
  return { ...turn, beats: [you, spoken, ...answer] }
}

/** How the part before ended for this player, and what they said and did there. */
export interface CameFrom {
  ending: string
  title: string
  told?: ToldBefore | undefined
  memory?: readonly SoloMemory[] | undefined
}

/** The same part opens differently after each ending of the one before. */
function openPart(story: SoloStory, turn: SoloTurnResponse, came?: CameFrom): SoloTurnResponse {
  const { follows, cast } = story
  const place = turn.beats[0]?.place
  if (!follows || !place) return turn
  const { openings, title, part } = follows
  const opening =
    openings.find(({ ending }) => ending && `e-${ending}` === came?.ending) ??
    openings.find(({ ending }) => !ending)
  const said = came?.told && !checkSafeText(came.told.said) ? came.told.said : undefined
  const canQuote = said !== undefined || story.oldLies?.some(({ ideas }) => ideas[0])
  // Who only tapped their way through the part before said nothing that could be quoted.
  const lines = (opening?.lines ?? []).filter(({ say }) => canQuote || !say.includes(LIE))
  const beats = [...lines.map((line) => ({ ...line, place })), ...turn.beats]
  if (!came) return { ...turn, beats }
  const memory = came.memory?.filter(({ to }) => cast.some(({ id }) => id === to)) ?? []
  return {
    ...turn,
    beats,
    recap: { part, title, ending: came.title, ...(said && { said }) },
    state: {
      ...turn.state,
      ...(came.told && { before: came.told }),
      ...(memory.length > 0 && { memory }),
    },
  }
}

/** Kept short enough to be quoted: a whole speech does not fit into somebody else's line. */
function toldNow(story: SoloStory, move: Extract<Move, { kind: 'say' }>): ToldBefore | undefined {
  // Dots say nothing worth quoting: a room, and whoever keeps silent, sends just those.
  if (!/\p{L}/u.test(move.text)) return undefined
  const question = questionAt(story.nodes.find(({ id }) => id === move.state.nodeId))
  const letters = [...move.text.replace(/\s+/g, ' ')]
  const said =
    letters.length > OLD_LIE_LIMITS.said
      ? `${letters.slice(0, OLD_LIE_LIMITS.said - 1).join('')}…`
      : letters.join('')
  const ask = question?.prompt?.slice(0, OLD_LIE_LIMITS.ask) || '...'
  const told = ToldBefore.safeParse({ who: question?.say?.to, ask, said })
  return told.success ? told.data : undefined
}

/** What the story quotes: the player's own words, or what the writer thought of when nobody was asked. */
function lieToQuote({ oldLies = [] }: SoloStory, move: Move, came?: CameFrom): string {
  const said = move.kind === 'start' ? came?.told?.said : move.state.before?.said
  return said && !checkSafeText(said) ? said : (oldLies[0]?.ideas[0] ?? '...')
}

function withLie(turn: SoloTurnResponse, lie: string): SoloTurnResponse {
  const { beats, next } = turn
  const quoted = (text: string) => quoteLie(text, lie)
  return {
    ...turn,
    beats: beats.map((beat) =>
      beat.say.includes(LIE)
        ? { ...beat, say: quoted(beat.say), stage: { ...COMES_BACK, ...beat.stage } }
        : beat,
    ),
    next:
      next.kind === 'ending'
        ? { ...next, text: quoted(next.text) }
        : {
            ...next,
            prompt: quoted(next.prompt),
            options: next.options.map((option) => ({ ...option, label: quoted(option.label) })),
          },
  }
}

/** What a turn does not touch, the player keeps. */
function carriedOn({ kind, state }: Exclude<Move, { kind: 'start' }>, nodeId: string) {
  const { pact, before, bets, told } = state
  const isKept = pact?.at === nodeId
  return {
    ...(before && { before }),
    ...(bets && { bets }),
    ...(told && { told }),
    ...(isKept && { pact: kind === 'say' ? { ...pact, done: true as const } : pact }),
  }
}

export async function playSoloTurn(
  story: SoloStory,
  move: Move,
  sharedRules: SoloRules,
  ask: Ask,
  came?: CameFrom,
): Promise<SoloTurnResponse> {
  const lie = lieToQuote(story, move, came)
  const taken = await takeTurn(story, move, sharedRules, ask)
  if (move.kind === 'start') return withLie(openPart(story, taken, came), lie)
  const turn = withLie(taken, lie)
  const heard = move.kind === 'say' ? withWitness(turn, move.state) : turn
  const told = move.kind === 'say' ? toldNow(story, move) : undefined
  const state = { ...heard.state, ...carriedOn(move, heard.state.nodeId), ...(told && { told }) }
  return { ...heard, state }
}

async function takeTurn(
  story: SoloStory,
  move: Move,
  sharedRules: SoloRules,
  ask: Ask,
): Promise<SoloTurnResponse> {
  const { talk: talkRules } = sharedRules
  const { rounds = talkRules.rounds } = story.rules ?? {}
  const rules = { ...sharedRules, talk: { ...talkRules, rounds } }
  if (move.kind === 'start') {
    const before = startStory(story)
    return describeTurn(story, rules, { before, usedWords: [], ...playScenes(story, before) })
  }
  const before = move.state
  const node = decisionAt(story, before)
  if (move.kind === 'choice') {
    const option = node.options[move.option]
    if (!option || !meetsCondition(before, option.needs)) throw new InvalidSoloMoveError()
    const after = advanceStory(story, before, { kind: 'choice', option: move.option })
    const shown = goOn(story, after, node, option.label, option.reply)
    const { usedWords, memory } = before
    return describeTurn(story, rules, { before, usedWords, memory, ...shown })
  }
  if (move.kind === 'input') {
    const challenge = node.kind === 'choice' ? node.challenge : undefined
    if (challenge?.kind !== 'input') throw new InvalidSoloMoveError()
    const matched = matchTextInput(move.text, challenge.accepted, challenge.caseSensitive)
    const optionIndex = matched ? challenge.correctOption : challenge.wrongOption
    const option = node.options[optionIndex]
    if (!option) throw new InvalidSoloMoveError()
    const after = advanceStory(story, before, { kind: 'choice', option: optionIndex })
    const shown = goOn(story, after, node, move.text, option.reply)
    const { usedWords, memory } = before
    return describeTurn(story, rules, { before, usedWords, memory, ...shown })
  }
  if (move.kind === 'slider') {
    const challenge = node.kind === 'choice' ? node.challenge : undefined
    if (challenge?.kind !== 'slider') throw new InvalidSoloMoveError()
    const clamped = Math.max(challenge.min, Math.min(challenge.max, move.value))
    const pickedRange = matchSliderRange(clamped, challenge.ranges)
    if (!pickedRange) throw new InvalidSoloMoveError()
    const option = node.options[pickedRange.option]
    if (!option) throw new InvalidSoloMoveError()
    const label = challenge.unit ? `${clamped} ${challenge.unit}` : String(clamped)
    const after = advanceStory(story, before, { kind: 'choice', option: pickedRange.option })
    const shown = goOn(story, after, node, label, option.reply)
    const { usedWords, memory } = before
    return describeTurn(story, rules, { before, usedWords, memory, ...shown })
  }
  if (move.kind === 'evidence') {
    const challenge = node.kind === 'choice' ? node.challenge : undefined
    if (challenge?.kind !== 'evidence' || !isInBag(before, move.item))
      throw new InvalidSoloMoveError()
    const optionIndex = challenge.matchOptionByItem[move.item] ?? challenge.wrongOption
    const option = node.options[optionIndex]
    if (!option) throw new InvalidSoloMoveError()
    const label = itemOf(story, move.item)?.name ?? move.item
    const after = advanceStory(story, before, { kind: 'choice', option: optionIndex })
    const shown = goOn(story, after, node, label, option.reply)
    const { usedWords, memory } = before
    return describeTurn(story, rules, { before, usedWords, memory, ...shown })
  }
  if (move.kind === 'minigame') {
    const challenge = node.kind === 'choice' ? node.challenge : undefined
    if (challenge?.kind !== 'minigame') throw new InvalidSoloMoveError()
    const optionIndex =
      move.outcome === 'great' && challenge.greatOption !== undefined
        ? challenge.greatOption
        : move.outcome === 'lose'
          ? challenge.loseOption
          : challenge.winOption
    const option = node.options[optionIndex]
    if (!option) throw new InvalidSoloMoveError()
    const after = advanceStory(story, before, { kind: 'choice', option: optionIndex })
    const shown = goOn(story, after, node, move.outcome, option.reply)
    const { usedWords, memory } = before
    return describeTurn(story, rules, { before, usedWords, memory, ...shown })
  }
  if (move.kind === 'use-item') {
    if (!isInBag(before, move.item)) throw new InvalidSoloMoveError()
    const item = itemOf(story, move.item)
    if (!item?.action || !node.place) throw new InvalidSoloMoveError()
    const { action } = item
    const nextBonds = { ...before.bonds }
    for (const [who, delta] of Object.entries(action.change ?? {})) {
      if (nextBonds[who] !== undefined) {
        nextBonds[who] = Math.max(-BOND_LIMIT, Math.min(BOND_LIMIT, nextBonds[who] + delta))
      }
    }
    const nextClues =
      action.gives && !before.clues.includes(action.gives)
        ? [...before.clues, action.gives].sort()
        : before.clues
    const nextFlags =
      action.consumable && !before.flags.includes(goneFlag(move.item))
        ? [...before.flags, goneFlag(move.item)].sort()
        : before.flags
    const targetNodeId = action.next ? `s-${action.next}` : before.nodeId
    const nextState: StoryState = {
      nodeId: targetNodeId,
      bonds: nextBonds,
      clues: nextClues,
      flags: nextFlags,
    }
    const place = placeOf(story, node.place)
    const usedLine = action.reply
      ? [{ who: action.reply.who, say: action.reply.say, pose: action.reply.pose, place }]
      : [{ who: 'you', say: `${action.label}: ${item.name}`, place }]
    const onward =
      targetNodeId !== before.nodeId
        ? playScenes(story, nextState)
        : { state: nextState, node, beats: [] }
    const got = heldOf(story, action.gives)
    const gave = action.consumable ? heldOf(story, move.item) : undefined
    return describeTurn(story, rules, {
      before,
      state: onward.state,
      node: onward.node,
      usedWords: before.usedWords,
      memory: before.memory,
      passed: { ...(got && { got }), ...(gave && { gave }) },
      beats: [...usedLine, ...onward.beats],
    })
  }

  if (move.kind === 'walk' || move.kind === 'door') {
    const index =
      node.ways?.findIndex(({ place, door }) =>
        move.kind === 'door' ? door === move.thing : !door && place === move.to,
      ) ?? -1
    if (!meetsCondition(before, node.ways?.[index]?.needs) || index < 0)
      throw new InvalidSoloMoveError()
    const after = advanceStory(story, before, { kind: 'way', index })
    const { usedWords, memory } = before
    return describeTurn(story, rules, { before, usedWords, memory, ...playScenes(story, after) })
  }
  if (move.kind === 'deal') {
    const index = node.deals?.findIndex(({ id, byTalk }) => id === move.deal && !byTalk) ?? -1
    const deal = node.deals?.[index]
    if (!deal || !meetsCondition(before, deal.needs)) throw new InvalidSoloMoveError()
    return describeTurn(story, rules, makeDeal(story, before, node, index))
  }

  if (!node.say || move.text.length > rules.maxExcuseChars) throw new InvalidSoloMoveError()
  const heard = await hearExcuse(story, move, rules, ask)
  const { usedWords, verdict, talk, reply, tone, leansTo, outcomeId, noted, deal } = heard
  const known = { before, usedWords, memory: before.memory, noted }
  if (talk && deal !== undefined) {
    const { beats: _, ...dealt } = makeDeal(story, before, node, deal)
    const said = keepTalking(story, node, talk, talk.sway - 1, tone)
    const stays = dealt.node.id === node.id
    const beats = stays ? said : [...said, ...playScenes(story, dealt.state).beats]
    return describeTurn(story, rules, {
      ...known,
      ...dealt,
      usedWords,
      beats,
      ...(stays && { talk }),
    })
  }
  if (talk) {
    const beats = keepTalking(story, node, talk, before.talk?.sway ?? 0, tone)
    return describeTurn(story, rules, { ...known, state: before, node, beats, talk })
  }
  const leaning = verdict.believed ? node.options[leansTo ?? -1] : undefined
  const flag = leaning && meetsCondition(before, leaning.needs) ? leaning.effect?.flag : undefined
  const from = flag ? { ...before, flags: [...new Set([...before.flags, flag])].sort() } : before
  const after = advanceStory(story, from, {
    kind: 'verdict',
    believed: verdict.believed,
    ...(outcomeId && { outcomeId }),
  })
  const { to, believed, doubted, outcomes } = node.say
  const chosenOutcome =
    (outcomeId && outcomes?.find(({ id }) => id === outcomeId)) ||
    (verdict.believed ? believed : doubted)
  const pose = verdict.believed ? 'roast-laugh' : 'shocked-rage'
  const answer = reply
    ? { who: to, say: reply, pose: pose as CastPose, ...saidWith(tone) }
    : chosenOutcome.reply
  const shown = goOn(story, after, node, move.text, answer)
  return describeTurn(story, rules, { ...known, verdict, ...shown })
}
