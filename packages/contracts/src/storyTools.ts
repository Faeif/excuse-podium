import { z } from 'zod'
import {
  CreatedCastMember,
  CreatedEnding,
  CreatedMeter,
  CreatedScene,
  CreatedStory,
  CREATED_STORY_LIMITS as LIMITS,
  MapPlace,
  OldLie,
  StoryDeal,
  StoryFollows,
  type StoryLine,
  StoryMediaAsset,
  StoryPresentation,
  StoryPrologue,
  StoryRules,
  StoryStatusVar,
  StoryStyleBible,
  StoryWords,
  thingsIn,
} from './createdStory.ts'
import { ITEM_LIMITS, StoryItem } from './item.ts'
import { readVoiceName } from './library.ts'
import { OLD_LIE_LIMITS } from './oldLie.ts'
import { OwnEffect } from './ownEffect.ts'
import { picturesOnPhone } from './phone.ts'
import {
  SafeSagaVideoUrl,
  SagaCastVoice,
  SagaCoverTypography,
  SagaEventCg,
  SagaEventEdge,
  SagaEventNode,
  SagaLoreEntry,
  SagaOpeningRoute,
  SagaSlashCommand,
  type SagaSpec,
  SagaWorldBible,
} from './saga.ts'
import { ActorRig, SANDBOX_LIMITS, SandboxWidget, totalStoryCodeBytes } from './sandboxWidget.ts'
import { ClipName, STAGE_SOUNDS, STAGE_SPOTS, STAGING_LIMITS, Staging } from './staging.ts'
import {
  putItem,
  putThing,
  removeCast,
  removeEffect,
  removeEnding,
  removeItem,
  removeMeter,
  removeScene,
  removeThing,
  setDeals,
  setEndings,
  setMap,
  stageLine,
} from './storyEdit.ts'
import { StoryTheme } from './storyTheme.ts'
import { StoryThing, THING_ACTS, THING_LIMITS } from './thing.ts'

export const STORY_PARTS = [
  'story',
  'cast',
  'meter',
  'scene',
  'thing',
  'item',
  'ending',
  'effect',
  'rig',
  'widget',
  'saga',
] as const
export type StoryPart = (typeof STORY_PARTS)[number]
/** One item of a story: what a change touched, or the only thing it may touch. */
export interface StoryTarget {
  part: StoryPart
  id: string
}
export interface StoryChange extends StoryTarget {
  did: 'added' | 'changed' | 'removed'
  name: string
  /** Source code written by AI when adding/updating a custom rig, widget, or stage effect. */
  code?: string | undefined
}

interface Tool<Input extends z.ZodType> {
  description: string
  input: Input
  target: (input: z.output<Input>) => StoryTarget
  /** Why this cannot be done to this story. */
  refuse?: (story: CreatedStory, input: z.output<Input>) => string | undefined
  run: (story: CreatedStory, input: z.output<Input>) => CreatedStory
}
const tool = <Input extends z.ZodType>(definition: Tool<Input>) => definition

const { shape } = CreatedStory
const ItemId = CreatedScene.shape.id
const byId = z.object({ id: ItemId }).strict()

/** Replaces the item with this id, or adds it behind `after` (at the end when that is not there). */
function put<T extends { id: string }>(list: readonly T[], item: T, after?: string): T[] {
  if (list.some(({ id }) => id === item.id))
    return list.map((old) => (old.id === item.id ? item : old))
  const index = after === undefined ? -1 : list.findIndex(({ id }) => id === after)
  return index < 0 ? [...list, item] : list.toSpliced(index + 1, 0, item)
}

// Rewriting a scene is about its words. How it is staged has a tool of its own, which also keeps
// what the model has to read short.
const WordsOnly = z
  .array(z.object(CreatedScene.shape.lines.element.omit({ stage: true }).shape))
  .max(LIMITS.lines)
const SceneWords = CreatedScene.omit({ things: true, deals: true }).extend({
  lines: WordsOnly.min(1),
})
const EndingWords = CreatedEnding.extend({ lines: WordsOnly.default([]) })

/** Lines that are still said the same way stay staged the way they were. */
const keepStaging = (before: readonly StoryLine[], after: readonly StoryLine[]): StoryLine[] =>
  after.map((line) => {
    const stage = before.find(({ who, say }) => who === line.who && say === line.say)?.stage
    return stage ? { ...line, stage } : line
  })
const linesOf = (list: readonly { id: string; lines: StoryLine[] }[], id: string) =>
  list.find((item) => item.id === id)?.lines ?? []

const lineOf = (story: CreatedStory, part: 'scene' | 'ending', id: string, line: number) =>
  linesOf(part === 'scene' ? story.scenes : story.endings, id)[line]

const ensureSaga = (story: CreatedStory): SagaSpec =>
  story.saga ?? {
    worldBible: {
      premise:
        story.synopsis && story.synopsis.length >= 20
          ? story.synopsis
          : `${story.title || 'Untitled Saga'} — interactive branching anime saga.`,
      rules: [],
      toneTags: story.tags ?? [],
      writingStyle: 'light-novel',
      worldClock: { startTime: '16:14', startDayLabel: 'Day 1' },
    },
    castVoices: {},
    lorebook: [],
    eventGraph: {
      startNodeId: 'p01-opening',
      nodes: [
        {
          id: 'p01-opening',
          kind: 'prologue',
          act: 0,
          title: story.title || 'Opening',
          directorBrief: 'Open the saga with a vivid sensory hook and introduce the lead cast.',
          exitCriteria: 'Player makes their opening commitment.',
          minTurnsInNode: 1,
          maxTurnsInNode: 4,
          defaultBackdrop: story.scenes[0]?.backdrop ?? 'backdrop.game-show-stage',
          timeOfDay: 'sunset',
          defaultBgmMood: 'academy',
          allowedCgIds: [],
          featuredCastIds: [],
        },
      ],
      edges: [],
    },
    eventCgs: [],
  }

