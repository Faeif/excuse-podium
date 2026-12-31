import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CATALOG_SEASONS,
  CatalogEpisode,
  type CatalogSeasonId,
  type CatalogSeasonMeta,
  type CatalogSummaryItem,
  type CreatedScene,
  compileCreatedStory,
  PublicCatalogEpisode,
  type PublicEnding,
  partsOf,
  playMinutes,
  type StoryFormat,
} from '@ep/contracts'
import { z } from 'zod'
import { playInBoth } from './plays.ts'

export const CATALOG_DIR = fileURLToPath(new URL('../catalog', import.meta.url))

export const CATALOG_SEASON_METADATA: readonly CatalogSeasonMeta[] = [
  {
    id: 's01-anime-isekai',
    order: 1,
    titleTh: 'อนิเมะ & ต่างโลก',
    titleEn: 'Anime & Isekai',
    taglineTh: 'ศาลจอมมาร สอบฮันเตอร์ และพลังมิตรภาพที่แถได้ทุกกฎฟิสิกส์',
    taglineEn: 'Demon King courts, hunter exams, and shonen excuses that bend physics',
    accentTone: 'marquee',
    iconStickerId: 'sticker.sparkles',
  },
  {
    id: 's02-romcom-love',
    order: 2,
    titleTh: 'รอมคอม & จับโป๊ะรัก',
    titleEn: 'Romcom & Love Busts',
    taglineTh: 'หมูกระทะดาดฟ้า คาเฟ่ฝนตก และจังหวะสารภาพรักที่พลาดไม่ได้',
    taglineEn: 'Rooftop mookata, rainy cafes, and high-stakes romantic cover-ups',
    accentTone: 'drama',
    iconStickerId: 'sticker.heart',
  },
  {
    id: 's03-campus-dorm',
    order: 3,
    titleTh: 'ชีวิตมหาลัย & หอพัก',
    titleEn: 'Campus & Dorm Chaos',
    taglineTh: 'เดโมล่ม ห้องสอบ หอพักตีสอง และมหากาพย์เอาตัวรอดจาก F',
    taglineEn: 'Broken demos, exam halls, 2 AM dorm raids, and surviving the semester',
    accentTone: 'logic',
    iconStickerId: 'sticker.books',
  },
  {
    id: 's04-office-startup',
    order: 4,
    titleTh: 'ออฟฟิศ & สตาร์ทอัพเดือด',
    titleEn: 'Office & Startup Wars',
    taglineTh: 'ท่านประธาน ห้องประชุมบอร์ด และเวทีพิชต์ที่ต้องแถให้ได้ทุน',
    taglineEn: 'Boardrooms, Shark pitches, and corporate bluffs under pressure',
    accentTone: 'chaos',
    iconStickerId: 'sticker.trophy',
  },
  {
    id: 's05-detective-court',
    order: 5,
    titleTh: 'สืบสวน & ศาลไต่สวน',
    titleEn: 'Mystery & Courtroom',
    taglineTh: 'ห้องสอบสวน คดีปริศนา และทนายสายแถที่พลิกหลักฐานใน 15 วิ',
    taglineEn: 'Interrogation rooms, noir mysteries, and courtroom plot-twist defenses',
    accentTone: 'onair',
    iconStickerId: 'sticker.eye',
  },
  {
    id: 's06-thai-horror-comedy',
    order: 6,
    titleTh: 'หลอนปนฮาสไตล์ไทย',
    titleEn: 'Thai Horror Comedy',
    taglineTh: 'โรงเรียนร้าง ทางเดินหอฝนตก และลานวัดที่ผียังงงกับข้ออ้างคุณ',
    taglineEn: 'Haunted schools, rainy dorm halls, and temple nights that even confuse ghosts',
    accentTone: 'drama',
    iconStickerId: 'sticker.masks',
  },
  {
    id: 's07-survival-gameshow',
    order: 7,
    titleTh: 'เกมโชว์ & เอาตัวรอด',
    titleEn: 'Survival & Game Shows',
    taglineTh: 'เวทีถ่ายทอดสด เกาะร้าง และกติกาหักหลังกลางรายการ',
    taglineEn: 'Live broadcast arenas, island alliances, and televised betrayals',
    accentTone: 'onair',
    iconStickerId: 'sticker.tv',
  },
  {
    id: 's08-family-squad',
    order: 8,
    titleTh: 'ครอบครัว & แก๊งเพื่อนซี้',
    titleEn: 'Family & Squad Drama',
    taglineTh: 'ห้องรับแขกบ้านแฟน คาราโอเกะ และคืนบอร์ดเกมที่มิตรภาพสั่นคลอน',
    taglineEn: 'Meeting the parents, karaoke slips, and board-game night betrayals',
    accentTone: 'saved',
    iconStickerId: 'sticker.party',
  },
  {
    id: 's09-thailand-chaos',
    order: 9,
    titleTh: 'วิกฤตไทยแลนด์',
    titleEn: 'Thailand Transit Chaos',
    taglineTh: 'BTS ขัดข้อง วินมอไซค์ น้ำท่วม สงกรานต์ และไฟลต์ใกล้ปิดเกต',
    taglineEn: 'Skytrain delays, Songkran detours, floods, and boarding-gate sprints',
    accentTone: 'chaos',
    iconStickerId: 'sticker.tornado',
  },
  {
    id: 's10-slice-of-absurd',
    order: 10,
    titleTh: 'ชีวิตประจำวันหลุดโลก',
    titleEn: 'Absurd Everyday Life',
    taglineTh: 'คลินิกทำฟัน ฟิตเนส งานวัด และสถานการณ์อิหยังวะที่เกิดขึ้นได้จริง',
    taglineEn: 'Dental chairs, gym bluffs, temple fairs, and everyday absurdities',
    accentTone: 'marquee',
    iconStickerId: 'sticker.fire',
  },
] as const

