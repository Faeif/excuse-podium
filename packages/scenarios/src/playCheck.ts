import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CREATED_STORY_LIMITS,
  type CreatedStory,
  canExamine,
  compileCreatedStory,
  coverOf,
  findStoryProblems,
  LOCALES,
  type Locale,
  matchesLiveWord,
  optionsOf,
  picturesOnPhone,
  playMinutes,
  playTest,
  thingsIn,
  unquote,
  unreachedEndings,
} from '@ep/contracts'
import { getCatalogEpisodeById } from './catalog.ts'
import { playInBoth, type WrittenPlay } from './plays.ts'
import { loadStoryVoices } from './voices.ts'

const STAGES_DIR = fileURLToPath(new URL('../stages', import.meta.url))

const THAI = /[ก-ฮะ-ฺเ-๎]/
/** The player can be anybody, so their own words may not say who. */
const GENDERED = { th: /ครับ|ค่ะ|คะ(?![ก-๙])|(?<![ก-๙])(?:ผม|หนู|ดิฉัน)(?![ก-๙]{0,1}ม)/, en: /$^/ }
const SAYS_TWIST = /ทวิสต์|plot twist/i
const MALE = /ครับ|(?<![ก-๙])ผม(?=[ก-๙ ])/g
const FEMALE = /ค่ะ|(?<![ก-๙])ดิฉัน/g
const CLEAR_LEAD = 3
const LONGEST_LINE = { th: 190, en: 230 }
const MOST_OF_ONE_ENDING = 60
const RUNS = 300
const NEEDS = {
  scenes: 13,
  lines: 46,
  minutes: 7,
  endings: 5,
  forks: 2,
  talks: 3,
  things: 5,
  staged: 12,
  shots: 4,
  moods: 2,
  moves: 1,
  sounds: 5,
  stands: 4,
  acts: 3,
  hook: 200,
}

const pictures = JSON.parse(
  readFileSync(new URL('../../assets/manifest.json', import.meta.url), 'utf8'),
) as object

const linesOf = ({ scenes, endings, follows }: CreatedStory) => [
  ...(follows?.openings.flatMap(({ lines }) => lines) ?? []),
  ...scenes.flatMap(({ lines }) => lines),
  ...endings.flatMap(({ lines }) => lines),
]
const repliesOf = ({ scenes }: CreatedStory) =>
  scenes.flatMap(({ after, deals = [] }) => [
    ...(after.kind === 'ask'
      ? [...after.options, ...(after.say ? [after.say.believed, after.say.doubted] : [])].flatMap(
          ({ reply }) => reply ?? [],
        )
      : []),
    ...deals.flatMap(({ reply }) => reply ?? []),
  ])

function wording(story: CreatedStory, locale: Locale): string[] {
  const found: string[] = []
  const spoken = [...linesOf(story), ...repliesOf(story)]
  const nameOf = (who?: string) => story.cast.find(({ id }) => id === who)?.name ?? ''
  for (const { who, say } of spoken) {
    const start = `"${say.slice(0, 40)}"`
    if (say.length > LONGEST_LINE[locale]) found.push(`too long to say (${say.length}): ${start}`)
    if (who === 'you' && GENDERED[locale].test(say))
      found.push(`gives the player a gender: ${start}`)
    if (unquote(say, nameOf(who)) !== null) found.push(`${who} narrates themselves: ${start}`)
  }
  for (const { label } of story.scenes.flatMap(optionsOf)) {
    if (GENDERED[locale].test(label)) found.push(`gives the player a gender: "${label}"`)
  }
  const { must, banned } = story.words
  if (Math.min(must.length, banned.length) < 4) found.push('needs 4 to 8 words of each kind')
  for (const word of must) {
    if (banned.some((bad) => matchesLiveWord(word, bad)))
      found.push(`"${word}" hides a banned word`)
  }
  const all = JSON.stringify(story)
  if (SAYS_TWIST.test(all)) found.push('somebody announces the twist')
  if (locale === 'en' && THAI.test(all)) found.push('Thai letters in the English text')
  return found
}

function voices({ cast, scenes, endings }: CreatedStory): string[] {
  const { portraits, narrator } = loadStoryVoices()
  const used = cast.map(({ portrait, voice }) => portraits[voice ?? portrait]?.voice)
  const lines = linesOf({ scenes, endings } as CreatedStory)
  const wrong = cast.filter(({ id, portrait, voice }) => {
    const said = lines.flatMap(({ who, say }) => (who === id ? say : [])).join(' ')
    const lead = (said.match(MALE) ?? []).length - (said.match(FEMALE) ?? []).length
    return portraits[voice ?? portrait]?.gender === 'male'
      ? lead <= -CLEAR_LEAD
      : lead >= CLEAR_LEAD
  })
  return [
    ...(used.includes(undefined) ? ['somebody has no voice'] : []),
    ...(new Set([...used, narrator]).size === cast.length + 1
      ? []
      : [`two people share a voice: ${used.join(', ')}`]),
    ...wrong.map(({ id }) => `${id} talks like the other gender`),
  ]
}