/** Everything that can be done to a story from outside the studio's own panels. */
export const STORY_TOOLS = {
  set_story: tool({
    description: [
      'Set what players see before they start, or the rules. Leave out what should stay.',
      'tagline is one line under the title; synopsis says in two to four sentences what the player is caught in, without giving an ending away. mood, genre, format (anime-vn, webtoon, chat-rp, viral-shorts, rpg-battle, learning-lab, mystery-escape, party-social), and tags (up to 6 discovery tags) say where it is found. cover is the picture on its card: who (id of a character), pose (their expression) and backdrop; what it leaves out comes from the first scene.',
      'words: must help an excuse, banned hurt it.',
      'rules: judge, rounds and strictness say how hard it is to talk somebody round. witness lets the player ask somebody on stage to back them up, bets lets the cast bet on them in a group chat; both are on unless you say false. stake is what they bet.',
      'helper is the id of a character whom a player who is stuck can call while looking around a place; what they say then is the tip of a thing. promptWeek tags this story for the active weekly writing prompt (YYYY-Www).',
    ].join(' '),
    input: z
      .object({
        title: shape.title.optional(),
        tagline: shape.tagline.optional(),
        synopsis: shape.synopsis,
        mood: shape.mood,
        genre: shape.genre,
        format: shape.format,
        tags: shape.tags,
        cover: shape.cover,
        words: StoryWords.optional(),
        rules: StoryRules.optional(),
        remix: shape.remix.optional(),
        helper: shape.helper,
        promptWeek: shape.promptWeek,
      })
      .strict(),
    target: () => ({ part: 'story', id: 'story' }),
    refuse: ({ cast }, { cover, helper }) => {
      const wrong = [cover?.who, helper].find((who) => who && cast.every(({ id }) => id !== who))
      return wrong && `there is no character "${wrong}"`
    },
    run: (story, change) => ({ ...story, ...change }),
  }),
  set_theme: tool({
    description:
      'Set the visual UI skin of the whole story: boxStyle (showtime, vn-classic, comic-bubble, retro-rpg, chat-phone, terminal, cinema-sub, courtroom), font (display, serif, mono, pixel, comic), hudStyle (podium, rpg-bars, hearts, gauge, minimal, hidden), and optional 6-digit hex accent/surface/ink palette.',
    input: StoryTheme,
    target: () => ({ part: 'story', id: 'story' }),
    run: (story, theme) => ({ ...story, theme }),
  }),
  put_character: tool({
    description:
      'Add a character, or replace the one with the same id. `voice` is either the portrait id of a character of the game or `speaker.<name>` from the country/accent voice catalog (e.g. `speaker.shane`, `speaker.haruto`, `speaker.camille`); leave it out and it fits the portrait.',
    input: CreatedCastMember,
    target: ({ id }) => ({ part: 'cast', id }),
    run: (story, member) => {
      // Somebody's own voice is only ever put there, or taken away, by hand.
      const { voice, ...rest } = member
      const before = story.cast.find(({ id }) => id === member.id)?.voice
      const isByHand = readVoiceName(before) ?? readVoiceName(voice)
      const kept = isByHand ? before : (voice ?? before)
      return { ...story, cast: put(story.cast, { ...rest, ...(kept && { voice: kept }) }) }
    },
  }),
  remove_character: tool({
    description: 'Remove a character. The narrator reads their lines from then on.',
    input: byId,
    target: ({ id }) => ({ part: 'cast', id }),
    run: (story, { id }) => removeCast(id)(story),
  }),
  put_meter: tool({
    description:
      'Add a meter, or replace the one with the same id. The player has to bring it up to goal. ' +
      'look is the picture beside its name. about tells the player in one short line what makes it rise, ' +
      'like "Rises when you admit things"; it is shown before their first answer.',
    input: CreatedMeter,
    target: ({ id }) => ({ part: 'meter', id }),
    run: (story, meter) => ({ ...story, meters: put(story.meters, meter) }),
  }),
  remove_meter: tool({
    description: 'Remove a meter and everything that depends on it.',
    input: byId,
    target: ({ id }) => ({ part: 'meter', id }),
    run: (story, { id }) => removeMeter(id)(story),
  }),
  put_scene: tool({
    description:
      'Add a scene, or replace the one with the same id. The first scene opens the story. A new scene goes behind `after`, or at the end. dark: true makes it a place where nothing can be found before there is light: a tool of kind light or uv in the bag, or a lamp there that turnsOn with lights.',
    input: z.object({ scene: SceneWords, after: ItemId.optional() }).strict(),
    target: ({ scene }) => ({ part: 'scene', id: scene.id }),
    run: (story, { scene, after }) => {
      const lines = keepStaging(linesOf(story.scenes, scene.id), scene.lines)
      const { things, deals } = story.scenes.find(({ id }) => id === scene.id) ?? {}
      const next = { ...scene, ...(things && { things }), ...(deals && { deals }), lines }
      return { ...story, scenes: put(story.scenes, next, after) }
    },
  }),
  remove_scene: tool({
    description: 'Remove a scene. What led to it leads on to where it led.',
    input: byId,
    target: ({ id }) => ({ part: 'scene', id }),
    run: (story, { id }) => removeScene(id)(story),
  }),
  put_thing: tool({
    description: [
      'Put a thing into the place of a scene, or change or move the one with the same id: evidence, a letter, furniture. It lies in the picture behind the characters.',
      'asset is a picture from find_pictures (things). x and y say where its lower edge touches the floor or table, in percent of the picture: x 0 is left, y 100 is the bottom; the floor is usually y 75-95 and a table 60-75. size is its height in percent of the picture: a cup 6, a bag 14, a wardrobe 60. Further back is higher up and smaller.',
      'note is what a player reads when they search the place and look at it closely; without a note it is only decoration. as is how the note looks: paper for anything written, phone for messages, look for what one notices. An answer or an ending can ask for it with needs/when: { found: [id] }.',
      `act is how the player finds out about it, and names the button: ${THING_ACTS.join(', ')}. Listen at a door, smell a cup, dig through rubbish: it makes a place more than a search, and the note then tells what that sense notices.`,
      'phone makes it a real phone the player opens, with chats, photos, calls and notes: use it on a phone, laptop or tablet when what somebody wrote is the evidence. lock closes it with four digits that must be findable elsewhere, and hint says where to think. Write chats the way people really text: short, several in a row, with times.',
      'tool makes it something the player takes along and uses on other things: kind decides what that looks like (light, uv, look, dust, open, force, listen, spirit) and how says in one sentence what it does.',
      'hidden means there is more to it: gives is the id of an item (put_item it first) that comes to light, with is the id of the tool or key it takes, code four digits instead; with neither, a second look is enough. hint is what one sees while it is closed.',
      'door makes it a way on to another scene: to is that scene, with the id of the key it takes, code four digits instead, hint what a locked door says. A scene may have no options at all when a door leads out of it: then the player has to find the way.',
      'turnsOn makes it something with a switch, such as a radio, a fan or a lamp: sound is heard while it is on, lights makes it light up a dark scene, and its note is what one learns by turning it on.',
      'tip is what the helper of the story (set_story) says about it to somebody who is stuck.',
    ].join(' '),
    input: z.object({ scene: ItemId, thing: StoryThing }).strict(),
    target: ({ thing }) => ({ part: 'thing', id: thing.id }),
    refuse: ({ scenes }, { scene, thing }) => {
      const { things = [] } = scenes.find(({ id }) => id === scene) ?? {}
      if (scenes.every(({ id }) => id !== scene)) return `there is no scene "${scene}"`
      if (things.length >= THING_LIMITS.inScene && things.every(({ id }) => id !== thing.id))
        return `a scene has room for ${THING_LIMITS.inScene} things`
    },
    run: (story, { scene, thing }) => putThing(scene, thing)(story),
  }),
  remove_thing: tool({
    description: 'Take a thing away. Answers and endings that asked for it no longer do.',
    input: byId,
    target: ({ id }) => ({ part: 'thing', id }),
    run: (story, { id }) => removeThing(id)(story),
  }),
  put_item: tool({
    description: [
      'Add or change something that lies nowhere: a key somebody hands over, money, a secret letter hidden in a drawer, a tool the player can buy. The player keeps it in a bag, can read its note, hold it up while talking, use it when it is a tool, and give it away.',
      'An item only reaches the player through `gives`: in a deal of set_deals, or in the hidden of a thing. Other fields work as in put_thing.',
    ].join(' '),
    input: StoryItem,
    target: ({ id }) => ({ part: 'item', id }),
    refuse: ({ items = [] }, { id }) =>
      items.length >= ITEM_LIMITS.inStory && items.every((item) => item.id !== id)
        ? `a story has room for ${ITEM_LIMITS.inStory} items`
        : undefined,
    run: (story, item) => putItem(item)(story),
  }),
  remove_item: tool({
    description: 'Take an item out of the story, with the deals and hiding places it was in.',
    input: byId,
    target: ({ id }) => ({ part: 'item', id }),
    run: (story, { id }) => removeItem(id)(story),
  }),
  set_deals: tool({
    description: [
      'Say what characters do with things in a scene that asks the player. The list replaces the old one; an empty list takes all deals away.',
      'who gives, takes, swaps or sells. wants: id of a thing or item the player hands over. price: points off a meter, for example a meter "Money" that starts at -10 for nothing. gives: id of the item the player gets. reply is what they say then: the place for a hint. Only gives: a gift. wants and reply: they tell you something once they got it. wants and gives: a swap. price and gives: a shop.',
      'byTalk: they hand it over only to somebody who asks or argues well, in their own words. needs asks for more first. change moves meters. next leads the story somewhere else; without it the player stays and goes on. Each deal happens once.',
    ].join(' '),
    input: z.object({ scene: ItemId, deals: z.array(StoryDeal).max(ITEM_LIMITS.deals) }).strict(),
    target: ({ scene }) => ({ part: 'scene', id: scene }),
    refuse: ({ scenes, items = [] }, { scene, deals }) => {
      const here = scenes.find(({ id }) => id === scene)
      if (!here) return `there is no scene "${scene}"`
      if (here.after.kind !== 'ask' && deals.length > 0)
        return `"${scene}" runs on by itself; let it ask the player something first`
      const given = deals.flatMap(({ gives }) => gives ?? [])
      const lost = given.find((id) => !items.some((item) => item.id === id))
      return lost ? `there is no item "${lost}"; make it with put_item first` : undefined
    },
    run: (story, { scene, deals }) => setDeals(scene, deals)(story),
  }),
  set_map: tool({
    description:
      'Choose the scenes the player can walk between as they like. From a place on the map they can go to every other one, and a place they come back to is as they left it. needs keeps a place closed until then. A scene that is not on the map holds the player there until they answer, so keep the opening, showdowns and the finale off it. Places on the map must ask the player something, and may have no options at all when there is only something to search or somebody to deal with. An empty list takes the map away.',
    input: z.object({ places: z.array(MapPlace).max(ITEM_LIMITS.map) }).strict(),
    target: () => ({ part: 'story', id: 'story' }),
    refuse: ({ scenes }, { places }) => {
      const wrong = places.find(
        ({ scene }) => scenes.find(({ id }) => id === scene)?.after.kind !== 'ask',
      )
      return wrong && `"${wrong.scene}" is not a scene that asks the player something`
    },
    run: (story, { places }) => setMap(places)(story),
  }),
  set_old_lies: tool({
    description:
      'What somebody asked the player before the story begins; one of these is used each time it is played. who asks, ask is the question in their own way of talking, ideas are one to three answers for players who cannot think of one, and by is how it reaches them: phone, or letter in a world without phones. What the player answers stands wherever a later line, option or ending says {lie}, so write at least one that does, after the first question of the story. An empty list takes them away. Read the skill "comebacks" first.',
    input: z.object({ lies: z.array(OldLie).max(OLD_LIE_LIMITS.inStory) }).strict(),
    target: () => ({ part: 'story', id: 'story' }),
    refuse: ({ cast }, { lies }) => {
      const wrong = lies.find(({ who }) => cast.every(({ id }) => id !== who))
      return wrong && `there is no character "${wrong.who}"`
    },
    run: ({ oldLies: _, ...story }, { lies }) => ({
      ...story,
      ...(lies.length > 0 && { oldLies: lies }),
    }),
  }),
  set_openings: tool({
    description:
      'Only for a story that is a later part (it has `follows`): how it opens, before its first scene. One entry for each ending of the part before (ending is its id, as in follows.openings), and one without ending for everybody else. A few lines each: show what that ending led to, so that two players who ended differently wake up in different trouble. {lie} is the last excuse the player made in the part before, in their own words. The list replaces the old one. Read the skill "parts" first.',
    input: z.object({ openings: StoryFollows.shape.openings }).strict(),
    target: () => ({ part: 'story', id: 'story' }),
    refuse: ({ follows, cast }, { openings }) => {
      if (!follows) return 'this story is not a later part of another one'
      const known = new Set(['you', ...cast.map(({ id }) => id)])
      const wrong = openings.flatMap(({ lines }) => lines).find(({ who }) => who && !known.has(who))
      return wrong && `there is no character "${wrong.who}"`
    },
    run: (story, { openings }) => ({
      ...story,
      ...(story.follows && {
        follows: {
          ...story.follows,
          openings: openings.map((opening) => {
            const title = story.follows?.openings.find(
              ({ ending }) => ending === opening.ending,
            )?.title
            return { ...opening, ...(title && { title }) }
          }),
        },
      }),
    }),
  }),
  put_ending: tool({
    description:
      'Add an ending, or replace the one with the same id. Endings are tried from first to last, and the first that fits wins. The last one catches everyone, so its `when` is dropped. A new ending is tried before the others, so it needs a `when`; to change what everyone else gets, replace the last one. Optional `keepsake: { asset, name }` sets the trophy shelf item for this ending.',
    input: EndingWords,
    target: ({ id }) => ({ part: 'ending', id }),
    refuse: ({ endings }, { id, when }) => {
      const last = endings.at(-1)
      if (when || !last || id === last.id) return
      return `"${last.id}" already catches everyone who gets no other ending, and "${id}" would hide it. Give "${id}" a \`when\`, or replace "${last.id}" instead`
    },
    run: (story, words) => {
      const lines = keepStaging(linesOf(story.endings, words.id), words.lines)
      const ending = { ...words, lines }
      const isNew = story.endings.every(({ id }) => id !== ending.id)
      const endings = isNew ? [ending, ...story.endings] : put(story.endings, ending)
      return setEndings(endings)(story)
    },
  }),
  remove_ending: tool({
    description: 'Remove an ending. A story keeps at least one.',
    input: byId,
    target: ({ id }) => ({ part: 'ending', id }),
    run: (story, { id }) => removeEnding(id)(story),
  }),
  put_effect: tool({
    description:
      'Write an effect the stage does not have, or replace the one with the same id. First read the skill "own-effects": it says what the code is given. Prefer the effects of direct_line when one of them does the job. Afterwards let a line play it with direct_line, under `own`.',
    input: OwnEffect,
    target: ({ id }) => ({ part: 'effect', id }),
    run: (story, effect) => ({ ...story, effects: put(story.effects ?? [], effect) }),
  }),
  remove_effect: tool({
    description: "Remove one of the story's own effects, also from the lines that play it.",
    input: byId,
    target: ({ id }) => ({ part: 'effect', id }),
    run: (story, { id }) => removeEffect(id)(story),
  }),
  put_actor_rig: tool({
    description:
      'Add or replace a custom Canvas 2D / Math actor rig (function drawActor(ctx, actor), up to 16,000 chars + built-in EP.* IK/spring/limb/mouth kit). Read the skill "actor-rigs" first. Link it on a character via visual: { kind: "custom-2d", rigId }.',
    input: ActorRig,
    target: ({ id }) => ({ part: 'rig', id }),
    refuse: (story, rig) => {
      const nextRigs = put(story.rigs ?? [], rig)
      if (nextRigs.length > SANDBOX_LIMITS.rigs)
        return `a story has room for at most ${SANDBOX_LIMITS.rigs} custom actor rigs`
      if (totalStoryCodeBytes({ ...story, rigs: nextRigs }) > SANDBOX_LIMITS.totalStoryCode)
        return `total custom code in this story cannot exceed ${SANDBOX_LIMITS.totalStoryCode} chars`
      return undefined
    },
    run: (story, rig) => ({ ...story, rigs: put(story.rigs ?? [], rig) }),
  }),
  remove_actor_rig: tool({
    description: 'Remove a custom actor rig from the story.',
    input: byId,
    target: ({ id }) => ({ part: 'rig', id }),
    run: (story, { id }) => {
      const rigs = (story.rigs ?? []).filter((rig) => rig.id !== id)
      return { ...story, ...(rigs.length > 0 ? { rigs } : { rigs: undefined }) }
    },
  }),
  put_widget: tool({
    description:
      'Add or replace an interactive sandboxed Canvas 2D minigame (`kind: "minigame"`, function drawGame(ctx, game)) or custom device (`kind: "device"`, function drawDevice(ctx, dev)), up to 16,000 chars + EP.* kit. Read the skill "minigames-and-devices" first.',
    input: SandboxWidget,
    target: ({ id }) => ({ part: 'widget', id }),
    refuse: (story, widget) => {
      const nextWidgets = put(story.widgets ?? [], widget)
      if (nextWidgets.length > SANDBOX_LIMITS.widgets)
        return `a story has room for at most ${SANDBOX_LIMITS.widgets} custom widgets`
      if (totalStoryCodeBytes({ ...story, widgets: nextWidgets }) > SANDBOX_LIMITS.totalStoryCode)
        return `total custom code in this story cannot exceed ${SANDBOX_LIMITS.totalStoryCode} chars`
      return undefined
    },
    run: (story, widget) => ({ ...story, widgets: put(story.widgets ?? [], widget) }),
  }),
  remove_widget: tool({
    description: 'Remove a custom minigame or device widget from the story.',
    input: byId,
    target: ({ id }) => ({ part: 'widget', id }),
    run: (story, { id }) => {
      const widgets = (story.widgets ?? []).filter((widget) => widget.id !== id)
      return { ...story, ...(widgets.length > 0 ? { widgets } : { widgets: undefined }) }
    },
  }),
  direct_line: tool({
    description: [
      'Decide what the stage does during one line of a scene or an ending. `line` counts from 0. This replaces how the line was staged before; whatever you leave out, the stage chooses from the words. Leave out `stage` to give all of it back.',
      'effects (one per group plays at a time; `at` 0-1 is when it starts within the line): words: pop, wave, tremble, whisper. Speaker: hop, lunge (at the viewer), fear (shivers), knock (sent flying), aura (powers up). Camera: push (slow zoom), snap (sudden zoom), shake, tilt. Light: spot, flicker, flash, pulse (a red heartbeat at the edges), beams (stage lights sweep). Screen: lines (speed lines), bars (cinema bars), freeze (the picture stops, grey), rewind (a tape runs back: for memories and for old lies). Over the head: bang (!), ask (?), sweat, anger, love, stars, laugh, notes (music), dizzy, sleepy, idea. Crowd: comments, storm (hearts), combo (laugh counter). In the air: confetti, petals, sparks, smoke, fireworks, coins, embers. Broken picture: crack, glitch. An empty list keeps the stage still.',
      'shots move over the picture of the place: pan, pull, closer, rise, cuts, blur, hand (shaky), manga (panels), shade (a shadow appears), whip (whips round), drop (falls down), sway (drifts). cut hides a change of place. card fills the screen before the line, like "three hours later". music and mood stay until the place changes.',
      `sounds are heard with the line (at most ${STAGING_LIMITS.sounds}, on few lines, with something on stage that makes them): ${STAGE_SOUNDS.join(', ')}.`,
      `stand says where people are from this line on, until the place changes: ${STAGE_SPOTS.join(', ')}. The back row is smaller and darker, near is right before the viewer, away has left. It also brings on somebody who has not spoken yet. Whoever is not named keeps their place, so set it when people come, go, take sides or turn away, and let it fit the picture: a cook behind the counter, a boss at the head of the table.`,
      'moves send characters around while the line is said: keys from the first to the last moment (at 0-1), x -100 left edge to 100 right edge, y negative is up, size and tilt; the stage fills in between. Someone at x 160 is out of sight. Give 2-6 keys.',
      'voice is how the line is said: tone (one feeling), sound (one sound before the words, on few lines), gap (how soon the next line follows: none cuts in, quick, long), through (radio, phone, hall for an echo, thought). Left out, the voice follows the words, what the speaker does in (brackets) and their face, which is usually best.',
      'own plays effects that were written for this story with put_effect.',
      'show holds a picture up large while the line is said, such as the letter somebody talks about: an asset from find_pictures (things).',
    ].join(' '),
    input: z
      .object({
        part: z.enum(['scene', 'ending']),
        id: ItemId,
        line: z.number().int().min(0),
        stage: Staging.omit({ clip: true }).optional(),
      })
      .strict(),
    target: ({ part, id }) => ({ part, id }),
    refuse: (story, { part, id, line, stage }) => {
      const lines = linesOf(part === 'scene' ? story.scenes : story.endings, id)
      if (!lines[line]) return `the ${part} "${id}" has ${lines.length} lines, counted from 0`
      const lost = stage?.own?.find((own) => !story.effects?.some((effect) => effect.id === own.id))
      if (lost) return `there is no own effect "${lost.id}"; write it with put_effect first`
    },
    run: (story, { part, id, line, stage }) => {
      // Its creator paid for the clip and put it there, so new directions leave it in place.
      const clip = linesOf(part === 'scene' ? story.scenes : story.endings, id)[line]?.stage?.clip
      return stageLine(part, id, line, clip ? { ...stage, clip } : stage)(story)
    },
  }),
  show_clip: tool({
    description:
      'Show a clip from their library during one line, or take it away again by leaving out `clip`. `line` counts from 0.',
    input: z
      .object({
        part: z.enum(['scene', 'ending']),
        id: ItemId,
        line: z.number().int().min(0),
        clip: ClipName.optional(),
      })
      .strict(),
    target: ({ part, id }) => ({ part, id }),
    refuse: (story, { part, id, line }) =>
      lineOf(story, part, id, line) ? undefined : `the ${part} "${id}" has no line ${line}`,
    run: (story, { part, id, line, clip }) => {
      const { clip: _, ...stage } = lineOf(story, part, id, line)?.stage ?? {}
      const next = { ...stage, ...(clip && { clip }) }
      return stageLine(part, id, line, Object.keys(next).length > 0 ? next : undefined)(story)
    },
  }),
  set_world_bible: tool({
    description:
      'Set the Saga World Bible (premise, hard world laws, toneTags, writingStyle, worldClock, personaConfig, optional coldOpenVideoUrl). Enables the live Streaming Creative Director for long-form anime/manhwa/novel sagas.',
    input: SagaWorldBible,
    target: () => ({ part: 'saga', id: 'world-bible' }),
    run: (story, worldBible) => ({
      ...story,
      saga: { ...ensureSaga(story), worldBible },
    }),
  }),
  upsert_cast_voice: tool({
    description:
      'Add or update a deep Saga Cast Voice Sheet (archetype, speechStyle, 1-4 sampleLines, hiddenMotive, expressionAssets, optional blinkAssetId).',
    input: SagaCastVoice,
    target: ({ id }) => ({ part: 'saga', id }),
    run: (story, voice) => {
      const saga = ensureSaga(story)
      return {
        ...story,
        saga: { ...saga, castVoices: { ...saga.castVoices, [voice.id]: voice } },
      }
    },
  }),
  upsert_lore_entry: tool({
    description:
      'Add or update a keyword-triggered Saga Lorebook entry (injected only when keywords appear during play to save tokens).',
    input: SagaLoreEntry,
    target: ({ id }) => ({ part: 'saga', id }),
    run: (story, entry) => {
      const saga = ensureSaga(story)
      return {
        ...story,
        saga: { ...saga, lorebook: put(saga.lorebook, entry) },
      }
    },
  }),
  upsert_event_node: tool({
    description:
      'Add or update a node in the Saga Event-Graph DAG (prologue, main, side, or ending) with secret directorBrief, exitCriteria, min/maxTurnsInNode, defaultBackdrop, timeOfDay, defaultBgmMood, allowedCgIds, and featuredCastIds.',
    input: SagaEventNode.extend({ isStart: z.boolean().optional() }).strict(),
    target: ({ id }) => ({ part: 'saga', id }),
    run: (story, { isStart, ...node }) => {
      const saga = ensureSaga(story)
      return {
        ...story,
        saga: {
          ...saga,
          eventGraph: {
            ...saga.eventGraph,
            startNodeId: isStart ? node.id : saga.eventGraph.startNodeId,
            nodes: put(saga.eventGraph.nodes, node),
          },
        },
      }
    },
  }),
  connect_event_edge: tool({
    description:
      'Connect two Event-Graph nodes (from -> to) with an optional conditionHint. Replaces existing edge with the same (from, to) pair.',
    input: SagaEventEdge,
    target: ({ from, to }) => ({ part: 'saga', id: `${from}--${to}` }),
    run: (story, edge) => {
      const saga = ensureSaga(story)
      const filtered = saga.eventGraph.edges.filter(
        (existing) => !(existing.from === edge.from && existing.to === edge.to),
      )
      return {
        ...story,
        saga: {
          ...saga,
          eventGraph: { ...saga.eventGraph, edges: [...filtered, edge] },
        },
      }
    },
  }),
  register_event_cg: tool({
    description:
      'Bind an artwork assetId to a semantic Action Event CG tag (with caption, focalX/focalY, and cover/ambient-blur layout) for the Runtime Media Resolver.',
    input: SagaEventCg,
    target: ({ id }) => ({ part: 'saga', id }),
    run: (story, cg) => {
      const saga = ensureSaga(story)
      return {
        ...story,
        saga: { ...saga, eventCgs: put(saga.eventCgs, cg) },
      }
    },
  }),
  set_manhwa_cover: tool({
    description:
      'Configure 2:3 Manhwa/Manga Cover Typography (preset, kicker, subtitle, badge) displayed on Explore cards and story headers.',
    input: SagaCoverTypography,
    target: () => ({ part: 'saga', id: 'cover-typography' }),
    run: (story, coverTypography) => ({
      ...story,
      saga: { ...ensureSaga(story), coverTypography },
    }),
  }),
  set_saga_openings: tool({
    description:
      'Configure up to 8 selectable Opening Routes for a Saga (title, subtitle, coverAssetId, startNodeId, optional zero-cost scriptedFrames & openingChoices).',
    input: z.object({ openings: z.array(SagaOpeningRoute).max(8) }).strict(),
    target: () => ({ part: 'saga', id: 'openings' }),
    run: (story, { openings }) => {
      const saga = ensureSaga(story)
      return {
        ...story,
        saga: {
          ...saga,
          worldBible: { ...saga.worldBible, openings },
        },
      }
    },
  }),
  upsert_saga_command: tool({
    description:
      'Add or update a creator-defined / slash command on the Saga (e.g. /ไดอารี่, /โรแมนซ์, /กระดานประกาศ) with a hidden director directive injected cleanly when invoked by players.',
    input: SagaSlashCommand,
    target: ({ command }) => ({ part: 'saga', id: `cmd:${command}` }),
    run: (story, cmd) => {
      const saga = ensureSaga(story)
      const prev = saga.worldBible.commands ?? []
      const filtered = prev.filter((c) => c.command.toLowerCase() !== cmd.command.toLowerCase())
      return {
        ...story,
        saga: {
          ...saga,
          worldBible: {
            ...saga.worldBible,
            commands: [...filtered, cmd].slice(0, 16),
          },
        },
      }
    },
  }),
  set_node_video: tool({
    description:
      'Attach a validated cutscene video URL (own.clip.<id> or /files/video/*.mp4) to an existing Saga Event-Graph node.',
    input: z
      .object({
        nodeId: SagaEventNode.shape.id,
        videoUrl: SafeSagaVideoUrl.nullable(),
      })
      .strict(),
    target: ({ nodeId }) => ({ part: 'saga', id: `video:${nodeId}` }),
    refuse: (story, { nodeId }) => {
      const saga = story.saga
      if (!saga || saga.eventGraph.nodes.every((n) => n.id !== nodeId)) {
        return `there is no event node "${nodeId}"`
      }
      return undefined
    },
    run: (story, { nodeId, videoUrl }) => {
      const saga = ensureSaga(story)
      return {
        ...story,
        saga: {
          ...saga,
          eventGraph: {
            ...saga.eventGraph,
            nodes: saga.eventGraph.nodes.map((n) => {
              if (n.id !== nodeId) return n
              if (!videoUrl) {
                const { videoUrl: _drop, ...rest } = n
                return rest
              }
              return { ...n, videoUrl }
            }),
          },
        },
      }
    },
  }),
  set_style_bible: tool({
    description:
      'Set the Style Bible for consistent art direction across covers, characters, and CGs (6 curated presets, procedural 3D/pixel/stickman, or custom uploaded reference VisualDNA).',
    input: StoryStyleBible,
    target: () => ({ part: 'story', id: 'styleBible' }),
    run: (story, styleBible) => ({ ...story, styleBible }),
  }),
  set_presentation: tool({
    description:
      'Configure how the story plays and looks: display viewMode (drama, novel, chat-rp, game-stage), castLayout (group/focus), HUD preset (clean/romance/mystery/rpg/custom), AI tier, voice language, protagonistMode, Soul-only mode, reduceProtagonistSpeech, and enableDice.',
    input: StoryPresentation,
    target: () => ({ part: 'story', id: 'presentation' }),
    run: (story, presentation) => ({ ...story, presentation }),
  }),
  put_cast_matrix_cell: tool({
    description:
      'Attach one or more sprite asset IDs into a character 2D Outfit × Emotion matrix cell (e.g. outfit="school", emotion="blush").',
    input: z
      .object({
        castId: CreatedCastMember.shape.id,
        outfit: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/),
        emotion: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/),
        assets: z.array(z.string().min(1).max(140)).min(1).max(6),
      })
      .strict(),
    target: ({ castId }) => ({ part: 'cast', id: castId }),
    refuse: (story, { castId }) =>
      story.cast.some((c) => c.id === castId) ? undefined : `there is no character "${castId}"`,
    run: (story, { castId, outfit, emotion, assets }) => ({
      ...story,
      cast: story.cast.map((c) => {
        if (c.id !== castId) return c
        const prev = c.outfitSprites ?? {}
        return {
          ...c,
          outfitSprites: {
            ...prev,
            [outfit]: { ...(prev[outfit] ?? {}), [emotion]: assets },
          },
        }
      }),
    }),
  }),
  put_media_asset: tool({
    description:
      'Register or update a story-scoped Media Asset (Background+BGM bundle, Event CG, Video, or BGM) with optional eventScope restricting which events can use it. Capped at 150 AI-visible assets.',
    input: StoryMediaAsset,
    target: ({ id }) => ({ part: 'story', id: `media:${id}` }),
    run: (story, asset) => {
      const prev = story.mediaAssets ?? []
      const next = [...prev.filter((m) => m.id !== asset.id), asset].slice(0, 150)
      return { ...story, mediaAssets: next }
    },
  }),
  upsert_status_var: tool({
    description:
      'Add or update a dynamic status variable (numeric 0-100 or text such as Location, Target, Time) with optional HUD visibility toggle.',
    input: StoryStatusVar,
    target: ({ id }) => ({ part: 'meter', id }),
    run: (story, statusVar) => {
      const prev = story.statusVars ?? []
      const next = [...prev.filter((v) => v.id !== statusVar.id), statusVar].slice(0, 12)
      return { ...story, statusVars: next }
    },
  }),
  set_prologue: tool({
    description:
      'Add or update one of up to 5 alternative opening prologues using human-readable Stage Script DSL ({bg::...}, {media::...}, speaker::"line") plus starter choices and player quest.',
    input: StoryPrologue,
    target: ({ id }) => ({ part: 'scene', id: `prologue:${id}` }),
    run: (story, prologue) => {
      const prev = story.prologues ?? []
      const next = [...prev.filter((p) => p.id !== prologue.id), prologue].slice(0, 5)
      return { ...story, prologues: next }
    },
  }),
} as const
export type StoryToolName = keyof typeof STORY_TOOLS

