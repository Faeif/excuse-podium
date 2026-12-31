import {
  type CatalogSummaryItem,
  PublicCatalogEpisode,
  type SagaBgmMood,
  type SagaCastVoice,
  type SagaCoverPreset,
  type SagaEventCg,
  type SagaEventEdge,
  type SagaEventNode,
  type SagaLoreEntry,
  type SagaOpeningRoute,
  type SagaPresentation,
  type SagaRomanceSubGenre,
  type SagaSlashCommand,
  SagaSpec,
  type SagaTimeOfDay,
  type SagaWritingStyle,
  type StoryMood,
  UNCHAINED_SEASON_ID,
} from '@ep/contracts'
import type { RegisteredCatalogSaga } from './index.ts'

export type CompactNodeSeed = [
  id: string,
  kind: 'prologue' | 'main' | 'side' | 'ending',
  act: number,
  title: string,
  summary: string,
  directorBrief: string,
  exitCriteria: string,
  minTurns: number,
  maxTurns: number,
  backdrop: string,
  time: SagaTimeOfDay,
  bgm: SagaBgmMood,
  cgs: string[],
  cast: string[],
  endingTone?: 'good' | 'bad' | 'funny' | 'secret' | 'true',
]

export type CompactEdgeSeed = [from: string, to: string, hint?: string]
export type CompactLoreSeed = [id: string, keywords: string[], content: string, priority?: number]

export interface CompactCastSeed {
  id: string
  name: string
  nameEn: string
  title: string
  titleEn: string
  role: 'lead' | 'ally' | 'gossip'
  archetype: string
  personalityTh: string
  personalityEn: string
  speechStyleTh: string
  speechStyleEn: string
  sampleLines: string[]
  hiddenMotive: string
  relationshipTh: string
  relationshipEn: string
  secretTipTh: string
  secretTipEn: string
  isGossipRisk: boolean
  assetId: string
  expressionAssets?: Record<string, string>
}

export interface FlagshipSagaDefinition {
  id: string
  episodeNumber: number
  titleTh: string
  titleEn: string
  hookTh: string
  hookEn: string
  tropeTh: string
  tropeEn: string
  difficulty: 1 | 2 | 3 | 4 | 5
  mood: StoryMood
  minutes: number
  romanceSubGenre: SagaRomanceSubGenre
  writingStyle: SagaWritingStyle
  coverAssetId: string
  secondaryBackdropId: string
  bgmId: string
  coverPreset: SagaCoverPreset
  coverKicker: string
  coverSubtitle: string
  coverBadge: string
  presentation?: SagaPresentation
  premise: string
  rules: string[]
  toneTags: string[]
  startTime: string
  startDayLabel: string
  personaName: string
  personaRole: string
  primaryLabelTh: string
  primaryLabelEn: string
  secondaryLabelTh: string
  secondaryLabelEn: string
  initialStatusTh: string
  initialStatusEn: string
  plotTwistTh: string
  plotTwistEn: string
  itemTh: string
  itemEn: string
  tags: string[]
  cast: CompactCastSeed[]
  lore: CompactLoreSeed[]
  nodes: CompactNodeSeed[]
  edges: CompactEdgeSeed[]
  openings: SagaOpeningRoute[]
  commands: SagaSlashCommand[]
  cgs?: SagaEventCg[]
  actSummaries: Array<{
    act: number
    backdropId: string
    th: string
    en: string
    descTh: string
    descEn: string
    leadTh: string
    leadEn: string
  }>
}

