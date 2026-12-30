import { z } from 'zod'
import { ActorVisual, StageVisual } from './actorVisual.ts'
import { BOND_LIMIT, MeterFace } from './branchingStory.ts'
import {
  CatalogCastMember,
  CatalogChapter,
  CatalogChoiceOption,
  CatalogEnding,
  CatalogEpisode,
  CatalogRelationshipSpec,
} from './catalog.ts'
import { StoryDevice } from './device.ts'
import { AnswerChallenge, TALK_MODES } from './interaction.ts'
import { HeldItem, ITEM_LIMITS } from './item.ts'
import { OldLieShape, ToldBefore } from './oldLie.ts'
import { OWN_EFFECT_LIMITS, OwnEffect } from './ownEffect.ts'
import { PAST_LIMITS } from './pastExcuse.ts'
import { StoryPhone } from './phone.ts'
import { cleanSingleLineText } from './player.ts'
import { ActorRig, SANDBOX_LIMITS, SandboxWidget } from './sandboxWidget.ts'
import { AssetId, Locale, Slug } from './scenario.ts'
import { AnswerTone, Staging, VoiceStaging } from './staging.ts'
import { EndingKeepsake } from './storyExtras.ts'
import { StoryTheme } from './storyTheme.ts'
import { PlacedThing, THING_LIMITS } from './thing.ts'
import { CastPose } from './turn.ts'

const Said = z.object({ th: cleanSingleLineText(2, 240), en: cleanSingleLineText(2, 240) }).strict()
const Offer = z
  .object({
    label: z.object({ th: cleanSingleLineText(2, 90), en: cleanSingleLineText(2, 90) }).strict(),
    reply: Said,
  })
  .strict()

const SaidBy = Said.extend({ who: z.enum(['lead', 'ally', 'gossip', 'narrator']) }).strict()
const PrivateTalk = z
  .object({ open: Said, right: Offer, wrong: Offer, payoff: z.array(SaidBy).min(1).max(3) })
  .strict()

/** What the cast answers in one catalogue episode when a single player walks through it. */
/** What anybody may play without an account, to see what this is about. */
export const GUEST_STORIES: readonly string[] = [
  'case-01-first-day',
  'uw-01-donut-heist',
  'uw-02-backyard-war',
  'uw-03-same-bank-twice',
  'uw-04-dragon-egg-hatch',
  'uw-05-purple-porch-slippers',
  'uw-06-pixel-dungeon-audit',
  'uw-07-neon-heist-ep1',
  'uw-08-neon-heist-ep2',
  'uw-09-neon-heist-ep3',
  'uw-10-bomb-manual-coop',
  'uw-11-courtroom-duel',
  'uw-12-skytrain-traitor',
]

export const SoloScript = z
  .object({
    reactions: z.record(Slug, SaidBy),
    believed: z.array(Said).length(4),
    doubted: z.array(Said).length(4),
    ally: PrivateTalk,
    gossip: PrivateTalk,
    /** The hidden ending: which answers open it, and who has to be on the player's side. */
    secret: z
      .object({
        picks: z.array(Slug).min(1).max(2),
        via: z.enum(['ally', 'gossip']).optional(),
      })
      .strict(),
    wordsEn: z
      .object({
        must: z.array(cleanSingleLineText(1, 32)).min(4).max(8),
        banned: z.array(cleanSingleLineText(1, 32)).min(4).max(8),
      })
      .strict(),
  })
  .strict()
export type SoloScript = z.infer<typeof SoloScript>

const SoloCastMember = CatalogCastMember.pick({
  id: true,
  assetId: true,
  nameTh: true,
  nameEn: true,
  personalityTh: true,
  personalityEn: true,
  relationshipTh: true,
  relationshipEn: true,
  secretTipTh: true,
  secretTipEn: true,
}).strict()

