import {
  type CatalogSeasonId,
  type CatalogSeasonMeta,
  type CatalogSummaryItem,
  PublicCatalogEpisode,
  UNCHAINED_SEASON_ID,
} from '@ep/contracts'
import { getCatalogSagaPublicEpisode, listCatalogSagaSummaries } from './sagas/index.ts'
import { loadUnchainedWorlds, type UnchainedWorldEntry } from './unchainedWorlds.ts'

export const UNCHAINED_SEASON_META: CatalogSeasonMeta = {
  id: UNCHAINED_SEASON_ID,
  order: 11,
  titleTh: 'โลกอิสระ 2.5D & 3D',
  titleEn: 'Unchained Worlds 2.5D & 3D',
  taglineTh: 'Stickman 2.5D, โลก Voxel 3D, ซีรีส์ 3 ตอน, 2P Co-op & Social Deduction',
  taglineEn: 'Viral 2.5D Stickman, Voxel 3D worlds, 3-part sagas, 2P Co-op & Social Deduction',
  accentTone: 'marquee',
  iconStickerId: 'sticker.sparkles',
}

function playModesOf(entry: UnchainedWorldEntry): ('solo' | 'party' | 'online')[] {
  if (entry.category === 'coop-2p' || entry.category === 'duel-1v1') {
    return ['solo', 'party', 'online']
  }
  if (entry.category === 'party' || entry.category === 'social-deduction') {
    return ['party', 'online', 'solo']
  }
  return ['solo', 'party']
}