const isToolName = (name: string): name is StoryToolName => Object.hasOwn(STORY_TOOLS, name)

const itemsOf = (story: CreatedStory, part: StoryPart): { id: string; name: string }[] => {
  if (part === 'cast') return story.cast
  if (part === 'meter') {
    return [
      ...story.meters.map(({ id, label }) => ({ id, name: label })),
      ...(story.statusVars ?? []).map(({ id, label }) => ({ id, name: label })),
    ]
  }
  if (part === 'scene') {
    return [
      ...story.scenes,
      ...(story.prologues ?? []).map(({ id, title }) => ({ id: `prologue:${id}`, name: title })),
    ]
  }
  if (part === 'effect') return story.effects ?? []
  if (part === 'rig') return story.rigs ?? []
  if (part === 'widget') return story.widgets ?? []
  if (part === 'thing') return thingsIn(story)
  if (part === 'item') return story.items ?? []
  if (part === 'ending') return story.endings.map(({ id, title }) => ({ id, name: title }))
  if (part === 'saga') {
    const saga = story.saga
    return [
      { id: 'saga', name: story.title },
      ...(saga?.eventGraph.nodes ?? []).map(({ id, title }) => ({ id, name: title })),
      ...(saga?.eventGraph.edges ?? []).map(({ from, to, conditionHint }) => ({
        id: `${from}--${to}`,
        name: conditionHint ? `${from} → ${to} (${conditionHint})` : `${from} → ${to}`,
      })),
      ...(saga?.lorebook ?? []).map(({ id, keywords }) => ({ id, name: keywords[0] ?? id })),
      ...(saga?.eventCgs ?? []).map(({ id, caption }) => ({ id, name: caption || id })),
      ...(saga?.coverTypography ? [{ id: 'cover-typography', name: story.title }] : []),
      ...(saga?.worldBible.openings?.length ? [{ id: 'openings', name: story.title }] : []),
      ...(saga?.worldBible.commands ?? []).map(({ command, label }) => ({
        id: `cmd:${command}`,
        name: label || command,
      })),
      ...(saga?.eventGraph.nodes ?? [])
        .filter((n) => Boolean(n.videoUrl))
        .map(({ id, title }) => ({ id: `video:${id}`, name: title })),
    ]
  }
  return [
    { id: 'story', name: story.title },
    ...(story.styleBible ? [{ id: 'styleBible', name: story.styleBible.preset }] : []),
    ...(story.presentation ? [{ id: 'presentation', name: story.presentation.viewMode }] : []),
    ...(story.mediaAssets ?? []).map(({ id, name }) => ({ id: `media:${id}`, name })),
  ]
}