/** The part of an episode that playing alone needs; every catalogue episode has it. */
export const SoloEpisode = CatalogEpisode.pick({
  id: true,
  episodeNumber: true,
  titleTh: true,
  titleEn: true,
  words: true,
})
  .extend({
    relationship: CatalogRelationshipSpec.omit({
      initialStatusTh: true,
      initialStatusEn: true,
    }).strict(),
    cast: z.tuple([SoloCastMember, SoloCastMember, SoloCastMember]),
    chapters: z
      .array(
        CatalogChapter.omit({ actNumber: true, kind: true, nextChapterIds: true })
          .extend({ choices: z.array(CatalogChoiceOption.omit({ nextChapterId: true })).max(3) })
          .strict(),
      )
      .length(5),
    endings: z
      .array(
        CatalogEnding.pick({
          kind: true,
          titleTh: true,
          titleEn: true,
          epilogueTh: true,
          epilogueEn: true,
        }).strict(),
      )
      .length(4),
  })
  .strict()
export type SoloEpisode = z.infer<typeof SoloEpisode>

/** A main stage has no catalogue episode, so its one-player story brings its own. */
export const StageSoloStory = z.object({ episode: SoloEpisode, script: SoloScript }).strict()
export type StageSoloStory = z.infer<typeof StageSoloStory>

/** The story node an ending lives at, which is also how a device remembers finding it. */
export const soloEndingId = (kind: CatalogEnding['kind']) => `ending-${kind.replace('_', '-')}`

const Swing = z
  .object({
    lead: z.number().int().min(-BOND_LIMIT).max(BOND_LIMIT),
    crowd: z.number().int().min(-BOND_LIMIT).max(BOND_LIMIT),
  })
  .strict()

export const SOLO_EXCUSE_MAX_CHARS = 600
const SOLO_TALK_MAX_ROUNDS = 6

export const SoloRules = z
  .object({
    meterStep: z.number().int().positive(),
    goalAboveStart: Swing,
    minExcuseChars: z.number().int().positive(),
    maxExcuseChars: z.number().int().positive(),
    /** In a room, the points the best excuse needs for the character to believe it. */
    roomPass: z.number().int().min(1).max(1000),
    speakSeconds: z.number().int().positive(),
    /** How long a pause ends the player's turn to speak. */
    pauseMs: z.number().int().min(500).max(3000),
    /** One excuse is a short argument: every reply sways the listener until they make up their mind. */
    talk: z
      .object({
        rounds: z.number().int().min(1).max(SOLO_TALK_MAX_ROUNDS),
        winAt: z.number().int().positive().max(BOND_LIMIT),
        maxSway: z.number().int().positive(),
        wordBonus: z.number().int().min(0),
      })
      .strict(),
    swings: z
      .object({
        believed: Swing,
        doubted: Swing,
        rightOffer: Swing,
        wrongOffer: Swing,
        allyPayoff: Swing,
        gossipPayoff: Swing,
      })
      .strict(),
    copy: z
      .object({
        answer: Said,
        whoToSee: Said,
        see: Said,
        alone: Said,
        offer: Said,
      })
      .strict(),
  })
  .strict()
export type SoloRules = z.infer<typeof SoloRules>

/** Which version of a player-made story is being played; its creator's draft is 0. */
const StoryVersion = z.number().int().min(0)
export const DRAFT_VERSION = 0

export const SoloMicRequest = z
  .object({ locale: Locale, version: StoryVersion.optional() })
  .strict()

const Sway = z.number().int().min(-BOND_LIMIT).max(BOND_LIMIT)

const SoloTalk = z
  .object({
    said: z
      .array(
        z
          .object({
            you: z.string().min(1).max(SOLO_EXCUSE_MAX_CHARS),
            them: z.string().min(1).max(SOLO_EXCUSE_MAX_CHARS),
          })
          .strict(),
      )
      .min(1)
      .max(SOLO_TALK_MAX_ROUNDS),
    sway: Sway,
  })
  .strict()
export type SoloTalk = z.infer<typeof SoloTalk>

export const SOLO_MEMORY_LIMITS = { entries: 12, fact: 120, name: 20 } as const
const Fact = cleanSingleLineText(1, SOLO_MEMORY_LIMITS.fact)
const MAX_CAST = 6

/** Who stands close enough to hear what the player says. */
const Near = z.array(Slug).max(MAX_CAST).optional()

/** One thing the player claimed, and who heard it. */
export const SoloMemory = z
  .object({
    to: Slug,
    fact: Fact,
    /** Who else knows by now. Without it, everybody. */
    heard: Near,
    /** Said in private, so it does not get around. */
    quiet: z.literal(true).optional(),
  })
  .strict()