const clipText = (text: string, minLen: number, maxLen: number, fallback: string) => {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length < minLen) return fallback
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1).trimEnd()}…`
}

const PRESET_TO_PLATE: Record<string, string> = {
  'donut-street': 'backdrop.uw-donut-street',
  'backyard-fence': 'backdrop.uw-backyard-fence',
  'bank-vault': 'backdrop.uw-bank-vault',
  'voxel-meadow': 'backdrop.uw-voxel-meadow',
  'toon-porch': 'backdrop.uw-toon-porch',
  dungeon: 'backdrop.uw-pixel-dungeon',
  'cyber-alley': 'backdrop.uw-cyber-alley',
  courtroom: 'backdrop.uw-courtroom',
  interrogation: 'backdrop.interrogation-room',
  classroom: 'backdrop.classroom-r301',
  rooftop: 'backdrop.rooftop-bar',
  spaceship: 'backdrop.spaceship-bridge',
  cafe: 'backdrop.rainy-cafe',
  'stage-arena': 'backdrop.concert-stage',
  'void-grid': 'backdrop.cyber-bangkok',
}

function entryToSummary(entry: UnchainedWorldEntry): CatalogSummaryItem {
  const th = entry.stories.th
  const en = entry.stories.en
  const leadTh = th.cast[0]
  const leadEn = en.cast[0]
  const firstSceneTh = th.scenes[0]
  const firstSceneEn = en.scenes[0]
  const stagePreset =
    firstSceneTh?.stageVisual?.kind === 'stage-3d' ? firstSceneTh.stageVisual.preset : undefined
  const firstLineTh =
    firstSceneTh?.lines.find((l) => l.who === leadTh?.id)?.say ??
    firstSceneTh?.lines[0]?.say ??
    th.tagline
  const firstLineEn =
    firstSceneEn?.lines.find((l) => l.who === leadEn?.id)?.say ??
    firstSceneEn?.lines[0]?.say ??
    en.tagline
  const firstAfter = firstSceneTh?.after
  const part = th.follows
    ? {
        number: th.follows.part,
        after: th.follows.story,
        titleTh: th.follows.title,
        titleEn: en.follows?.title ?? th.follows.title,
      }
    : undefined

  return {
    ...(part && { part }),
    speaksFirst: firstAfter?.kind === 'ask' && Boolean(firstAfter.say),
    id: entry.id,
    episodeNumber: 100 + entry.number,
    seasonId: UNCHAINED_SEASON_ID,
    flagship: true,
    titleTh: clipText(th.title, 4, 96, entry.id),
    titleEn: clipText(en.title, 4, 96, entry.id),
    hookTh: clipText(th.synopsis ?? th.tagline, 10, 200, th.title),
    hookEn: clipText(en.synopsis ?? en.tagline, 10, 200, en.title),
    tropeInspirationTh: clipText(th.tagline, 4, 100, th.title),
    tropeInspirationEn: clipText(en.tagline, 4, 100, en.title),
    difficulty:
      entry.difficulty ??
      (entry.category === 'solo-micro' ? 2 : entry.category === 'solo-deep' ? 4 : 3),
    mood: th.mood ?? 'wild',
    minutes: Math.max(1, Math.min(60, entry.minutes)),
    playModes: playModesOf(entry),
    primaryBackdropId:
      (stagePreset && PRESET_TO_PLATE[stagePreset]) ??
      firstSceneTh?.backdrop ??
      'backdrop.stage-podium',
    leadNameTh: leadTh?.name ?? 'ตัวละครหลัก',
    leadNameEn: leadEn?.name ?? 'Lead',
    leadAssetId: leadTh?.portrait ?? 'cast.fantasy-throne.king.neutral',
    castAssetIds: th.cast.map((c) => c.portrait),
    leadLineTh: clipText(firstLineTh, 1, 200, th.tagline),
    leadLineEn: clipText(firstLineEn, 1, 200, en.tagline),
    endingCount: th.endings.length,
    chapterCount: Math.min(12, th.scenes.length),
    visualStyle: leadTh?.visual?.kind ?? 'portrait',
    ...(stagePreset && { stagePreset }),
    ...(leadTh?.visual && { actorPreview: leadTh.visual }),
    modeLabel: entry.category,
    ...(th.theme?.boxStyle && { boxStyle: th.theme.boxStyle }),
    ...(th.format && { format: th.format }),
    ...(th.tags && th.tags.length > 0 && { tags: th.tags }),
    hasSaga: true,
    eventNodeCount: th.scenes.length + th.endings.length,
    ...(th.mood === 'heart' && { romanceSubGenre: 'romcom' as const }),
  }
}

export function listUnchainedCatalogSummaries(filters?: {
  seasonId?: CatalogSeasonId | undefined
  q?: string | undefined
  difficulty?: number | undefined
  mode?: 'solo' | 'party' | 'online' | undefined
  flagshipOnly?: boolean | undefined
}): CatalogSummaryItem[] {
  if (filters?.seasonId && filters.seasonId !== UNCHAINED_SEASON_ID) return []
  let items = [...listCatalogSagaSummaries(), ...loadUnchainedWorlds().map(entryToSummary)]
  if (filters?.difficulty !== undefined) {
    items = items.filter((item) => item.difficulty === filters.difficulty)
  }
  if (filters?.mode) {
    const mode = filters.mode
    items = items.filter((item) => item.playModes.includes(mode))
  }
  if (filters?.q?.trim()) {
    const q = filters.q.trim().toLowerCase()
    items = items.filter(
      (item) =>
        item.titleTh.toLowerCase().includes(q) ||
        item.titleEn.toLowerCase().includes(q) ||
        item.hookTh.toLowerCase().includes(q) ||
        item.hookEn.toLowerCase().includes(q) ||
        item.leadNameTh.toLowerCase().includes(q) ||
        item.leadNameEn.toLowerCase().includes(q),
    )
  }
  return items
}

export function getUnchainedPublicEpisode(id: string): PublicCatalogEpisode | null {
  const sagaEpisode = getCatalogSagaPublicEpisode(id)
  if (sagaEpisode) return sagaEpisode
  const entry = loadUnchainedWorlds().find((item) => item.id === id)
  if (!entry) return null
  const th = entry.stories.th
  const en = entry.stories.en
  const summary = entryToSummary(entry)
  const firstSceneTh = th.scenes[0]
  const secondSceneTh = th.scenes[1] ?? firstSceneTh
  const leadTh = th.cast[0]

  const cast = th.cast.map((memberTh, index) => {
    const memberEn = en.cast[index] ?? memberTh
    const role: 'lead' | 'ally' | 'gossip' = index === 0 ? 'lead' : index === 1 ? 'ally' : 'gossip'
    const lineTh =
      th.scenes.flatMap((s) => s.lines).find((l) => l.who === memberTh.id)?.say ?? memberTh.about
    const lineEn =
      en.scenes.flatMap((s) => s.lines).find((l) => l.who === memberEn.id)?.say ?? memberEn.about
    return {
      id: memberTh.id,
      role,
      nameTh: memberTh.name,
      nameEn: memberEn.name,
      titleTh: clipText(memberTh.about, 1, 60, memberTh.name),
      titleEn: clipText(memberEn.about, 1, 60, memberEn.name),
      assetId: memberTh.portrait,
      ...(memberTh.visual && { visual: memberTh.visual }),
      personalityTh: clipText(memberTh.about, 4, 160, memberTh.name),
      personalityEn: clipText(memberEn.about, 4, 160, memberEn.name),
      speechStyleTh: clipText(
        memberTh.speechExamples?.[0] ?? memberTh.about,
        4,
        180,
        memberTh.about,
      ),
      speechStyleEn: clipText(
        memberEn.speechExamples?.[0] ?? memberEn.about,
        4,
        180,
        memberEn.about,
      ),
      catchphraseTh: clipText(lineTh, 2, 120, memberTh.name),
      catchphraseEn: clipText(lineEn, 2, 120, memberEn.name),
      relationshipTh: role === 'lead' ? 'ตัวตั้งเกม' : 'คู่ปรับหลัก',
      relationshipEn: role === 'lead' ? 'Spotlight Lead' : 'Main Rival',
      secretTipTh: clipText(memberTh.secret ?? memberTh.about, 4, 180, memberTh.about),
      secretTipEn: clipText(memberEn.secret ?? memberEn.about, 4, 180, memberEn.about),
      isGossipRisk: index > 0,
    }
  })

  const chapters = th.scenes.map((sceneTh, idx) => {
    const sceneEn = en.scenes[idx] ?? sceneTh
    const narrTh = sceneTh.lines[0]?.say ?? th.tagline
    const narrEn = sceneEn.lines[0]?.say ?? en.tagline
    const leadLineTh = sceneTh.lines.at(-1)?.say ?? th.tagline
    const leadLineEn = sceneEn.lines.at(-1)?.say ?? en.tagline
    const nextScene = th.scenes[idx + 1]
    return {
      id: sceneTh.id,
      actNumber: Math.min(6, idx + 1),
      kind: (idx === 0 ? 'narrator' : 'scene') as 'narrator' | 'scene',
      backdropId: sceneTh.backdrop,
      locationHeaderTh: clipText(sceneTh.name, 4, 100, th.title),
      locationHeaderEn: clipText(sceneEn.name, 4, 100, en.title),
      narrationTh: clipText(narrTh, 12, 400, `${th.title} — ${th.tagline}`),
      narrationEn: clipText(narrEn, 12, 400, `${en.title} — ${en.tagline}`),
      leadLineTh: clipText(leadLineTh, 6, 320, th.tagline),
      leadLineEn: clipText(leadLineEn, 6, 320, en.tagline),
      choices: [],
      nextChapterIds: nextScene ? [nextScene.id] : [],
    }
  })

  const endings = th.endings.map((endTh, idx) => {
    const endEn = en.endings[idx] ?? endTh
    return {
      id: `e-${endTh.id}`,
      titleTh: clipText(endTh.title, 2, 70, endTh.id),
      titleEn: clipText(endEn.title, 2, 70, endEn.id),
      epilogueTh: clipText(endTh.text, 12, 360, `${endTh.title} — ${th.tagline}`),
      epilogueEn: clipText(endEn.text, 12, 360, `${endEn.title} — ${en.tagline}`),
      secret: endTh.tone === 'secret',
      unlockHintTh:
        endTh.tone === 'secret'
          ? 'ปลดล็อกทางลับด้วยไหวพริบหรือหลักฐานพิเศษ'
          : 'เล่นตามเส้นทางหลักเพื่อเก็บฉากจบนี้',
      unlockHintEn:
        endTh.tone === 'secret'
          ? 'Unlock the hidden route via clever clues or high meter synergy.'
          : 'Reach this ending through your scene decisions.',
    }
  })

  const firstMeterTh = th.meters[0]
  const firstMeterEn = en.meters[0]
  const secondMeterTh = th.meters[1] ?? firstMeterTh
  const secondMeterEn = en.meters[1] ?? firstMeterEn

  return PublicCatalogEpisode.parse({
    id: summary.id,
    episodeNumber: summary.episodeNumber,
    seasonId: UNCHAINED_SEASON_ID,
    flagship: true,
    titleTh: summary.titleTh,
    titleEn: summary.titleEn,
    hookTh: summary.hookTh,
    hookEn: summary.hookEn,
    tropeInspirationTh: summary.tropeInspirationTh,
    tropeInspirationEn: summary.tropeInspirationEn,
    difficulty: summary.difficulty,
    mood: summary.mood,
    minutes: summary.minutes,
    playModes: summary.playModes,
    primaryBackdropId: summary.primaryBackdropId,
    secondaryBackdropId:
      secondSceneTh?.backdrop ?? firstSceneTh?.backdrop ?? 'backdrop.stage-podium',
    bgmId: 'audio.bgm.main-show',
    relationship: {
      primaryLabelTh: clipText(firstMeterTh?.label ?? 'โมเมนตัม', 2, 40, 'โมเมนตัม'),
      primaryLabelEn: clipText(firstMeterEn?.label ?? 'Momentum', 2, 40, 'Momentum'),
      secondaryLabelTh: clipText(secondMeterTh?.label ?? 'ความปั่น', 2, 40, 'ความปั่น'),
      secondaryLabelEn: clipText(secondMeterEn?.label ?? 'Chaos', 2, 40, 'Chaos'),
      startPrimary: 50,
      startSecondary: 50,
      initialStatusTh: clipText(th.tagline, 2, 60, th.title),
      initialStatusEn: clipText(en.tagline, 2, 60, en.title),
    },
    cast,
    plotTwistTh: clipText(
      th.scenes.at(-1)?.name ?? th.tagline,
      10,
      220,
      `${th.title} — จุดหักมุมท้ายเรื่อง`,
    ),
    plotTwistEn: clipText(
      en.scenes.at(-1)?.name ?? en.tagline,
      10,
      220,
      `${en.title} — Final Twist`,
    ),
    carryOverItemTh: clipText(th.items?.[0]?.name ?? 'หลักฐานลับ', 2, 60, 'หลักฐานลับ'),
    carryOverItemEn: clipText(en.items?.[0]?.name ?? 'Key Evidence', 2, 60, 'Key Evidence'),
    chapters,
    endings,
    situationsTh: th.scenes.map((s) =>
      clipText(`${s.name}: ${s.lines[0]?.say ?? th.tagline}`, 4, 240, th.tagline),
    ),
    situationsEn: en.scenes.map((s) =>
      clipText(`${s.name}: ${s.lines[0]?.say ?? en.tagline}`, 4, 240, en.tagline),
    ),
    words: { must: th.words.must, banned: th.words.banned },
    ...(summary.part && { part: summary.part }),
    ...(summary.visualStyle && { visualStyle: summary.visualStyle }),
    ...(summary.stagePreset && { stagePreset: summary.stagePreset }),
    ...(leadTh?.visual && { actorPreview: leadTh.visual }),
    ...(summary.modeLabel && { modeLabel: summary.modeLabel }),
    ...(summary.boxStyle && { boxStyle: summary.boxStyle }),
    ...(summary.format && { format: summary.format }),
    ...(summary.tags && { tags: summary.tags }),
  })
}