function codeOf(story: CreatedStory, target: StoryTarget): string | undefined {
  if (target.part === 'rig') return story.rigs?.find((r) => r.id === target.id)?.code
  if (target.part === 'widget') return story.widgets?.find((w) => w.id === target.id)?.code
  if (target.part === 'effect') return story.effects?.find((e) => e.id === target.id)?.code
  return undefined
}

export interface StoryToolLimits {
  /** Whether a picture or clip exists. Stories may only use those that do. */
  hasPicture: (id: string) => boolean
  /** What keeps the code of an effect from running at all. Only the server can tell. */
  codeError?: ((code: string) => string | undefined) | undefined
  rigCodeError?: ((code: string) => string | undefined) | undefined
  widgetCodeError?: ((code: string, kind: 'minigame' | 'device') => string | undefined) | undefined
  /** Nothing but this item may change. */
  only?: StoryTarget | undefined
  /** What a thing with this picture does by itself. */
  jobOf?: ((asset: string) => Partial<StoryThing>) | undefined
}
type ToolResult =
  { ok: true; story: CreatedStory; change: StoryChange } | { ok: false; why: string }

const no = (why: string): ToolResult => ({ ok: false, why })
const whatIsWrong = ({ issues }: z.ZodError) =>
  issues
    .slice(0, 5)
    .map(({ path, message }) => `${path.join('.') || 'input'}: ${message}`)
    .join('; ')