/** Builds a fully validated RegisteredCatalogSaga matching the exact Astra Academy benchmark. */
export function buildFlagshipSaga(def: FlagshipSagaDefinition): RegisteredCatalogSaga {
  const nodes: SagaEventNode[] = def.nodes.map(
    ([
      id,
      kind,
      act,
      title,
      summary,
      directorBrief,
      exitCriteria,
      minTurns,
      maxTurns,
      defaultBackdrop,
      timeOfDay,
      defaultBgmMood,
      allowedCgIds,
      featuredCastIds,
      endingTone,
    ]) => ({
      id,
      kind,
      act,
      title,
      summary,
      directorBrief,
      exitCriteria,
      minTurnsInNode: minTurns,
      maxTurnsInNode: maxTurns,
      defaultBackdrop,
      timeOfDay,
      defaultBgmMood,
      allowedCgIds,
      featuredCastIds,
      ...(endingTone ? { endingTone } : {}),
    }),
  )

  const edges: SagaEventEdge[] = def.edges.map(([from, to, conditionHint]) => ({
    from,
    to,
    ...(conditionHint ? { conditionHint } : {}),
  }))

  const castVoices: Record<string, SagaCastVoice> = Object.fromEntries(
    def.cast.map((c) => [
      c.id,
      {
        id: c.id,
        name: c.name,
        title: c.title,
        archetype: c.archetype,
        speechStyle: c.speechStyleTh,
        sampleLines: c.sampleLines,
        hiddenMotive: c.hiddenMotive,
        expressionAssets: c.expressionAssets ?? {
          neutral: c.assetId,
          happy: c.assetId,
          serious: c.assetId,
          blush: c.assetId,
        },
      },
    ]),
  )

  const lorebook: SagaLoreEntry[] = def.lore.map(([id, keywords, content, priority = 60]) => ({
    id,
    keywords,
    content,
    priority,
  }))

  const startNodeId = nodes[0]?.id ?? 'p01-start'

  const spec = SagaSpec.parse({
    worldBible: {
      premise: def.premise,
      rules: def.rules,
      toneTags: def.toneTags,
      writingStyle: def.writingStyle,
      worldClock: { startTime: def.startTime, startDayLabel: def.startDayLabel },
      openings: def.openings,
      commands: def.commands,
      personaConfig: {
        enabled: true,
        defaultName: def.personaName,
        defaultRole: def.personaRole,
      },
    },
    castVoices,
    lorebook,
    eventGraph: {
      startNodeId,
      nodes,
      edges,
    },
    eventCgs: def.cgs ?? [],
    coverTypography: {
      preset: def.coverPreset,
      kicker: def.coverKicker,
      subtitle: def.coverSubtitle,
      badge: def.coverBadge,
    },
    ...(def.presentation ? { presentation: def.presentation } : {}),
    romanceSubGenre: def.romanceSubGenre,
    sourceFormat: 'anime-vn',
  })

  const lead = def.cast[0]
  const endings = nodes.filter((n) => n.kind === 'ending')

  const summary: CatalogSummaryItem = {
    id: def.id,
    episodeNumber: def.episodeNumber,
    seasonId: UNCHAINED_SEASON_ID,
    flagship: true,
    titleTh: def.titleTh,
    titleEn: def.titleEn,
    hookTh: def.hookTh,
    hookEn: def.hookEn,
    tropeInspirationTh: def.tropeTh,
    tropeInspirationEn: def.tropeEn,
    difficulty: def.difficulty,
    mood: def.mood,
    minutes: def.minutes,
    playModes: ['solo'],
    primaryBackdropId: def.coverAssetId,
    leadNameTh: lead?.name ?? 'ตัวละครหลัก',
    leadNameEn: lead?.nameEn ?? 'Lead',
    leadAssetId: lead?.assetId ?? def.coverAssetId,
    castAssetIds: def.cast.map((c) => c.assetId),
    leadLineTh: lead?.sampleLines[0] ?? def.hookTh,
    leadLineEn: def.titleEn,
    endingCount: Math.min(12, endings.length),
    chapterCount: def.actSummaries.length,
    visualStyle: 'living-portrait',
    modeLabel: 'saga',
    format: 'anime-vn',
    tags: def.tags.slice(0, 6),
    hasSaga: true,
    eventNodeCount: nodes.length,
    coverTypography: spec.coverTypography,
    allowRemix: false,
    romanceSubGenre: def.romanceSubGenre,
  }

  const episode = PublicCatalogEpisode.parse({
    id: def.id,
    episodeNumber: def.episodeNumber,
    seasonId: UNCHAINED_SEASON_ID,
    flagship: true,
    titleTh: def.titleTh,
    titleEn: def.titleEn,
    hookTh: def.hookTh,
    hookEn: def.hookEn,
    tropeInspirationTh: def.tropeTh,
    tropeInspirationEn: def.tropeEn,
    difficulty: def.difficulty,
    mood: def.mood,
    minutes: def.minutes,
    playModes: ['solo'],
    primaryBackdropId: def.coverAssetId,
    secondaryBackdropId: def.secondaryBackdropId,
    bgmId: def.bgmId,
    relationship: {
      primaryLabelTh: def.primaryLabelTh,
      primaryLabelEn: def.primaryLabelEn,
      secondaryLabelTh: def.secondaryLabelTh,
      secondaryLabelEn: def.secondaryLabelEn,
      startPrimary: 50,
      startSecondary: 20,
      initialStatusTh: def.initialStatusTh,
      initialStatusEn: def.initialStatusEn,
    },
    cast: def.cast.map((c) => ({
      id: c.id,
      role: c.role,
      nameTh: c.name,
      nameEn: c.nameEn,
      titleTh: c.title,
      titleEn: c.titleEn,
      assetId: c.assetId,
      personalityTh: c.personalityTh,
      personalityEn: c.personalityEn,
      speechStyleTh: c.speechStyleTh,
      speechStyleEn: c.speechStyleEn,
      catchphraseTh: c.sampleLines[0] ?? c.name,
      catchphraseEn: c.nameEn,
      relationshipTh: c.relationshipTh,
      relationshipEn: c.relationshipEn,
      secretTipTh: c.secretTipTh,
      secretTipEn: c.secretTipEn,
      isGossipRisk: c.isGossipRisk,
    })),
    plotTwistTh: def.plotTwistTh,
    plotTwistEn: def.plotTwistEn,
    carryOverItemTh: def.itemTh,
    carryOverItemEn: def.itemEn,
    chapters: def.actSummaries.map((a, idx, arr) => ({
      id: `act-${a.act}`,
      actNumber: a.act,
      kind: idx === arr.length - 1 ? ('branch' as const) : ('scene' as const),
      backdropId: a.backdropId,
      locationHeaderTh: a.th,
      locationHeaderEn: a.en,
      narrationTh: a.descTh,
      narrationEn: a.descEn,
      leadLineTh: a.leadTh,
      leadLineEn: a.leadEn,
      choices: [],
      nextChapterIds: idx < arr.length - 1 ? [`act-${arr[idx + 1]?.act ?? a.act + 1}`] : [],
    })),
    situationsTh: def.nodes.slice(0, 4).map((n) => n[3]),
    situationsEn: def.nodes.slice(0, 4).map((n) => n[4]),
    words: { must: [], banned: [] },
    endings: endings.map((e) => ({
      id: e.id,
      titleTh: e.title,
      titleEn: e.title,
      epilogueTh: e.summary ?? e.title,
      epilogueEn: e.summary ?? e.title,
      secret: e.endingTone === 'secret',
      unlockHintTh: `ปลดล็อกผ่านแผนผัง ${nodes.length} เหตุการณ์และสายสัมพันธ์`,
      unlockHintEn: `Unlock via the ${nodes.length}-node Event Graph and bonds`,
    })),
    visualStyle: 'living-portrait',
    modeLabel: 'saga',
    format: 'anime-vn',
    tags: def.tags.slice(0, 6),
    hasSaga: true,
    eventNodeCount: nodes.length,
    coverTypography: spec.coverTypography,
    allowRemix: false,
    romanceSubGenre: def.romanceSubGenre,
  })

  return { id: def.id, spec, summary, episode }
}