const SeasonFileSchema = z.array(CatalogEpisode)

let cachedEpisodes: readonly CatalogEpisode[] | null = null
let cachedById: ReadonlyMap<string, CatalogEpisode> | null = null

export function resetCatalogCache(): void {
  cachedEpisodes = null
  cachedById = null
}

export function loadSeasonEpisodes(
  seasonId: CatalogSeasonId,
  catalogDir = CATALOG_DIR,
): CatalogEpisode[] {
  const filePath = join(catalogDir, 'seasons', `${seasonId}.json`)
  if (!existsSync(filePath)) return []
  const raw = JSON.parse(readFileSync(filePath, 'utf8'))
  const parsed = SeasonFileSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(`${filePath}\n${parsed.error.message}`)
  }
  return parsed.data
}

/** What the first question shows on screen, so an answer typed before opening fits it. */
function openingLine(scene: CreatedScene | undefined): string | undefined {
  if (!scene) return undefined
  const last = scene.lines.at(-1)?.say
  const said = last ? partsOf(last).filter(({ kind }) => kind === 'said') : []
  const single = said.length === 1 ? said[0]?.text.trim() : undefined
  if (single && single.length >= 6 && single.length <= 320) return single
  const prompt = scene.after.kind === 'ask' ? scene.after.prompt.trim() : ''
  return prompt.length >= 6 && prompt.length <= 320 ? prompt : undefined
}

/** A play tells its own story, so what the catalogue says about it comes from there. */
function asWritten(episode: CatalogEpisode): CatalogEpisode {
  const play = playInBoth(episode.id)
  if (!play) return episode
  const { th, en } = play
  const leadLineTh = openingLine(th.story.scenes[0])
  const leadLineEn = openingLine(en.story.scenes[0])
  const [first, ...rest] = episode.chapters
  const chapters =
    first && leadLineTh && leadLineEn
      ? [{ ...first, leadLineTh, leadLineEn }, ...rest]
      : episode.chapters
  return {
    ...episode,
    titleTh: th.story.title,
    titleEn: en.story.title,
    hookTh: th.story.synopsis ?? episode.hookTh,
    hookEn: en.story.synopsis ?? episode.hookEn,
    mood: th.story.mood ?? episode.mood,
    minutes: playMinutes(compileCreatedStory(th.story)),
    chapters,
  }
}

function endingsOf({ id, endings }: CatalogEpisode): PublicEnding[] {
  const play = playInBoth(id)
  if (!play) return endings.map(({ kind: _, badgeTh: __, badgeEn: ___, ...ending }) => ending)
  const { th, en } = play
  return th.story.endings.flatMap((ending, index) => {
    const other = en.story.endings[index]
    if (!other) return []
    return {
      id: `e-${ending.id}`,
      titleTh: ending.title,
      titleEn: other.title,
      epilogueTh: ending.text,
      epilogueEn: other.text,
      secret: ending.tone === 'secret',
      unlockHintTh: th.hints[ending.id] ?? '?'.repeat(4),
      unlockHintEn: en.hints[ending.id] ?? '?'.repeat(4),
    }
  })
}

function partOf(id: string) {
  const play = playInBoth(id)
  const { follows } = play?.th.story ?? {}
  if (!play || !follows) return undefined
  const titleEn = play.en.story.follows?.title ?? follows.title
  return { number: follows.part, after: follows.story, titleTh: follows.title, titleEn }
}

export function loadAllCatalogEpisodes(catalogDir = CATALOG_DIR): readonly CatalogEpisode[] {
  if (catalogDir === CATALOG_DIR && cachedEpisodes) return cachedEpisodes
  const all = CATALOG_SEASONS.flatMap((seasonId) => loadSeasonEpisodes(seasonId, catalogDir)).map(
    asWritten,
  )
  all.sort((a, b) => a.episodeNumber - b.episodeNumber)
  if (catalogDir === CATALOG_DIR) {
    cachedEpisodes = all
    cachedById = new Map(all.map((ep) => [ep.id, ep]))
  }
  return all
}

