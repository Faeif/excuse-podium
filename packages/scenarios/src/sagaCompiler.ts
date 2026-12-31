import {
  type CatalogEpisode,
  type CatalogSeasonId,
  type CreatedStory,
  type Locale,
  type MicroBeat,
  type SagaBgmMood,
  type SagaCastVoice,
  type SagaEventEdge,
  type SagaEventNode,
  type SagaLoreEntry,
  type SagaOpeningRoute,
  type SagaRomanceSubGenre,
  type SagaSlashCommand,
  SagaSpec,
  type SagaTimeOfDay,
  type SagaWritingStyle,
  type StoryFormat,
} from '@ep/contracts'
import { getCatalogEpisodeById, loadAllCatalogEpisodes } from './catalog.ts'
import { getPlay } from './plays.ts'
import { getCatalogSagaById } from './sagas/index.ts'
import { loadUnchainedWorlds, type UnchainedWorldEntry } from './unchainedWorlds.ts'

const SEASON_STYLE_MAP: Record<CatalogSeasonId, SagaWritingStyle> = {
  's01-anime-isekai': 'manhwa-action',
  's02-romcom-love': 'romance-slowburn',
  's03-campus-dorm': 'romcom-drama',
  's04-office-startup': 'anime-thriller',
  's05-detective-court': 'mystery-noir',
  's06-thai-horror-comedy': 'horror-thai',
  's07-survival-gameshow': 'anime-thriller',
  's08-family-squad': 'romcom-drama',
  's09-thailand-chaos': 'comedy-viral',
  's10-slice-of-absurd': 'comedy-viral',
  's11-unchained-worlds': 'light-novel',
}

const SEASON_BGM_MAP: Record<CatalogSeasonId, SagaBgmMood> = {
  's01-anime-isekai': 'duel',
  's02-romcom-love': 'romance',
  's03-campus-dorm': 'academy',
  's04-office-startup': 'tension',
  's05-detective-court': 'midnight',
  's06-thai-horror-comedy': 'gothic-waltz',
  's07-survival-gameshow': 'tension',
  's08-family-squad': 'cozy-cafe',
  's09-thailand-chaos': 'duel',
  's10-slice-of-absurd': 'cozy-cafe',
  's11-unchained-worlds': 'academy',
}

const FORMAT_STYLE_MAP: Record<StoryFormat, SagaWritingStyle> = {
  'anime-vn': 'light-novel',
  webtoon: 'manhwa-action',
  'chat-rp': 'romance-slowburn',
  'viral-shorts': 'comedy-viral',
  'rpg-battle': 'manhwa-action',
  'learning-lab': 'stem-mission',
  'mystery-escape': 'mystery-noir',
  'party-social': 'anime-thriller',
}

const FORMAT_BGM_MAP: Record<StoryFormat, SagaBgmMood> = {
  'anime-vn': 'academy',
  webtoon: 'tension',
  'chat-rp': 'cozy-cafe',
  'viral-shorts': 'duel',
  'rpg-battle': 'duel',
  'learning-lab': 'academy',
  'mystery-escape': 'midnight',
  'party-social': 'tension',
}