export type SoloMemory = z.infer<typeof SoloMemory>

/** What the player arranged with somebody behind the listener's back, for their next words there. */
export const SoloPact = z
  .object({
    who: Slug,
    /** The question it was made at; it is worth nothing anywhere else. */
    at: Slug,
    asked: Fact,
    keeps: z.boolean(),
    /** What they will say in front of everybody. */
    line: z.string().min(1).max(SOLO_EXCUSE_MAX_CHARS),
    done: z.literal(true).optional(),
  })
  .strict()
export type SoloPact = z.infer<typeof SoloPact>

/** What somebody asks the player before the story begins. */
export const AskedBefore = z.object({ who: Slug, ...OldLieShape }).strict()
export type AskedBefore = z.infer<typeof AskedBefore>

/** Excuses the player made in other stories, the latest first. */
const PastExcuses = z
  .array(cleanSingleLineText(1, PAST_LIMITS.chars))
  .max(PAST_LIMITS.excuses)
  .optional()

export const SoloState = z
  .object({
    nodeId: Slug,
    bonds: z.record(Slug, z.number().int().min(-BOND_LIMIT).max(BOND_LIMIT)),
    /** What they have looked at closely, which their own device keeps count of. */
    clues: z.array(Slug).max(100),
    flags: z.array(Slug).max(120),
    usedWords: z.array(z.string().min(1).max(32)).max(20),
    /** The argument going on right now, if the listener has not made up their mind. */
    talk: SoloTalk.optional(),
    /** What characters remember, oldest first. It comes from the player's device, like all of this. */
    memory: z.array(SoloMemory).max(SOLO_MEMORY_LIMITS.entries).optional(),
    pact: SoloPact.optional(),
    before: ToldBefore.optional(),
    /** The last thing they told somebody, for the next part to quote. */
    told: ToldBefore.optional(),
    /** Who bets that the player gets away with the next excuse, and who does not. */
    bets: z.record(Slug, z.boolean()).optional(),
    past: PastExcuses,
    version: StoryVersion.optional(),
    /** This one time of playing it, so that a creator can see where people stop. */
    play: z.uuid().optional(),
    /** Signed token allowing an unauthenticated visitor to try the first scene. */
    previewToken: z.string().max(400).optional(),
  })
  .strict()
export type SoloState = z.infer<typeof SoloState>

export const SoloTurnRequest = z
  .object({
    locale: Locale,
    move: z.discriminatedUnion('kind', [
      z
        .object({
          kind: z.literal('start'),
          draft: z.literal(true).optional(),
          /** Which ending of the part before a creator wants to try their opening for. */
          after: Slug.optional(),
          past: PastExcuses,
        })
        .strict(),
      z
        .object({
          kind: z.literal('choice'),
          state: SoloState,
          option: z.number().int().min(0).max(7),
        })
        .strict(),
      /** Uses an active item action from the player's bag. */
      z.object({ kind: z.literal('use-item'), state: SoloState, item: Slug }).strict(),
      /** Submits a deterministic text/passcode answer for an `input` challenge. */
      z
        .object({
          kind: z.literal('input'),
          state: SoloState,
          text: z.string().trim().min(1).max(80),
          triesUsed: z.number().int().min(1).max(5).optional(),
        })
        .strict(),
      /** Submits a numeric value for a `slider` challenge. */
      z
        .object({
          kind: z.literal('slider'),
          state: SoloState,
          value: z.number().min(-10_000).max(10_000),
        })
        .strict(),
      /** Presents a held item/evidence for an `evidence` challenge. */
      z.object({ kind: z.literal('evidence'), state: SoloState, item: Slug }).strict(),
      /** Reports the finished outcome of a sandboxed `minigame` challenge. */
      z
        .object({
          kind: z.literal('minigame'),
          state: SoloState,
          outcome: z.enum(['great', 'win', 'lose']),
          score: z.number().min(0).max(1000).optional(),
        })
        .strict(),
      /** Gives, takes, swaps or buys something. */
      z.object({ kind: z.literal('deal'), state: SoloState, deal: Slug }).strict(),
      /** Walks to another place on the map. */
      z.object({ kind: z.literal('walk'), state: SoloState, to: Slug }).strict(),
      /** Goes through a door they have opened. */
      z.object({ kind: z.literal('door'), state: SoloState, thing: Slug }).strict(),
      z
        .object({
          kind: z.literal('say'),
          state: SoloState,
          text: z.string().trim().min(1).max(SOLO_EXCUSE_MAX_CHARS),
          /** Something they found, held up while they talk. */
          show: Slug.optional(),
          /** What the characters may call them. */
          name: cleanSingleLineText(1, SOLO_MEMORY_LIMITS.name).optional(),
          near: Near,
        })
        .strict(),
    ]),
  })
  .strict()