function shownPictures(story: CreatedStory): string[] {
  const things = [...thingsIn(story), ...(story.items ?? [])]
  return [
    ...story.cast.map(({ portrait }) => portrait),
    ...story.scenes.map(({ backdrop }) => backdrop),
    ...story.endings.flatMap(({ backdrop }) => backdrop ?? []),
    ...things.map(({ asset }) => asset),
    ...things.flatMap(({ phone }) => (phone ? picturesOnPhone(phone) : [])),
    ...linesOf(story).flatMap(({ stage }) => stage?.show ?? []),
    coverOf(story).backdrop,
  ]
}

const forksIn = ({ scenes }: CreatedStory) =>
  scenes.filter(({ after }) => {
    if (after.kind !== 'ask') return false
    const talk = after.say ? [after.say.believed, after.say.doubted] : []
    return new Set([...after.options, ...talk].map(({ next }) => next)).size > 1
  }).length

/** How much there is to do, see and hear. */
function craft(story: CreatedStory, isStage: boolean): string[] {
  const staged = linesOf(story).flatMap(({ stage }) => stage ?? [])
  const { lines, endings } = playTest(story, RUNS)
  const uses = story.scenes.some(({ deals }) => deals?.length) || story.map?.length
  const remembers = [
    ...story.scenes.flatMap(optionsOf).map(({ needs }) => needs),
    ...story.endings.map(({ when }) => when),
  ].some((when) => when?.picked.length || when?.found?.length)
  const count = {
    scenes: story.scenes.length,
    lines,
    minutes: playMinutes(compileCreatedStory(story)),
    endings: isStage ? NEEDS.endings : story.endings.length,
    forks: forksIn(story),
    talks: story.scenes.filter(({ after }) => after.kind === 'ask' && after.say).length,
    things: thingsIn(story).filter(canExamine).length,
    staged: staged.length,
    shots: new Set(staged.flatMap(({ shots }) => shots ?? [])).size,
    moods: new Set(staged.flatMap(({ mood, music }) => [mood, music]).filter(Boolean)).size,
    moves: staged.filter(({ moves }) => moves?.length).length,
    sounds: staged.flatMap(({ sounds }) => sounds ?? []).length,
    stands: staged.filter(({ stand }) => stand?.length).length,
    acts: new Set(thingsIn(story).flatMap(({ act }) => act ?? [])).size,
  }
  const short = (Object.keys(count) as (keyof typeof count)[])
    .filter((key) => count[key] < NEEDS[key])
    .map((key) => `only ${count[key]} ${key}, needs ${NEEDS[key]}`)
  return [
    ...short,
    ...(isStage && story.endings.length !== 4 ? ['a main stage has exactly 4 endings'] : []),
    ...endings
      .filter(({ share }) => share > MOST_OF_ONE_ENDING)
      .map(({ id, share }) => `${share}% of random players end at ${id}`),
    ...(uses || remembers ? [] : ['nothing is handed over, found or remembered']),
    ...(story.endings.some(({ tone }) => tone === 'secret') ? [] : ['no hidden ending']),
  ]
}

function stageCastOf(id: string): readonly { id: string }[] {
  const path = join(STAGES_DIR, id, 'stage.json')
  if (!existsSync(path)) return []
  const spec = JSON.parse(readFileSync(path, 'utf8')) as { cast?: { id: string }[] }
  return spec.cast ?? []
}

/** The group game and the story's page know them by these ids. */
function samePeople(id: string, { cast }: CreatedStory): string[] {
  const known = getCatalogEpisodeById(id)?.cast ?? stageCastOf(id)
  return known
    .filter((member) => !cast.some((one) => one.id === member.id))
    .map((member) => `${member.id} is missing`)
}

function checkIn(id: string, play: WrittenPlay, locale: Locale): string[] {
  const { story, hints, leadsTo } = play
  const problems = findStoryProblems(story).map(({ code, at }) => `${code} at ${at}`)
  if (problems.length > 0) return problems
  const unreached = unreachedEndings(story)
  const { hook } = NEEDS
  return [
    ...(unreached === null ? ['too many ways to try them all: fewer loops, things or meters'] : []),
    ...(unreached ?? []).map((ending) => `nobody can reach ${ending}`),
    ...shownPictures(story).flatMap((shown) => (shown in pictures ? [] : [`no picture ${shown}`])),
    ...story.endings.flatMap((ending) => (hints[ending.id] ? [] : [`no hint for ${ending.id}`])),
    ...(getCatalogEpisodeById(leadsTo.id) && leadsTo.id !== id ? [] : ['leads to no other story']),
    ...(story.synopsis && story.synopsis.length <= hook ? [] : [`synopsis: 10 to ${hook} letters`]),
    ...(story.title.length >= 4 && story.title.length <= CREATED_STORY_LIMITS.title
      ? []
      : ['title']),
    ...samePeople(id, story),
    ...wording(story, locale),
    ...(locale === 'th' ? [...voices(story), ...craft(story, !getCatalogEpisodeById(id))] : []),
  ]
}

/** Everything that keeps a play from being finished, in words its writer can act on. */
export function playProblems(id: string): string[] {
  const play = playInBoth(id)
  if (!play) return ['not written']
  return LOCALES.flatMap((locale) =>
    checkIn(id, play[locale], locale).map((problem) => `${locale}: ${problem}`),
  )
}