function defaultCommandsFor(
  style: SagaWritingStyle,
  isRomance: boolean,
  locale: Locale,
): SagaSlashCommand[] {
  const isTh = locale === 'th'
  const base: SagaSlashCommand[] = [
    {
      command: isTh ? '/กันแย่งบท' : '/nogodmode',
      label: isTh ? 'กันแย่งบท' : 'No Godmoding',
      description: isTh
        ? 'ให้ตัวละครรอบข้างโต้ตอบเท่านั้น ห้ามเขียนคำพูดหรือการตัดสินใจแทนเรา'
        : 'Only NPCs and world react; never invent player speech or actions.',
      directive:
        'Never invent the player character spoken lines, inner monologue, or unchosen actions. End crisply on a beat waiting for player input.',
      badge: isTh ? 'กติกา' : 'Rule',
    },
    {
      command: isTh ? '/สรุปเหตุการณ์' : '/recap',
      label: isTh ? 'สรุปเหตุการณ์' : 'Story Recap',
      description: isTh
        ? 'สรุปเบาะแส ความสัมพันธ์ และจุดเสี่ยงล่าสุดแบบกระชับ'
        : 'Summarize recent clues, bonds, and active stakes.',
      directive:
        'Open the next turn with 2 crisp "system" beats recapping key clues, current stakes, and character moods before resuming the scene.',
      badge: isTh ? 'ข้อมูล' : 'Info',
    },
  ]

  if (isRomance) {
    base.unshift(
      {
        command: isTh ? '/โหมดหวานจัด' : '/sweet',
        label: isTh ? 'โหมดหวานจัด' : 'Sweet Moment',
        description: isTh
          ? 'เน้นสายตา ระยะใกล้ และโมเมนต์ใจเต้นช้าๆ'
          : 'Focus on lingering gazes, proximity, and heartfelt tension.',
        directive:
          'Heighten romantic subtext, sensory warmth, eye contact, and gentle vulnerability between the lead character and player. Shift BGM to romance.',
        badge: isTh ? 'จีบ' : 'Love',
      },
      {
        command: isTh ? '/ความในใจ' : '/inner',
        label: isTh ? 'อ่านความในใจ' : 'Inner Thoughts',
        description: isTh
          ? 'เผยความรู้สึกที่ตัวละครเก็บไว้ไม่กล้าพูดออกมา'
          : 'Reveal unspoken doubts or secret affection through micro-cues.',
        directive:
          'Include 2 subtle "thought" or close-up beats revealing what the NPC is hiding beneath their words (micro-expressions, paused breath, hidden care).',
        badge: isTh ? 'ใจ' : 'Heart',
      },
      {
        command: isTh ? '/อยู่สองต่อสอง' : '/alone',
        label: isTh ? 'อยู่สองต่อสอง' : 'Private Moment',
        description: isTh
          ? 'ดึงจังหวะให้ออกจากฝูงชนมาคุยกันแบบส่วนตัว'
          : 'Naturally isolate the scene for an intimate one-on-one talk.',
        directive:
          'Transition smoothly into a quiet private space with only the featured love interest and the player, slowing pacing for genuine connection.',
        badge: isTh ? 'ลับ' : '1-on-1',
      },
    )
  } else if (style === 'comedy-viral') {
    base.unshift(
      {
        command: isTh ? '/ปั่นสุดขีด' : '/chaos',
        label: isTh ? 'ปั่นสุดขีด' : 'Max Chaos',
        description: isTh
          ? 'เร่งจังหวะมุกตบชงและเหตุการณ์บานปลายสุดฮา'
          : 'Escalate comedic miscommunication and physical gags.',
        directive:
          'Escalate the absurdity with snappy physical comedy, deadpan reactions, whip_pan/shake camera beats, and hilarious miscommunication.',
        badge: isTh ? 'ฮา' : 'Gag',
      },
      {
        command: isTh ? '/พลิกล็อก' : '/twist',
        label: isTh ? 'พลิกล็อก' : 'Plot Twist',
        description: isTh
          ? 'โยนตัวแปรไม่คาดคิดเข้ามากลางฉาก'
          : 'Drop an unexpected complication right into the moment.',
        directive:
          'Introduce one sharp, funny, believable complication tied to a character secret or prop already present in the scene.',
        badge: isTh ? 'พีก' : 'Twist',
      },
    )
  } else if (style === 'horror-thai' || style === 'mystery-noir') {
    base.unshift(
      {
        command: isTh ? '/หาเบาะแส' : '/clue',
        label: isTh ? 'ซูมเบาะแส' : 'Inspect Clue',
        description: isTh
          ? 'จับรายละเอียดแปลกๆ เสียงรอบข้าง และร่องรอยลับ'
          : 'Zoom into subtle sensory clues and contradictions.',
        directive:
          'Spotlight 2 concrete physical clues or eerie sensory anomalies with close_up/dutch_left camera framing and atmospheric sound tags.',
        badge: isTh ? 'สืบ' : 'Clue',
      },
      {
        command: isTh ? '/กดดันหนัก' : '/tense',
        label: isTh ? 'เพิ่มความกดดัน' : 'Raise Stakes',
        description: isTh
          ? 'บีบเวลาและยกระดับความระทึกในฉาก'
          : 'Tighten the clock and sharpen suspense.',
        directive:
          'Raise immediate stakes with a ticking deadline, shifting shadows, heartbeat SFX, and sharper NPC suspicion.',
        badge: isTh ? 'ระทึก' : 'Tense',
      },
    )
  } else {
    base.unshift(
      {
        command: isTh ? '/ฉากแอ็กชัน' : '/action',
        label: isTh ? 'ฉากแอ็กชัน' : 'Action Cut',
        description: isTh
          ? 'เร่งมุมกล้อง จังหวะปะทะ และแรงกดอากาศ'
          : 'Switch to kinetic action cinematography and high stakes.',
        directive:
          'Use kinetic camera moves (whip_pan, push_in_dramatic, shake), sharp SFX cues, and crisp short action prose.',
        badge: isTh ? 'มันส์' : 'Action',
      },
      {
        command: isTh ? '/เจาะลึก' : '/deepen',
        label: isTh ? 'เจาะลึกตัวละคร' : 'Deepen Scene',
        description: isTh
          ? 'ขยายบทสนทนา อารมณ์ และปมหลังของตัวละคร'
          : 'Slow down for character depth, motives, and subtext.',
        directive:
          'Slow pacing for richer sensory grounding, character backstory hints, and nuanced two-sided dialogue.',
        badge: isTh ? 'ลึก' : 'Depth',
      },
    )
  }

  return base.slice(0, 6)
}

const VALID_TIME_OF_DAY: readonly SagaTimeOfDay[] = ['morning', 'noon', 'sunset', 'midnight']

function inferTimeOfDay(backdrop: string, idx: number, total: number): SagaTimeOfDay {
  const b = backdrop.toLowerCase()
  if (/(night|midnight|dorm|ghost|haunted|2am|3am|alley|cyber|club|bar|izakaya)/.test(b)) {
    return 'midnight'
  }
  if (/(sunset|rooftop|beach|evening|cafe|rain)/.test(b)) return 'sunset'
  if (/(morning|school|exam|classroom|office|hospital)/.test(b)) return 'morning'
  if (idx >= total - 2) return 'sunset'
  return VALID_TIME_OF_DAY[idx % VALID_TIME_OF_DAY.length] ?? 'noon'
}

function safeSlug(raw: string, fallback: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44)
  return cleaned.length >= 2 ? cleaned : fallback
}