export type SoloTurnRequest = z.infer<typeof SoloTurnRequest>

export const SOLO_CHAT_LIMITS = { text: 200, thread: 12, bubbles: 3, perStop: 5, group: 4 } as const

/** One bubble between the player and a character, on the player's phone. */
export const SoloChatMessage = z
  .object({
    mine: z.literal(true).optional(),
    text: cleanSingleLineText(1, SOLO_CHAT_LIMITS.text),
    /** The name of something they sent a picture of. */
    photo: cleanSingleLineText(1, 40).optional(),
    /** Who wrote it, in a group. */
    who: Slug.optional(),
  })
  .strict()
export type SoloChatMessage = z.infer<typeof SoloChatMessage>

/** Texting somebody in the story. The device keeps the thread, like everything else about a play. */
export const SoloChatRequest = z
  .object({
    locale: Locale,
    state: SoloState,
    to: Slug,
    text: cleanSingleLineText(1, SOLO_CHAT_LIMITS.text),
    show: Slug.optional(),
    name: cleanSingleLineText(1, SOLO_MEMORY_LIMITS.name).optional(),
    thread: z.array(SoloChatMessage).max(SOLO_CHAT_LIMITS.thread),
  })
  .strict()
export type SoloChatRequest = z.infer<typeof SoloChatRequest>

/** No bubbles means that it was read and left at that. */
export const SoloChatReply = z
  .object({
    bubbles: z.array(cleanSingleLineText(1, SOLO_CHAT_LIMITS.text)).max(SOLO_CHAT_LIMITS.bubbles),
    noted: SoloMemory.optional(),
  })
  .strict()
export type SoloChatReply = z.infer<typeof SoloChatReply>

/** Pulling somebody aside, away from the one who waits for an answer. */
export const SoloAsideRequest = z
  .object({
    locale: Locale,
    state: SoloState,
    to: Slug,
    text: cleanSingleLineText(1, SOLO_CHAT_LIMITS.text),
    name: cleanSingleLineText(1, SOLO_MEMORY_LIMITS.name).optional(),
  })
  .strict()
export type SoloAsideRequest = z.infer<typeof SoloAsideRequest>

/** Without a pact they did not even listen. */
export const SoloAsideReply = z
  .object({
    say: z.string().min(1).max(SOLO_EXCUSE_MAX_CHARS).optional(),
    voice: z.string().max(6000).optional(),
    pact: SoloPact.optional(),
  })
  .strict()
export type SoloAsideReply = z.infer<typeof SoloAsideReply>

/** What the cast writes in their group chat, by themselves or when the player joins in. */
export const SoloGroupRequest = z
  .object({
    locale: Locale,
    state: SoloState,
    /** Everybody in the group: whom the player has met. */
    members: z.array(Slug).min(2).max(MAX_CAST),
    /** The excuse they had their bets on, and whether it worked. */
    settled: z
      .object({ excuse: cleanSingleLineText(1, SOLO_CHAT_LIMITS.text), worked: z.boolean() })
      .strict()
      .optional(),
    /** What the player writes in the group. */
    text: cleanSingleLineText(1, SOLO_CHAT_LIMITS.text).optional(),
    name: cleanSingleLineText(1, SOLO_MEMORY_LIMITS.name).optional(),
    thread: z.array(SoloChatMessage).max(SOLO_CHAT_LIMITS.thread),
  })
  .strict()
export type SoloGroupRequest = z.infer<typeof SoloGroupRequest>