/** Classifies classic episodes (s01-s10) into their authentic primary experience format. */
function inferClassicFormat(ep: CatalogEpisode): StoryFormat {
  const n = ep.episodeNumber
  switch (ep.seasonId) {
    case 's01-anime-isekai':
      return n % 2 === 1 ? 'rpg-battle' : 'anime-vn'
    case 's02-romcom-love':
      return n % 3 === 0 ? 'webtoon' : n % 3 === 1 ? 'chat-rp' : 'anime-vn'
    case 's03-campus-dorm':
      return n % 3 === 0 ? 'chat-rp' : n % 3 === 1 ? 'webtoon' : 'anime-vn'
    case 's04-office-startup':
      return n % 3 === 0 ? 'webtoon' : n % 3 === 1 ? 'chat-rp' : 'anime-vn'
    case 's05-detective-court':
      return 'mystery-escape'
    case 's06-thai-horror-comedy':
      return n % 3 === 0 ? 'webtoon' : 'mystery-escape'
    case 's07-survival-gameshow':
      return 'party-social'
    case 's08-family-squad':
      return n % 3 === 0 ? 'chat-rp' : 'party-social'
    case 's09-thailand-chaos':
      return n % 4 === 0 ? 'chat-rp' : 'viral-shorts'
    case 's10-slice-of-absurd':
      return n % 4 === 0 ? 'webtoon' : 'viral-shorts'
    default:
      return 'anime-vn'
  }
}

export function toCatalogSummary(ep: CatalogEpisode): CatalogSummaryItem {
  const lead = ep.cast[0]
  const part = partOf(ep.id)
  const play = playInBoth(ep.id)
  const firstAfter = play?.th.story.scenes[0]?.after
  const speaksFirst = !play || (firstAfter?.kind === 'ask' && Boolean(firstAfter.say))
  return {
    ...(part && { part }),
    speaksFirst,
    id: ep.id,
    episodeNumber: ep.episodeNumber,
    seasonId: ep.seasonId,
    flagship: ep.flagship,
    titleTh: ep.titleTh,
    titleEn: ep.titleEn,
    hookTh: ep.hookTh,
    hookEn: ep.hookEn,
    tropeInspirationTh: ep.tropeInspirationTh,
    tropeInspirationEn: ep.tropeInspirationEn,
    difficulty: ep.difficulty,
    mood: ep.mood,
    minutes: ep.minutes,
    playModes: ep.playModes,
    primaryBackdropId: ep.primaryBackdropId,
    leadNameTh: lead.nameTh,
    leadNameEn: lead.nameEn,
    leadAssetId: lead.assetId,
    castAssetIds: ep.cast.map(({ assetId }) => assetId),
    leadLineTh: lead.catchphraseTh,
    leadLineEn: lead.catchphraseEn,
    endingCount: endingsOf(ep).length,
    chapterCount: ep.chapters.length,
    format: inferClassicFormat(ep),
    hasSaga: true,
    eventNodeCount: (play?.th.story.scenes.length ?? ep.chapters.length) + endingsOf(ep).length,
    ...(ep.seasonId === 's02-romcom-love' && { romanceSubGenre: 'romcom' as const }),
  }
}

export function toPublicCatalogEpisode(ep: CatalogEpisode): PublicCatalogEpisode {
  const { directorSecretNotes: _stripped, ...pub } = ep
  return PublicCatalogEpisode.parse({
    ...pub,
    endings: endingsOf(ep),
    part: partOf(ep.id),
    format: inferClassicFormat(ep),
  })
}

export function getCatalogEpisodeById(id: string, catalogDir = CATALOG_DIR): CatalogEpisode | null {
  if (catalogDir === CATALOG_DIR && cachedById) {
    return cachedById.get(id) ?? null
  }
  const all = loadAllCatalogEpisodes(catalogDir)
  return all.find((ep) => ep.id === id) ?? null
}

export function listCatalogSummaries(
  filters?: {
    seasonId?: CatalogSeasonId
    q?: string
    difficulty?: number
    mode?: 'solo' | 'party' | 'online'
    flagshipOnly?: boolean
  },
  catalogDir = CATALOG_DIR,
): CatalogSummaryItem[] {
  let items = loadAllCatalogEpisodes(catalogDir)
  if (filters?.seasonId) {
    items = items.filter((ep) => ep.seasonId === filters.seasonId)
  }
  if (filters?.difficulty !== undefined) {
    items = items.filter((ep) => ep.difficulty === filters.difficulty)
  }
  if (filters?.mode) {
    const mode = filters.mode
    items = items.filter((ep) => ep.playModes.includes(mode))
  }
  if (filters?.flagshipOnly) {
    items = items.filter((ep) => ep.flagship)
  }
  if (filters?.q?.trim()) {
    const q = filters.q.trim().toLowerCase()
    items = items.filter(
      (ep) =>
        ep.titleTh.toLowerCase().includes(q) ||
        ep.titleEn.toLowerCase().includes(q) ||
        ep.hookTh.toLowerCase().includes(q) ||
        ep.hookEn.toLowerCase().includes(q) ||
        ep.tropeInspirationTh.toLowerCase().includes(q) ||
        ep.tropeInspirationEn.toLowerCase().includes(q) ||
        ep.cast.some(
          (c) => c.nameTh.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q),
        ),
    )
  }
  return items.map(toCatalogSummary)
}