function clampText(text: string | undefined, min: number, max: number, fallback: string): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length < min) return fallback.slice(0, max)
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`
}

function inferRomanceSubGenre(
  id: string,
  seasonId?: CatalogSeasonId,
): SagaRomanceSubGenre | undefined {
  if (seasonId === 's02-romcom-love') return 'romcom'
  if (id.includes('cyber') || id.includes('neon')) return 'cyber-romance'
  if (id.includes('rain') || id.includes('bus-stop') || id.includes('cafe'))
    return 'campus-firstlove'
  if (id.includes('villainess')) return 'villainess-isekai'
  return undefined
}

function buildScriptedOpeningFromCreated(
  story: CreatedStory,
  firstScene: CreatedStory['scenes'][number] | undefined,
  leadCastId: string | undefined,
  backdrop: string,
  timeOfDay: SagaTimeOfDay,
  bgmMood: SagaBgmMood,
): MicroBeat[] {
  const beats: MicroBeat[] = []
  if (firstScene) {
    for (const line of firstScene.lines.slice(0, 6)) {
      const text = clampText(line.say, 2, 300, story.tagline)
      const speaker = line.who && story.cast.some((c) => c.id === line.who) ? line.who : undefined
      const castMember = speaker ? story.cast.find((c) => c.id === speaker) : undefined
      beats.push({
        kind: speaker ? 'dialogue' : 'narration',
        ...(speaker && { speaker, speakerName: castMember?.name }),
        ...(line.pose && { expression: line.pose }),
        backdrop: firstScene.backdrop || backdrop,
        timeOfDay,
        bgmMood,
        camera: beats.length === 0 ? 'pull_back_wide' : speaker ? 'close_up' : 'slow_zoom',
        text,
      })
    }
  }
  if (beats.length === 0) {
    beats.push({
      kind: 'narration',
      backdrop,
      timeOfDay,
      bgmMood,
      camera: 'pull_back_wide',
      text: clampText(story.synopsis ?? story.tagline, 4, 300, story.title),
    })
    if (leadCastId) {
      const lead = story.cast.find((c) => c.id === leadCastId)
      if (lead) {
        beats.push({
          kind: 'dialogue',
          speaker: lead.id,
          speakerName: lead.name,
          expression: 'neutral',
          backdrop,
          timeOfDay,
          bgmMood,
          camera: 'close_up',
          text: clampText(lead.speechExamples?.[0] ?? lead.about, 4, 240, story.tagline),
        })
      }
    }
  }
  return beats.slice(0, 10)
}

/** Compiles an Unchained World entry (uw-01..uw-36) into a full validated SagaSpec. */
export function compileUnchainedToSagaSpec(
  entry: UnchainedWorldEntry,
  locale: Locale = 'th',
): SagaSpec {
  const story = entry.stories[locale]
  const isTh = locale === 'th'
  const format = story.format ?? 'anime-vn'
  const style = FORMAT_STYLE_MAP[format]
  const baseBgm = FORMAT_BGM_MAP[format]
  const isRomance =
    story.mood === 'heart' ||
    entry.id.includes('cafe') ||
    entry.id.includes('time-loop') ||
    entry.id.includes('found-phone')

  const castVoices: Record<string, SagaCastVoice> = {}
  const castIdMap = new Map<string, string>()
  for (const [idx, member] of story.cast.slice(0, 12).entries()) {
    const cid = safeSlug(member.id, `cast-${idx + 1}`)
    castIdMap.set(member.id, cid)
    castVoices[cid] = {
      id: cid,
      name: clampText(member.name, 1, 46, `Cast ${idx + 1}`),
      title: clampText(member.about.split(/[.,·—]/)[0], 1, 60, member.name),
      archetype: clampText(format, 2, 72, 'character'),
      speechStyle: clampText(member.speechExamples?.[0] ?? member.about, 4, 300, member.about),
      sampleLines: (member.speechExamples?.length ? member.speechExamples : [member.about])
        .slice(0, 4)
        .map((s) => clampText(s, 2, 170, member.name)),
      hiddenMotive: clampText(member.secret ?? member.about, 4, 300, member.about),
      expressionAssets: {
        neutral: member.portrait,
        happy: member.portrait,
        serious: member.portrait,
        surprised: member.portrait,
      },
    }
  }

  const allCastIds = Object.keys(castVoices)
  const nodes: SagaEventNode[] = []
  const edges: SagaEventEdge[] = []
  const totalScenes = story.scenes.length

  const sceneNodeIds: string[] = []
  for (const [idx, scene] of story.scenes.entries()) {
    const nid = safeSlug(`sc-${idx + 1}-${scene.id}`, `sc-${idx + 1}`)
    sceneNodeIds.push(nid)
    const timeOfDay = inferTimeOfDay(scene.backdrop, idx, totalScenes)
    const bgmMood: SagaBgmMood =
      idx === totalScenes - 1 ? 'tension' : isRomance && idx % 2 === 1 ? 'romance' : baseBgm
    const lineSummary = scene.lines.map((l) => l.say).join(' ')
    const featured = Array.from(
      new Set(
        scene.lines
          .map((l) => (l.who ? castIdMap.get(l.who) : undefined))
          .filter((x): x is string => Boolean(x)),
      ),
    )
    const minTurns = entry.category === 'solo-micro' ? 1 : 2
    const maxTurns = entry.category === 'solo-micro' ? 3 : 5

    nodes.push({
      id: nid,
      kind: idx === 0 ? 'prologue' : 'main',
      act: Math.min(5, Math.floor((idx / Math.max(1, totalScenes)) * 4) + 1),
      title: clampText(scene.name, 2, 92, `${story.title} · ${idx + 1}`),
      summary: clampText(scene.lines[0]?.say ?? story.tagline, 4, 170, story.tagline),
      directorBrief: clampText(
        `${scene.name}: ${lineSummary} | Advance tension organically with human dialogue, sharp reactions, and sensory detail before unlocking the next scene.`,
        20,
        1180,
        `${scene.name} — ${story.tagline}`,
      ),
      exitCriteria: clampText(
        isTh
          ? `ผู้เล่นตัดสินใจหรือรับมือกับเหตุการณ์ใน "${scene.name}" จนเปิดทางสู่ฉากถัดไป`
          : `Player resolves or escalates the stakes in "${scene.name}" to progress.`,
        6,
        300,
        'Player advances the scene tension.',
      ),
      minTurnsInNode: minTurns,
      maxTurnsInNode: maxTurns,
      defaultBackdrop: scene.backdrop,
      timeOfDay,
      defaultBgmMood: bgmMood,
      allowedCgIds: [],
      featuredCastIds: featured.length > 0 ? featured.slice(0, 4) : allCastIds.slice(0, 3),
    })

    if (idx > 0) {
      const prev = sceneNodeIds[idx - 1]
      if (prev) {
        edges.push({
          from: prev,
          to: nid,
          conditionHint: clampText(
            isTh ? `เดินเรื่องต่อสู่ ${scene.name}` : `Advance to ${scene.name}`,
            4,
            130,
            'Continue story',
          ),
        })
      }
    }
  }

  const lastMainId = sceneNodeIds.at(-1)
  for (const [idx, ending] of story.endings.slice(0, 10).entries()) {
    const eid = safeSlug(`end-${idx + 1}-${ending.id}`, `end-${idx + 1}`)
    const endingTone =
      ending.tone === 'secret'
        ? 'secret'
        : ending.tone === 'bad'
          ? 'bad'
          : ending.tone === 'funny'
            ? 'funny'
            : idx === 0
              ? 'true'
              : 'good'
    const lastScene = story.scenes.at(-1)
    nodes.push({
      id: eid,
      kind: 'ending',
      act: 5,
      title: clampText(ending.title, 2, 92, `Ending ${idx + 1}`),
      summary: clampText(ending.text, 4, 170, ending.title),
      directorBrief: clampText(
        `Ending (${endingTone}): ${ending.title}. ${ending.text}`,
        16,
        1100,
        ending.text,
      ),
      exitCriteria: isTh ? 'สรุปบทจบของเรื่องอย่างประทับใจ' : 'Deliver a memorable ending.',
      minTurnsInNode: 1,
      maxTurnsInNode: 2,
      defaultBackdrop: lastScene?.backdrop ?? 'backdrop.stage-podium',
      timeOfDay: 'sunset',
      defaultBgmMood: endingTone === 'bad' ? 'tension' : 'victory',
      allowedCgIds: [],
      featuredCastIds: allCastIds.slice(0, 3),
      endingTone,
    })
    if (lastMainId) {
      edges.push({
        from: lastMainId,
        to: eid,
        conditionHint: clampText(ending.title, 2, 120, 'Reach ending'),
      })
    }
  }

  const lorebook: SagaLoreEntry[] = (story.items ?? []).slice(0, 20).map((item, idx) => ({
    id: safeSlug(`item-${idx + 1}-${item.id}`, `item-${idx + 1}`),
    keywords: [clampText(item.name, 1, 44, item.id)],
    content: clampText(
      `${item.name}: ${item.note ?? story.tagline}`,
      8,
      380,
      `${item.name} — key item`,
    ),
    priority: 60,
  }))
  const toolCommands: SagaSlashCommand[] = []
  const seenToolKinds = new Set<string>()
  const addToolLore = (
    prefix: string,
    label: string,
    detail: string,
    cmd?: { command: string; title: string; desc: string; directive: string; badge: string },
  ) => {
    lorebook.push({
      id: safeSlug(`${prefix}-${lorebook.length + 1}`, `tool-${lorebook.length + 1}`),
      keywords: [clampText(label, 1, 44, prefix), isTh ? 'เครื่องมือ' : 'tool'],
      content: clampText(`${label}: ${detail}`, 8, 380, label),
      priority: 82,
    })
    if (cmd && !seenToolKinds.has(cmd.command)) {
      seenToolKinds.add(cmd.command)
      toolCommands.push({
        command: cmd.command,
        label: cmd.title,
        description: cmd.desc,
        directive: cmd.directive,
        badge: cmd.badge,
      })
    }
  }

  for (const item of story.items ?? []) {
    if (item.phone) {
      const chatPreview = item.phone.chats
        .flatMap((c) => c.messages.slice(-2).map((m) => `${c.with}: ${m.text}`))
        .slice(0, 4)
        .join(' | ')
      const notePreview = item.phone.notes
        .slice(0, 2)
        .map((n) => `${n.title}: ${n.text}`)
        .join(' | ')
      addToolLore(
        `phone-${item.id}`,
        item.name,
        `${chatPreview}${notePreview ? ` || Notes: ${notePreview}` : ''}` || story.tagline,
        {
          command: isTh ? '/เปิดมือถือ' : '/phone',
          title: isTh ? 'เปิดมือถือเช็กแชต/โน้ต' : 'Check Phone & Notes',
          desc: isTh
            ? 'เปิดดูแชต โน้ต และประวัติการโทรที่ซ่อนเบาะแสในเรื่อง'
            : 'Inspect phone chats, notes, and call clues inside the scene.',
          directive:
            'Present 2-3 crisp "system" beats quoting relevant messages, notes, or missed-call clues from the story phone device, with phone_vibe SFX.',
          badge: isTh ? 'มือถือ' : 'App',
        },
      )
    }
    if (item.device) {
      const kind = item.device.kind
      const summary =
        kind === 'dossier'
          ? `${item.device.title} — ${item.device.pages.map((p) => p.heading).join(', ')}`
          : kind === 'terminal'
            ? `${item.device.title} — ${item.device.files.map((f) => f.name).join(', ')}`
            : kind === 'recorder'
              ? item.device.title
              : kind === 'scanner'
                ? item.device.title
                : item.name
      const cmdMap: Record<
        string,
        { command: string; title: string; desc: string; directive: string; badge: string }
      > = {
        terminal: {
          command: isTh ? '/เปิดเทอร์มินัล' : '/terminal',
          title: isTh ? 'เปิดเทอร์มินัลระบบ' : 'Open Terminal',
          desc: isTh
            ? 'ดึงล็อกระบบและหน้าต่างคำสั่งที่เกี่ยวกับภารกิจ'
            : 'Inspect system logs and terminal prompts.',
          directive:
            'Emit 2 crisp "system" beats styled like a live terminal readout surfacing clues from the story terminal device.',
          badge: isTh ? 'ระบบ' : 'Term',
        },
        dossier: {
          command: isTh ? '/เปิดแฟ้ม' : '/dossier',
          title: isTh ? 'เปิดแฟ้มหลักฐาน' : 'Open Dossier',
          desc: isTh
            ? 'ไล่อ่านเอกสารและเบาะแสคดีในแฟ้มลับ'
            : 'Review evidence files inside the case dossier.',
          directive:
            'Emit 2 crisp "system" beats presenting key evidence excerpts from the story dossier with page_turn SFX.',
          badge: isTh ? 'แฟ้ม' : 'File',
        },
        recorder: {
          command: isTh ? '/ฟังเทป' : '/recorder',
          title: isTh ? 'ฟังเทปบันทึกเสียง' : 'Play Tape Log',
          desc: isTh
            ? 'เปิดฟังเสียงบันทึกที่ถูกทิ้งไว้ในฉาก'
            : 'Play back the audio transcript clue found in the scene.',
          directive:
            'Emit 2 atmospheric beats playing back a tense recorded audio clip transcript.',
          badge: isTh ? 'เทป' : 'Tape',
        },
        scanner: {
          command: isTh ? '/สแกน' : '/scanner',
          title: isTh ? 'ใช้เครื่องสแกน' : 'Run Scanner',
          desc: isTh
            ? 'ตรวจจับร่องรอยความผิดปกติในพื้นที่'
            : 'Scan the room for hidden anomalies and traces.',
          directive:
            'Emit 2 sharp "system" beats showing sensor scan readouts that reveal a hidden detail in the room.',
          badge: isTh ? 'สแกน' : 'Scan',
        },
      }
      addToolLore(`${kind}-${item.id}`, item.name, summary, cmdMap[kind])
    }
  }
  for (const scene of story.scenes) {
    for (const thing of scene.things ?? []) {
      if (thing.phone && !seenToolKinds.has(isTh ? '/เปิดมือถือ' : '/phone')) {
        addToolLore(`scene-phone-${thing.id}`, thing.name, story.tagline, {
          command: isTh ? '/เปิดมือถือ' : '/phone',
          title: isTh ? 'เปิดมือถือเช็กแชต/โน้ต' : 'Check Phone & Notes',
          desc: isTh ? 'เปิดดูแชตและเบาะแสจากมือถือในฉาก' : 'Inspect phone clues in the scene.',
          directive:
            'Show crisp "system" phone-message beats relevant to this scene with phone_vibe SFX.',
          badge: isTh ? 'มือถือ' : 'App',
        })
      }
    }
  }
  const mergedCommands = [...toolCommands, ...defaultCommandsFor(style, isRomance, locale)].slice(
    0,
    6,
  )

  const firstScene = story.scenes[0]
  const startNodeId = sceneNodeIds[0] ?? 'sc-1'
  const firstBackdrop = firstScene?.backdrop ?? 'backdrop.stage-podium'
  const scriptedFrames = buildScriptedOpeningFromCreated(
    story,
    firstScene,
    allCastIds[0],
    firstBackdrop,
    inferTimeOfDay(firstBackdrop, 0, totalScenes),
    baseBgm,
  )

  const openings: SagaOpeningRoute[] = [
    {
      id: 'route-main',
      title: clampText(firstScene?.name ?? story.title, 2, 70, story.title),
      subtitle: clampText(story.synopsis ?? story.tagline, 4, 175, story.tagline),
      badge: isTh ? 'เส้นทางหลัก' : 'Main Route',
      coverAssetId: firstBackdrop,
      startNodeId,
      scriptedFrames,
      openingChoices: (firstScene?.after.kind === 'ask' ? firstScene.after.options : [])
        .slice(0, 4)
        .map((opt, idx) => ({
          id: safeSlug(opt.id, `opt-${idx + 1}`),
          tone: (['bold', 'tactical', 'sweet', 'wild'] as const)[idx % 4] ?? 'bold',
          label: clampText(opt.label, 2, 110, opt.label),
        })),
    },
  ]
  if (sceneNodeIds.length >= 2) {
    const altScene = story.scenes[1]
    const altNode = sceneNodeIds[1]
    if (altScene && altNode) {
      openings.push({
        id: 'route-midpoint',
        title: clampText(altScene.name, 2, 70, altScene.name),
        subtitle: clampText(
          isTh ? 'กระโดดเข้ากลางความตึงเครียดทันที' : 'Jump straight into the rising tension',
          4,
          170,
          altScene.name,
        ),
        badge: isTh ? 'เริ่มฉากเข้มข้น' : 'Fast Start',
        coverAssetId: altScene.backdrop,
        startNodeId: altNode,
      })
    }
  }

  return SagaSpec.parse({
    worldBible: {
      premise: clampText(
        `${story.title}. ${story.synopsis ?? story.tagline} ${story.tagline}`,
        24,
        1180,
        story.title,
      ),
      rules: [
        isTh
          ? 'ดำเนินเรื่องอย่างมีมิติ ห้ามจบไวเกินไป ให้ตัวละครโต้ตอบเหมือนคนจริง'
          : 'Pace the narrative richly; keep dialogue human, grounded, and reactive.',
        ...(story.words.must.length > 0
          ? [
              isTh
                ? `คีย์เวิร์ดสำคัญในเรื่อง: ${story.words.must.join(', ')}`
                : `Signature cues: ${story.words.must.join(', ')}`,
            ]
          : []),
      ].slice(0, 12),
      toneTags: [format, story.mood ?? 'wild', ...(story.tags ?? [])].slice(0, 8),
      writingStyle: style,
      worldClock: {
        startTime: inferTimeOfDay(firstBackdrop, 0, totalScenes) === 'midnight' ? '23:15' : '16:30',
        startDayLabel: isTh ? 'วันที่ 1' : 'Day 1',
      },
      openings,
      commands: mergedCommands,
      personaConfig: {
        enabled: true,
        defaultName: isTh ? 'คุณ' : 'You',
        defaultRole: clampText(story.tagline, 1, 120, 'Protagonist'),
      },
    },
    castVoices,
    lorebook,
    eventGraph: {
      startNodeId,
      nodes,
      edges,
    },
    eventCgs: [],
    coverTypography: {
      preset: isRomance ? 'romance-rose' : style === 'comedy-viral' ? 'anime-sky' : 'manhwa-gold',
      badge: isTh ? `${nodes.length} เหตุการณ์` : `${nodes.length} Events`,
      subtitle: clampText(story.tagline, 1, 96, story.title),
    },
    romanceSubGenre: inferRomanceSubGenre(entry.id),
    sourceFormat: format,
  })
}

/** Compiles a Classic Season Episode (s01..s10) into a full validated SagaSpec preserving its deep play script when present. */
export function compileClassicEpisodeToSagaSpec(
  ep: CatalogEpisode,
  locale: Locale = 'th',
): SagaSpec {
  const isTh = locale === 'th'
  const play = getPlay(ep.id, locale)?.story
  const style = SEASON_STYLE_MAP[ep.seasonId]
  const baseBgm = SEASON_BGM_MAP[ep.seasonId]
  const isRomance = ep.seasonId === 's02-romcom-love' || ep.mood === 'heart'

  const castVoices: Record<string, SagaCastVoice> = {}
  const castIdMap = new Map<string, string>()

  const sourceCast = play?.cast?.length
    ? play.cast.map((m, idx) => {
        const meta = ep.cast[idx]
        return {
          id: m.id,
          name: m.name,
          title: meta ? (isTh ? meta.titleTh : meta.titleEn) : m.name,
          about: m.about,
          speech:
            m.speechExamples?.[0] ??
            (meta ? (isTh ? meta.speechStyleTh : meta.speechStyleEn) : m.about),
          samples: m.speechExamples?.length
            ? m.speechExamples
            : [meta ? (isTh ? meta.catchphraseTh : meta.catchphraseEn) : m.about],
          secret: m.secret ?? (meta ? (isTh ? meta.secretTipTh : meta.secretTipEn) : m.about),
          portrait: m.portrait,
        }
      })
    : ep.cast.map((m) => ({
        id: m.id,
        name: isTh ? m.nameTh : m.nameEn,
        title: isTh ? m.titleTh : m.titleEn,
        about: isTh ? m.personalityTh : m.personalityEn,
        speech: isTh ? m.speechStyleTh : m.speechStyleEn,
        samples: [isTh ? m.catchphraseTh : m.catchphraseEn],
        secret: isTh ? m.secretTipTh : m.secretTipEn,
        portrait: m.assetId,
      }))

  for (const [idx, m] of sourceCast.slice(0, 12).entries()) {
    const cid = safeSlug(m.id, `cast-${idx + 1}`)
    castIdMap.set(m.id, cid)
    castVoices[cid] = {
      id: cid,
      name: clampText(m.name, 1, 46, `Cast ${idx + 1}`),
      title: clampText(m.title, 1, 60, m.name),
      archetype: clampText(ep.seasonId, 2, 72, 'character'),
      speechStyle: clampText(m.speech, 4, 300, m.about),
      sampleLines: m.samples.slice(0, 4).map((s) => clampText(s, 2, 170, m.name)),
      hiddenMotive: clampText(m.secret, 4, 300, m.about),
      expressionAssets: {
        neutral: m.portrait,
        happy: m.portrait,
        serious: m.portrait,
        surprised: m.portrait,
      },
    }
  }

  const allCastIds = Object.keys(castVoices)
  const nodes: SagaEventNode[] = []
  const edges: SagaEventEdge[] = []
  const mainNodeIds: string[] = []

  if (play && play.scenes.length >= 4) {
    const total = play.scenes.length
    for (const [idx, scene] of play.scenes.entries()) {
      const nid = safeSlug(`sc-${idx + 1}-${scene.id}`, `sc-${idx + 1}`)
      mainNodeIds.push(nid)
      const timeOfDay = inferTimeOfDay(scene.backdrop, idx, total)
      const featured = Array.from(
        new Set(
          scene.lines
            .map((l) => (l.who ? castIdMap.get(l.who) : undefined))
            .filter((x): x is string => Boolean(x)),
        ),
      )
      nodes.push({
        id: nid,
        kind: idx === 0 ? 'prologue' : 'main',
        act: Math.min(5, Math.floor((idx / Math.max(1, total)) * 4) + 1),
        title: clampText(scene.name, 2, 92, `${isTh ? ep.titleTh : ep.titleEn} · ${idx + 1}`),
        summary: clampText(scene.lines[0]?.say ?? ep.hookTh, 4, 170, isTh ? ep.hookTh : ep.hookEn),
        directorBrief: clampText(
          `${scene.name}: ${scene.lines.map((l) => l.say).join(' ')}`,
          20,
          1180,
          isTh ? ep.hookTh : ep.hookEn,
        ),
        exitCriteria: clampText(
          isTh
            ? `ผ่านเหตุการณ์ "${scene.name}" ด้วยบทสนทนาหรือทางเลือกที่เปลี่ยนสถานการณ์`
            : `Resolve or pivot the moment in "${scene.name}".`,
          6,
          300,
          'Move to the next scene.',
        ),
        minTurnsInNode: 1,
        maxTurnsInNode: 4,
        defaultBackdrop: scene.backdrop,
        timeOfDay,
        defaultBgmMood:
          isRomance && idx % 2 === 1 ? 'romance' : idx >= total - 2 ? 'tension' : baseBgm,
        allowedCgIds: [],
        featuredCastIds: featured.length > 0 ? featured.slice(0, 4) : allCastIds.slice(0, 3),
      })
      if (idx > 0) {
        const prev = mainNodeIds[idx - 1]
        if (prev) edges.push({ from: prev, to: nid })
      }
    }
  } else {
    const total = ep.chapters.length
    for (const [idx, ch] of ep.chapters.entries()) {
      const nid = safeSlug(ch.id, `ch-${idx + 1}`)
      mainNodeIds.push(nid)
      nodes.push({
        id: nid,
        kind: idx === 0 ? 'prologue' : 'main',
        act: ch.actNumber,
        title: clampText(isTh ? ch.locationHeaderTh : ch.locationHeaderEn, 2, 92, ch.id),
        summary: clampText(isTh ? ch.narrationTh : ch.narrationEn, 4, 170, ep.hookTh),
        directorBrief: clampText(
          `${isTh ? ch.narrationTh : ch.narrationEn} | Lead line: ${isTh ? ch.leadLineTh : ch.leadLineEn}`,
          20,
          1180,
          isTh ? ep.hookTh : ep.hookEn,
        ),
        exitCriteria: isTh ? 'ดำเนินบทจนเปิดทางสู่บทถัดไป' : 'Advance to the next chapter.',
        minTurnsInNode: 2,
        maxTurnsInNode: 5,
        defaultBackdrop: ch.backdropId,
        timeOfDay: inferTimeOfDay(ch.backdropId, idx, total),
        defaultBgmMood: idx >= total - 1 ? 'tension' : baseBgm,
        allowedCgIds: [],
        featuredCastIds: allCastIds.slice(0, 3),
      })
      if (idx > 0) {
        const prev = mainNodeIds[idx - 1]
        if (prev) edges.push({ from: prev, to: nid })
      }
    }
  }

  const lastMain = mainNodeIds.at(-1)
  const sourceEndings = play?.endings?.length
    ? play.endings.map((e) => ({
        id: e.id,
        title: e.title,
        text: e.text,
        tone: e.tone,
      }))
    : ep.endings.map((e) => ({
        id: e.id,
        title: isTh ? e.titleTh : e.titleEn,
        text: isTh ? e.epilogueTh : e.epilogueEn,
        tone: e.secret
          ? 'secret'
          : e.kind === 'busted'
            ? 'bad'
            : e.kind === 'chaotic_save'
              ? 'funny'
              : 'true',
      }))

  for (const [idx, end] of sourceEndings.slice(0, 8).entries()) {
    const eid = safeSlug(`end-${idx + 1}-${end.id}`, `end-${idx + 1}`)
    const endingTone =
      end.tone === 'secret'
        ? 'secret'
        : end.tone === 'bad'
          ? 'bad'
          : end.tone === 'funny'
            ? 'funny'
            : idx === 0
              ? 'true'
              : 'good'
    nodes.push({
      id: eid,
      kind: 'ending',
      act: 5,
      title: clampText(end.title, 2, 92, `Ending ${idx + 1}`),
      summary: clampText(end.text, 4, 170, end.title),
      directorBrief: clampText(
        `Ending (${endingTone}): ${end.title}. ${end.text}`,
        16,
        1100,
        end.text,
      ),
      exitCriteria: isTh ? 'จบเรื่องอย่างสมบูรณ์' : 'Conclude the story.',
      minTurnsInNode: 1,
      maxTurnsInNode: 2,
      defaultBackdrop: ep.secondaryBackdropId,
      timeOfDay: 'sunset',
      defaultBgmMood: endingTone === 'bad' ? 'tension' : 'victory',
      allowedCgIds: [],
      featuredCastIds: allCastIds.slice(0, 3),
      endingTone,
    })
    if (lastMain) {
      edges.push({
        from: lastMain,
        to: eid,
        conditionHint: clampText(end.title, 2, 120, 'Reach ending'),
      })
    }
  }

  const startNodeId = mainNodeIds[0] ?? 'ch-1'
  const lorebook: SagaLoreEntry[] = [
    {
      id: 'plot-twist',
      keywords: [
        clampText(isTh ? ep.carryOverItemTh : ep.carryOverItemEn, 2, 44, 'secret'),
        isTh ? 'ความลับ' : 'secret',
      ],
      content: clampText(
        isTh ? ep.plotTwistTh : ep.plotTwistEn,
        10,
        380,
        isTh ? ep.hookTh : ep.hookEn,
      ),
      priority: 80,
    },
    ...(ep.directorSecretNotes ?? []).slice(0, 4).map((note, idx) => ({
      id: `director-note-${idx + 1}`,
      keywords: [isTh ? 'เบาะแส' : 'clue', isTh ? 'พิรุธ' : 'twist'],
      content: clampText(note, 10, 380, note),
      priority: 65,
    })),
  ]

  const scriptedFrames = play
    ? buildScriptedOpeningFromCreated(
        play,
        play.scenes[0],
        allCastIds[0],
        ep.primaryBackdropId,
        inferTimeOfDay(ep.primaryBackdropId, 0, play.scenes.length),
        baseBgm,
      )
    : undefined

  const openings: SagaOpeningRoute[] = [
    {
      id: 'route-main',
      title: clampText(isTh ? ep.titleTh : ep.titleEn, 2, 70, ep.titleEn),
      subtitle: clampText(isTh ? ep.hookTh : ep.hookEn, 4, 175, ep.hookEn),
      badge: isTh ? 'เปิดเรื่องหลัก' : 'Opening Route',
      coverAssetId: ep.primaryBackdropId,
      startNodeId,
      ...(scriptedFrames && { scriptedFrames }),
    },
  ]
  if (mainNodeIds.length >= 4) {
    const midNode = nodes[Math.floor(mainNodeIds.length / 3)]
    if (midNode) {
      openings.push({
        id: 'route-rising',
        title: clampText(midNode.title, 2, 70, midNode.title),
        subtitle: clampText(
          isTh ? 'ข้ามช่วงเกริ่นเข้าสู่จังหวะปะทะหลัก' : 'Skip ahead to the rising drama',
          4,
          170,
          midNode.title,
        ),
        badge: isTh ? 'เข้าฉากเดือด' : 'Mid-Act Entry',
        coverAssetId: midNode.defaultBackdrop,
        startNodeId: midNode.id,
      })
    }
  }

  return SagaSpec.parse({
    worldBible: {
      premise: clampText(
        `${isTh ? ep.titleTh : ep.titleEn}. ${isTh ? ep.hookTh : ep.hookEn} ${isTh ? ep.tropeInspirationTh : ep.tropeInspirationEn}`,
        24,
        1180,
        ep.titleEn,
      ),
      rules: [
        isTh
          ? 'เน้นบทสนทนาที่เหมือนคนจริง อารมณ์และแรงดึงดูดชัดเจน ห้ามตัดจบแบบงงๆ'
          : 'Write human, emotionally grounded scenes with crisp pacing and satisfying progression.',
        isTh ? `วัตถุหรือจุดจำสำคัญ: ${ep.carryOverItemTh}` : `Signature motif: ${ep.carryOverItemEn}`,
      ],
      toneTags: [ep.seasonId, ep.mood, isRomance ? 'romance' : 'drama'].slice(0, 8),
      writingStyle: style,
      worldClock: {
        startTime:
          inferTimeOfDay(ep.primaryBackdropId, 0, nodes.length) === 'midnight' ? '23:10' : '17:20',
        startDayLabel: isTh ? 'วันที่ 1' : 'Day 1',
      },
      openings,
      commands: defaultCommandsFor(style, isRomance, locale),
      personaConfig: {
        enabled: true,
        defaultName: isTh ? 'คุณ' : 'You',
        defaultRole: clampText(
          isTh ? ep.tropeInspirationTh : ep.tropeInspirationEn,
          1,
          120,
          'Lead',
        ),
      },
    },
    castVoices,
    lorebook,
    eventGraph: {
      startNodeId,
      nodes,
      edges,
    },
    eventCgs: [],
    coverTypography: {
      preset: isRomance ? 'romance-rose' : ep.mood === 'spooky' ? 'noir-mono' : 'manhwa-gold',
      badge: isTh ? `${nodes.length} เหตุการณ์` : `${nodes.length} Events`,
      subtitle: clampText(isTh ? ep.tropeInspirationTh : ep.tropeInspirationEn, 1, 96, ep.titleEn),
    },
    romanceSubGenre: inferRomanceSubGenre(ep.id, ep.seasonId),
    sourceFormat: isRomance
      ? 'anime-vn'
      : ep.seasonId === 's05-detective-court'
        ? 'mystery-escape'
        : 'anime-vn',
  })
}

const compiledSagaCache = new Map<string, SagaSpec | null>()

export function resetCompiledSagaCache(): void {
  compiledSagaCache.clear()
}

/** Universal resolver: hand-authored Flagship Saga FIRST, then Unchained Worlds, then Classic Episodes. */
export function getAnyCatalogSagaSpec(id: string, locale: Locale = 'th'): SagaSpec | null {
  const handAuthored = getCatalogSagaById(id)
  if (handAuthored) return handAuthored

  const key = `${locale}:${id}`
  if (compiledSagaCache.has(key)) return compiledSagaCache.get(key) ?? null

  const unchained = loadUnchainedWorlds().find((item) => item.id === id)
  if (unchained) {
    const spec = compileUnchainedToSagaSpec(unchained, locale)
    compiledSagaCache.set(key, spec)
    return spec
  }

  const classic = getCatalogEpisodeById(id)
  if (classic) {
    const spec = compileClassicEpisodeToSagaSpec(classic, locale)
    compiledSagaCache.set(key, spec)
    return spec
  }

  compiledSagaCache.set(key, null)
  return null
}

/** Fast lookup of compiled Event Graph node counts for Explore depth badges. */
export function getCompiledEventNodeCount(id: string): number | undefined {
  const handAuthored = getCatalogSagaById(id)
  if (handAuthored) return handAuthored.eventGraph.nodes.length
  const unchained = loadUnchainedWorlds().find((item) => item.id === id)
  if (unchained) return unchained.stories.th.scenes.length + unchained.stories.th.endings.length
  const classic = getCatalogEpisodeById(id)
  if (classic) {
    const play = getPlay(classic.id, 'th')?.story
    if (play && play.scenes.length >= 4) return play.scenes.length + play.endings.length
    return classic.chapters.length + classic.endings.length
  }
  return undefined
}

export function listAllCompiledCatalogSagaIds(): string[] {
  const classicIds = loadAllCatalogEpisodes().map((e) => e.id)
  const uwIds = loadUnchainedWorlds().map((u) => u.id)
  return [...uwIds, ...classicIds]
}