export const SoloGroupReply = z
  .object({
    messages: z
      .array(z.object({ who: Slug, text: cleanSingleLineText(1, SOLO_CHAT_LIMITS.text) }).strict())
      .max(SOLO_CHAT_LIMITS.group),
    bets: z.record(Slug, z.boolean()).optional(),
  })
  .strict()
export type SoloGroupReply = z.infer<typeof SoloGroupReply>

const SoloBeat = z
  .object({
    /** A cast id, "you", or nothing for the narrator. */
    who: Slug.optional(),
    say: z.string().min(1).max(SOLO_EXCUSE_MAX_CHARS),
    pose: CastPose.optional(),
    stage: Staging.optional(),
    /** Fetches this line spoken out loud; missing when it is not spoken. */
    voice: z.string().max(6000).optional(),
    place: z
      .object({
        name: z.string(),
        backdrop: AssetId,
        stageVisual: StageVisual.optional(),
        things: z.array(PlacedThing).max(THING_LIMITS.inScene).optional(),
        dark: z.literal(true).optional(),
      })
      .strict(),
  })
  .strict()
export type SoloBeat = z.infer<typeof SoloBeat>

/** One line read out loud for somebody writing a story. */
export const ListenRequest = z
  .object({
    locale: Locale,
    say: z.string().min(1).max(SOLO_EXCUSE_MAX_CHARS),
    /** Nobody means the narrator. */
    who: z.object({ portrait: AssetId, voice: AssetId.optional() }).strict().optional(),
    pose: CastPose.optional(),
    voice: VoiceStaging.optional(),
  })
  .strict()
export type ListenRequest = z.infer<typeof ListenRequest>

export const SOLO_DOUBT_REASONS = ['banned-word', 'too-short', 'no-word', 'not-convincing'] as const