function pictureOf(story: CreatedStory, { part, id }: StoryTarget): string | undefined {
  if (part === 'cast') return story.cast.find((it) => it.id === id)?.portrait
  if (part === 'scene') return story.scenes.find((it) => it.id === id)?.backdrop
  if (part === 'ending') return story.endings.find((it) => it.id === id)?.backdrop
  if (part === 'thing') return thingsIn(story).find((it) => it.id === id)?.asset
  if (part === 'item') return story.items?.find((it) => it.id === id)?.asset
  return part === 'story' ? story.cover?.backdrop : undefined
}

/** A new thing does what its picture is for, unless it was told otherwise. */
function withJob(
  story: CreatedStory,
  input: { scene: string; thing: StoryThing },
  jobOf: NonNullable<StoryToolLimits['jobOf']>,
) {
  const { thing } = input
  const isNew = thingsIn(story).every(({ id }) => id !== thing.id)
  return isNew ? { ...input, thing: { ...jobOf(thing.asset), ...thing } } : input
}

/** Runs one tool. A refusal says what to do differently, for whoever called it. */
export function runStoryTool(
  story: CreatedStory,
  name: string,
  rawInput: unknown,
  limits: StoryToolLimits,
): ToolResult {
  if (!isToolName(name)) return no(`there is no tool called ${name}`)
  const { input, target: targetOf, refuse, run } = STORY_TOOLS[name] as unknown as Tool<z.ZodType>
  const parsed = input.safeParse(rawInput)
  if (!parsed.success) return no(whatIsWrong(parsed.error))
  const { only, jobOf } = limits
  const data =
    name === 'put_thing' && jobOf
      ? withJob(story, parsed.data as { scene: string; thing: StoryThing }, jobOf)
      : parsed.data
  const target = targetOf(data)
  if (only && (only.part !== target.part || only.id !== target.id))
    return no(`only the ${only.part} "${only.id}" may change this time`)

  const codeCheck =
    name === 'put_effect'
      ? limits.codeError?.((data as OwnEffect).code)
      : name === 'put_actor_rig'
        ? limits.rigCodeError?.((data as ActorRig).code)
        : name === 'put_widget'
          ? limits.widgetCodeError?.((data as SandboxWidget).code, (data as SandboxWidget).kind)
          : undefined
  const refusal = refuse?.(story, data) ?? codeCheck
  if (refusal) return no(refusal)

  const next = CreatedStory.safeParse(run(story, data))
  if (!next.success) return no(whatIsWrong(next.error))
  const picture = pictureOf(next.data, target)
  const { clip, stage, thing, phone, keepsake } = data as {
    phone?: StoryItem['phone']
    clip?: string
    stage?: Staging
    thing?: StoryThing
    keepsake?: { asset: string }
  }
  const onPhone = thing?.phone ?? phone
  const wanted = [picture, keepsake?.asset, ...(onPhone ? picturesOnPhone(onPhone) : [])]
  const missing = wanted.find((id) => id && !limits.hasPicture(id))
  if (missing) return no(`there is no picture called ${missing}`)
  if (stage?.show && !limits.hasPicture(stage.show))
    return no(`there is no picture called ${stage.show}`)
  if (clip && !limits.hasPicture(clip)) return no(`there is no clip called ${clip}`)
  const find = (from: CreatedStory) => itemsOf(from, target.part).find(({ id }) => id === target.id)
  const [before, after] = [find(story), find(next.data)]
  const isRemove = name.startsWith('remove_')
  if (isRemove && (!before || after))
    return no(before ? 'a story needs at least one' : `there is no ${target.part} "${target.id}"`)
  const did: StoryChange['did'] = isRemove ? 'removed' : before ? 'changed' : 'added'
  const code = did !== 'removed' ? codeOf(next.data, target) : undefined
  return {
    ok: true,
    story: next.data,
    change: {
      ...target,
      did,
      name: (after ?? before)?.name ?? target.id,
      ...(code ? { code } : {}),
    },
  }
}