export const SoloTurnResponse = z
  .object({
    title: z.string(),
    theme: StoryTheme.optional(),
    state: SoloState,
    act: z.object({ now: z.number().int().min(1), total: z.number().int().min(1) }).strict(),
    cast: z
      .array(
        z
          .object({
            id: Slug,
            name: z.string(),
            portrait: AssetId,
            visual: ActorVisual.optional(),
          })
          .strict(),
      )
      .max(MAX_CAST),
    meters: z.array(
      z
        .object({
          label: z.string(),
          value: z.number().int().min(0).max(100),
          goal: z.number().int().min(0).max(100),
          change: z.number().int(),
          ...MeterFace,
        })
        .strict(),
    ),
    verdict: z
      .object({
        believed: z.boolean(),
        reason: z.enum(SOLO_DOUBT_REASONS).optional(),
        word: z.string().optional(),
      })
      .strict()
      .optional(),
    beats: z.array(SoloBeat).min(1).max(400),
    /** What the player found in places they have left. */
    found: z.array(PlacedThing).max(100).optional(),
    /** What lies nowhere: what they were given, and what may be hidden around here. */
    items: z.array(HeldItem).max(ITEM_LIMITS.inStory).optional(),
    /** What the player just got or gave away. */
    passed: z.object({ got: HeldItem.optional(), gave: HeldItem.optional() }).strict().optional(),
    /** What is on the phones among these things, by the id of the thing. */
    phones: z.record(Slug, StoryPhone).optional(),
    /** Interactive devices (terminal, dossier, recorder, scanner, custom, phone) by item/thing id. */
    devices: z.record(Slug, StoryDevice).optional(),
    /** What somebody just made a note of, to hold against the player later. */
    noted: SoloMemory.optional(),
    asked: AskedBefore.optional(),
    /** What happened in the part before, for a player who goes on from there. */
    recap: z
      .object({
        part: z.number().int().min(2),
        title: z.string(),
        ending: z.string(),
        said: z.string().optional(),
      })
      .strict()
      .optional(),
    /** Whom the player can call when they are stuck. */
    helper: Slug.optional(),
    /** What this story leaves out. */
    without: z.array(z.enum(['witness', 'bets'])).optional(),
    /** The story's own effects that these beats play. */
    effects: z.array(OwnEffect).max(OWN_EFFECT_LIMITS.effects).optional(),
    /** Sandboxed Canvas 2D / Math actor rigs referenced by `visual.kind === 'custom-2d'`. */
    rigs: z.array(ActorRig).max(SANDBOX_LIMITS.rigs).optional(),
    /** Sandboxed interactive minigame / custom device widgets. */
    widgets: z.array(SandboxWidget).max(SANDBOX_LIMITS.widgets).optional(),
    /** Set when a signed-out visitor is trying the first scene from a shareable link. */
    preview: z
      .object({
        remaining: z.number().int().min(0).max(1),
        requiresSignIn: z.boolean().optional(),
      })
      .strict()
      .optional(),
    next: z.discriminatedUnion('kind', [
      z
        .object({
          kind: z.literal('answer'),
          prompt: z.string(),
          timerSec: z.number().int().min(5).max(120).optional(),
          timeoutIndex: z.number().int().min(0).optional(),
          challenge: AnswerChallenge.optional(),
          options: z
            .array(
              z
                .object({
                  index: z.number().int(),
                  label: z.string(),
                  tone: AnswerTone.optional(),
                  watchers: z.array(Slug).max(3).optional(),
                  /** What has to be found in this place first. */
                  missing: z.array(Slug).optional(),
                  /** Which meters this answer moves, by their place in `meters`. Not which way. */
                  stirs: z.array(z.number().int()).optional(),
                })
                .strict(),
            )
            .max(8),
          deals: z
            .array(
              z
                .object({
                  id: Slug,
                  who: z.string(),
                  wants: HeldItem.optional(),
                  gives: HeldItem.optional(),
                  price: z
                    .object({ label: z.string(), amount: z.number().int() })
                    .strict()
                    .optional(),
                  byTalk: z.literal(true).optional(),
                  /** They have what it takes. */
                  canPay: z.boolean(),
                  /** They will, once they find this around here. */
                  missing: z.array(Slug).optional(),
                })
                .strict(),
            )
            .max(ITEM_LIMITS.deals)
            .optional(),
          /** Where they can walk to, the place they are in included. */
          map: z
            .array(
              z
                .object({
                  to: Slug,
                  name: z.string(),
                  backdrop: AssetId,
                  isHere: z.boolean(),
                  isOpen: z.boolean(),
                  isNew: z.boolean(),
                  /** It opens once they find this around here. */
                  missing: z.array(Slug).optional(),
                })
                .strict(),
            )
            .max(ITEM_LIMITS.map)
            .optional(),
          say: z
            .object({
              to: z.string(),
              /** Their id among the cast. */
              id: Slug.optional(),
              mode: z.enum(TALK_MODES).optional(),
              goal: z.string().optional(),
              must: z.array(z.object({ word: z.string(), used: z.boolean() }).strict()),
              banned: z.array(z.string()),
              maxChars: z.number().int().positive(),
              /** Fetches what the listener mumbles while making up their mind. */
              thinking: z.string().max(6000).optional(),
              /** How close the listener is to giving in (+goal) or walking off (-goal). */
              talk: z
                .object({
                  sway: Sway,
                  goal: z.number().int().positive(),
                  left: z.number().int().positive(),
                })
                .strict()
                .optional(),
            })
            .strict()
            .optional(),
        })
        .strict(),
      z
        .object({
          kind: z.literal('ending'),
          id: Slug,
          tone: z.enum(['good', 'bad', 'funny', 'secret']),
          title: z.string(),
          text: z.string(),
          /** How many endings the story has. */
          total: z.number().int().positive().optional(),
          /** The player may take the story and change it into their own. */
          canRemix: z.literal(true).optional(),
          /** Keepsake added to the player's trophy shelf for this ending. */
          keepsake: EndingKeepsake.optional(),
          /** What leads on to another story. */
          leadsTo: z
            .object({
              id: Slug,
              title: z.string(),
              line: z.string(),
              /** The same story goes on. */
              part: z.number().int().min(2).optional(),
              backdrop: AssetId.optional(),
            })
            .strict()
            .optional(),
        })
        .strict(),
    ]),
  })
  .strict()
export type SoloTurnResponse = z.infer<typeof SoloTurnResponse>

/** The endings somebody has reached, by story. */
export const StoryProgress = z
  .object({ stories: z.array(z.object({ story: Slug, endings: z.array(Slug) }).strict()) })
  .strict()
export type StoryProgress = z.infer<typeof StoryProgress>
