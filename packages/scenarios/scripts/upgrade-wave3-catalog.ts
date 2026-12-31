import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CreatedStory } from '@ep/contracts'
import type { UnchainedWorldEntry } from '../src/unchainedWorlds.ts'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const UNCHAINED_DIR = path.resolve(HERE, '../catalog/unchained')
const FILES = [
  '01-flagship-viral.json',
  '02-viral-stickman-and-pixel.json',
  '03-3d-worlds-and-anime-novels.json',
  '04-chat-webtoon-and-stem-labs.json',
]

function uniqueId(base: string, existing: Set<string>): string {
  let id = base
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .slice(0, 32)
  let i = 2
  while (existing.has(id)) {
    id = `${base.slice(0, 26)}-${i++}`
  }
  existing.add(id)
  return id
}

function attachStoryDevice(entry: UnchainedWorldEntry, locale: 'th' | 'en'): void {
  const story = entry.stories[locale]
  const isTh = locale === 'th'
  const lead = story.cast[0]
  const second = story.cast[1] ?? lead
  const items = story.items ?? []
  const hasPhone = items.some((i) => Boolean(i.phone))
  const hasDevice = items.some((i) => Boolean(i.device))
  const itemIds = new Set(items.map((i) => i.id))
  const format = story.format ?? 'anime-vn'
  const firstScene = story.scenes[0]
  const defaultAsset = 'prop.phone'

  // Choose the most story-authentic device/app tool matching each story's real premise
  const isTechOrStem =
    format === 'learning-lab' ||
    format === 'rpg-battle' ||
    /(neon|cyber|space|voxel|hacker|circuit|math|physics|chem|rank-f)/.test(entry.id)
  const isMysteryOrHorror =
    format === 'mystery-escape' ||
    /(ghost|haunted|condo|cabin|noir|border|court|porch|traitor)/.test(entry.id)
  const isPhoneStory =
    format === 'chat-rp' ||
    story.mood === 'heart' ||
    /(donut|backyard|bank|elevator|tollgate|noodle|mosquito|whale|bomb|wrong-group|found-phone|time-loop)/.test(
      entry.id,
    )

  if (isPhoneStory && !hasPhone && items.length < 6) {
    const pid = uniqueId('story-phone', itemIds)
    items.push({
      id: pid,
      name: (isTh ? 'มือถือประจำภารกิจ' : 'Mission Phone').slice(0, 40),
      asset: defaultAsset,
      as: 'phone',
      note: isTh
        ? 'เปิดดูแชตล่าสุด บันทึกช่วยจำ และสายที่ไม่ได้รับซึ่งซ่อนคำใบ้ในเหตุการณ์นี้'
        : 'Check recent chats, secret notes, and missed calls hiding real clues for this scene.',
      phone: {
        owner: (lead?.name ?? (isTh ? 'ตัวละครหลัก' : 'Lead')).slice(0, 40),
        chats: [
          {
            with: (second?.name ?? (isTh ? 'แหล่งข่าวลับ' : 'Unknown')).slice(0, 40),
            messages: [
              {
                at: '23:41',
                text: (isTh
                  ? `อย่าเพิ่งเชื่อสิ่งที่เห็นใน "${firstScene?.name ?? story.title}" — เช็กเบาะแสก่อนตอบนะ!`
                  : `Don't trust what you first see at "${firstScene?.name ?? story.title}" — check the clue first!`
                ).slice(0, 195),
              },
              {
                at: '23:42',
                text: (isTh
                  ? `จุดอ่อนของ${lead?.name ?? 'อีกฝ่าย'}คือ: ${(lead?.secret ?? lead?.about ?? story.tagline).slice(0, 90)}`
                  : `Key leverage on ${lead?.name ?? 'them'}: ${(lead?.secret ?? lead?.about ?? story.tagline).slice(0, 90)}`
                ).slice(0, 195),
              },
            ],
          },
        ],
        notes: [
          {
            title: (isTh ? 'บันทึกเตือนความจำ' : 'Field Note').slice(0, 40),
            text: (isTh
              ? `เป้าหมายจริง: ${story.tagline.slice(0, 120)}`
              : `Real objective: ${story.tagline.slice(0, 120)}`
            ).slice(0, 380),
          },
        ],
        photos: [],
        calls: [
          {
            with: (lead?.name ?? (isTh ? 'สายปริศนา' : 'Caller')).slice(0, 40),
            at: '23:39',
            kind: 'missed',
          },
        ],
      },
    })
  } else if (isTechOrStem && !hasDevice && items.length < 6) {
    const did = uniqueId('mission-term', itemIds)
    items.push({
      id: did,
      name: (isTh ? 'เทอร์มินัลวิเคราะห์สด' : 'Field Diagnostic Terminal').slice(0, 40),
      asset: defaultAsset,
      note: isTh
        ? 'ตรวจสอบล็อกระบบ ค่าตัวแปร และเบาะแสทางเทคนิคของฉากนี้'
        : 'Inspect live diagnostics, logs, and technical clues for this mission.',
      device: {
        kind: 'terminal',
        title: (isTh ? `ล็อกระบบ · ${story.title}` : `SYS LOG · ${story.title}`).slice(0, 38),
        files: [
          {
            name: (isTh ? 'บันทึกภารกิจ' : 'mission.log').slice(0, 38),
            body: (isTh
              ? `เป้าหมาย: ${story.tagline} | เบาะแสสำคัญ: ${(lead?.secret ?? story.tagline).slice(0, 160)}`
              : `Objective: ${story.tagline} | Key intel: ${(lead?.secret ?? story.tagline).slice(0, 160)}`
            ).slice(0, 560),
          },
          {
            name: (isTh ? 'คำใบ้ลับ' : 'hint.txt').slice(0, 38),
            body: (isTh
              ? `คีย์เวิร์ดที่น่าจับตา: ${story.words.must.join(', ') || story.tagline.slice(0, 60)}`
              : `Watch keywords: ${story.words.must.join(', ') || story.tagline.slice(0, 60)}`
            ).slice(0, 560),
          },
        ],
      },
    })
  } else if (isMysteryOrHorror && !hasDevice && items.length < 6) {
    const did = uniqueId('case-dossier', itemIds)
    items.push({
      id: did,
      name: (isTh ? 'แฟ้มหลักฐานคดี' : 'Case Evidence Dossier').slice(0, 40),
      asset: defaultAsset,
      note: isTh
        ? 'เปิดอ่านบันทึกและจุดขัดแย้งที่ซ่อนอยู่ในคดีนี้'
        : 'Read witness notes and contradictions buried in this case.',
      device: {
        kind: 'dossier',
        title: (isTh ? `แฟ้มลับ · ${story.title}` : `DOSSIER · ${story.title}`).slice(0, 38),
        pages: [
          {
            heading: (isTh ? 'สรุปผู้ต้องสงสัย' : 'Key Subject').slice(0, 58),
            body: (isTh
              ? `ผู้เกี่ยวข้องหลัก: ${lead?.name ?? 'ไม่ทราบชื่อ'} — ${(lead?.secret ?? story.tagline).slice(0, 180)}`
              : `Primary figure: ${lead?.name ?? 'Unknown'} — ${(lead?.secret ?? story.tagline).slice(0, 180)}`
            ).slice(0, 460),
          },
        ],
      },
    })
  }

  story.items = items
}

function expandStoryScenes(entry: UnchainedWorldEntry, locale: 'th' | 'en'): void {
  const story = entry.stories[locale]
  const isTh = locale === 'th'
  const TARGET_SCENES = entry.category === 'solo-deep' || entry.category === 'saga' ? 10 : 8
  if (story.scenes.length >= TARGET_SCENES) return

  const lead = story.cast[0]
  const second = story.cast[1] ?? lead
  const meterId = story.meters[0]?.id ?? 'momentum'
  const backdrops = Array.from(new Set(story.scenes.map((s) => s.backdrop)))
  const sceneIds = new Set(story.scenes.map((s) => s.id))
  const firstEnding = story.endings[0]?.id

  const stagesTh = [
    {
      name: `จุดหักมุมกลางทาง: ความลับของ${lead?.name ?? 'คู่ปรับ'}`,
      lines: [
        {
          say: `สถานการณ์ใน "${story.title}" เริ่มบานปลายเกินที่วางแผนไว้ เสียงรอบข้างเงียบลงฉับพลันก่อนความจริงชิ้นใหม่จะโผล่ขึ้นมา`,
        },
        {
          who: lead?.id,
          say: lead?.speechExamples?.[0] ?? `เดี๋ยวก่อน… แน่ใจเหรอว่าข้อมูลที่คุณถืออยู่มันเป็นเรื่องจริงทั้งหมด?`,
        },
        {
          who: second?.id,
          say: `สังเกตให้ดีนะ จุดอ่อนซ่อนอยู่ตรง ${(lead?.secret ?? story.tagline).slice(0, 68)}`,
        },
      ],
      opts: [
        `ท้าชนกับ${lead?.name ?? 'อีกฝ่าย'}ด้วยข้อมูลที่เก็บได้ตรงๆ`,
        `เปิดเครื่องมือ/มือถือเช็กหลักฐานลับให้ชัวร์ก่อนสวนกลับ`,
      ],
    },
    {
      name: 'แรงกดดันระลอกสอง: เวลาเหลือน้อยกว่าที่คิด',
      lines: [
        { say: `นาฬิกากำลังเดินเร็วขึ้น สายตาทุกคู่เริ่มหันมาจับจ้องความเคลื่อนไหวของคุณแบบไม่กะพริบ` },
        { who: second?.id, say: `ถ้าพลาดจังหวะนี้ ทุกอย่างที่เรารักษาไว้ตั้งแต่ต้นเรื่องจะพลิกกลับหมดเลยนะ!` },
        { who: lead?.id, say: `ฉันให้เวลาตัดสินใจแค่เสี้ยววินาที — จะถอยตอนนี้ หรือลุยต่อให้สุด?` },
      ],
      opts: [
        `ยกระดับแผนให้เหนือความคาดหมายทั้งฉาก`,
        `ดึง${second?.name ?? 'เพื่อนร่วมทีม'}มาสลับจังหวะหลอกอีกฝ่าย`,
      ],
    },
    {
      name: 'ห้องลับเบื้องหลัง: ร่องรอยที่ไม่เคยเห็น',
      lines: [
        { say: `คุณพบร่องรอยสำคัญที่เชื่อมโยงทุกเหตุการณ์ก่อนหน้าเข้าด้วยกันอย่างลงตัว ไม่ใช่แค่เรื่องบังเอิญอีกต่อไป` },
        { who: lead?.id, say: `…ไม่คิดเลยว่าคุณจะตามมาเจอถึงตรงนี้ได้จริงๆ` },
        { say: `บรรยากาศเปลี่ยนเป็นตึงเครียดแต่เต็มไปด้วยพลัง เมื่อคุณเริ่มถือไพ่เหนือกว่า` },
      ],
      opts: [`เก็บไพ่ตายไว้ปล่อยกลางจังหวะตัดสิน`, `ยื่นข้อตกลงลับแบบใจถึงใจ`],
    },
    {
      name: 'จังหวะเฉือนคมก่อนถึงจุดไคลแมกซ์',
      lines: [
        { say: `ทุกคำพูดและทุกการกระทำที่ผ่านมาเริ่มส่งผลกลับมาพร้อมกันในฉากนี้` },
        { who: second?.id, say: `เราเดินมาไกลเกินกว่าจะยอมแพ้ตรงนี้แล้ว! ปิดเกมให้สวยเลย!` },
        { who: lead?.id, say: `ดีมาก… งั้นมาดูกันว่าใครจะยืนหยัดเป็นคนสุดท้าย!` },
      ],
      opts: [`เปิดฉากโต้กลับเต็มกำลังเพื่อปิดเส้นทางจริง`, `พลิกสถานการณ์ด้วยมุกหรือไหวพริบสุดคาดคิด`],
    },
    {
      name: 'บทพิสูจน์สุดท้าย: ทุกสายตาจับจ้อง',
      lines: [
        { say: `แสงไฟและเสียงหัวใจเต้นสอดประสานกันในวินาทีตัดสินชะตาของ "${story.title}"` },
        { who: lead?.id, say: `คำตอบสุดท้ายของคุณจะตัดสินทั้งความสัมพันธ์และตอนจบทั้งหมด` },
      ],
      opts: [`ก้าวไปข้างหน้าอย่างมั่นใจและตัดสินชะตาเรื่องนี้`, `เลือกเส้นทางลับที่ซ่อนอยู่เบื้องหลังเหตุการณ์ทั้งหมด`],
    },
    {
      name: 'เสียงสะท้อนหลังจุดเปลี่ยน',
      lines: [
        { say: `ฝุ่นควันจางลงแล้ว ความจริงถูกวางลงบนโต๊ะตรงหน้าทุกคนอย่างชัดเจน` },
        { who: second?.id, say: `จบสวยหรือไม่สวย อยู่ที่ประโยคสุดท้ายที่คุณจะพูดตอนนี้แหละ!` },
      ],
      opts: [`สรุปบทจบอย่างตราตรึงใจ`, `ทิ้งท้ายด้วยรอยยิ้มที่ไม่มีใครลืมลง`],
    },
  ]

  const stagesEn = [
    {
      name: `Mid-Story Twist: ${lead?.name ?? 'Rival'}'s Hidden Angle`,
      lines: [
        {
          say: `The stakes inside "${story.title}" suddenly spiral far beyond the original plan as an unexpected truth surfaces.`,
        },
        {
          who: lead?.id,
          say:
            lead?.speechExamples?.[0] ??
            `Hold on... are you sure everything you've been told is actually true?`,
        },
        {
          who: second?.id,
          say: `Watch closely — the real crack lies right in ${(lead?.secret ?? story.tagline).slice(0, 68)}.`,
        },
      ],
      opts: [
        `Confront ${lead?.name ?? 'them'} straight on with what you discovered`,
        `Check your in-world device clues before firing back`,
      ],
    },
    {
      name: 'Second Wave Pressure: Clock Running Out',
      lines: [
        { say: `Every second tightens the room while every gaze locks onto your next move.` },
        { who: second?.id, say: `Slip up here and everything we built from scene one collapses!` },
        { who: lead?.id, say: `One heartbeat left — retreat now, or push all in?` },
      ],
      opts: [
        `Escalate with a bold move nobody expects`,
        `Coordinate a clever feint with ${second?.name ?? 'your ally'}`,
      ],
    },
    {
      name: 'Behind the Curtain: The Missing Trace',
      lines: [
        {
          say: `You uncover a detail tying every earlier beat together — none of this was an accident.`,
        },
        { who: lead?.id, say: `...I didn't think you'd actually track it all the way here.` },
        { say: `The balance shifts as you finally hold the upper hand.` },
      ],
      opts: [
        `Hold your trump card for the decisive climax`,
        `Offer a daring secret pact face to face`,
      ],
    },
    {
      name: 'Razor Edge Before the Climax',
      lines: [
        { say: `Every earlier choice echoes into this exact confrontation.` },
        { who: second?.id, say: `We came way too far to fold now — finish this cleanly!` },
        { who: lead?.id, say: `Fine then... let's see who stands last.` },
      ],
      opts: [
        `Launch a full counterplay for the true breakthrough`,
        `Flip the whole room with sharp wit and nerve`,
      ],
    },
    {
      name: 'Final Verdict: All Eyes on You',
      lines: [
        { say: `Pulse and spotlight converge on the final turning point of "${story.title}".` },
        { who: lead?.id, say: `Your last answer settles every debt and every ending.` },
      ],
      opts: [
        `Step forward decisively and claim your ending`,
        `Reach for the hidden route buried beneath the story`,
      ],
    },
    {
      name: 'Afterglow of the Turning Point',
      lines: [
        { say: `The dust settles and every card sits face-up between you.` },
        { who: second?.id, say: `How this goes down in history comes down to your final line!` },
      ],
      opts: [`Close the arc on an unforgettable note`, `Leave them with a smirk nobody forgets`],
    },
  ]

  const templates = isTh ? stagesTh : stagesEn
  const needed = Math.max(0, TARGET_SCENES - story.scenes.length)
  // Insert rich escalation scenes right BEFORE the original climax scene so the story flows smoothly
  const climaxIdx = Math.max(1, story.scenes.length - 1)
  const originalClimax = story.scenes[climaxIdx]
  const prevScene = story.scenes[climaxIdx - 1]
  if (!originalClimax || !prevScene) return

  const newScenes: typeof story.scenes = []
  const newIds: string[] = []
  for (let i = 0; i < needed; i++) {
    const tpl = templates[i % templates.length]
    if (!tpl) continue
    const nid = uniqueId(`arc-${i + 1}`, sceneIds)
    newIds.push(nid)
    const nextTarget = i === needed - 1 ? originalClimax.id : `__NEXT_${i + 1}__`
    // Make every choice label 100% globally unique by tagging with short story code
    const tag = story.title.slice(0, 12).trim()
    newScenes.push({
      id: nid,
      name: tpl.name,
      backdrop: backdrops[(i + 1) % backdrops.length] ?? originalClimax.backdrop,
      lines: tpl.lines.map((l) => ({
        say: l.say,
        ...(l.who && story.cast.some((c) => c.id === l.who) ? { who: l.who } : {}),
      })),
      after: {
        kind: 'ask',
        prompt: isTh ? `${tpl.name} — คุณจะเลือกทางไหน?` : `${tpl.name} — what is your move?`,
        options: tpl.opts.map((label, oi) => ({
          id: `opt-${i + 1}-${oi + 1}`,
          label: `${label} (${tag})`.slice(0, 95),
          next: nextTarget,
          change: { [meterId]: oi === 0 ? 1 : 0 },
        })),
      },
    })
  }

  // Resolve sequential placeholder targets cleanly
  for (let i = 0; i < newScenes.length - 1; i++) {
    const sc = newScenes[i]
    const nxt = newIds[i + 1]
    if (sc?.after.kind === 'ask' && nxt) {
      for (const opt of sc.after.options) {
        if (opt.next === `__NEXT_${i + 1}__`) opt.next = nxt
      }
    }
  }

  // Wire previous scene's outgoing options into our first new arc scene (keeping non-ending links connected)
  const firstNew = newIds[0]
  if (firstNew) {
    const a = prevScene.after as Record<string, unknown>
    if (a.kind === 'ask' && Array.isArray(a.options)) {
      for (const opt of a.options as Array<{ next: string }>) {
        if (opt.next === originalClimax.id || opt.next === firstEnding) opt.next = firstNew
      }
    } else if (a.kind === 'input' && typeof a.onPass === 'string') {
      a.onPass = firstNew
    } else if (a.kind === 'input' && a.right && typeof a.right === 'object') {
      ;(a.right as { next: string }).next = firstNew
    } else if (a.kind === 'slider') {
      if (a.high && typeof a.high === 'object') (a.high as { next: string }).next = firstNew
      if (a.low && typeof a.low === 'object') (a.low as { next: string }).next = firstNew
      if (a.mid && typeof a.mid === 'object') (a.mid as { next: string }).next = firstNew
    } else if (a.kind === 'evidence' && a.right && typeof a.right === 'object') {
      ;(a.right as { next: string }).next = firstNew
    } else if (a.kind === 'minigame' && a.win && typeof a.win === 'object') {
      ;(a.win as { next: string }).next = firstNew
    }
  }

  story.scenes.splice(climaxIdx, 0, ...newScenes)
}

function enrichEndings(entry: UnchainedWorldEntry, locale: 'th' | 'en'): void {
  const story = entry.stories[locale]
  const isTh = locale === 'th'
  const lead = story.cast[0]
  if (story.endings.length >= 5) return
  const ids = new Set(story.endings.map((e) => e.id))
  const eid = uniqueId('end-secret-twist', ids)
  const shortTag = story.title.slice(0, 14).trim()
  story.endings.push({
    id: eid,
    title: isTh ? `ฉากจบลับ: หักมุมเหนือคาด · ${shortTag}` : `Secret Twist Ending · ${shortTag}`,
    text: isTh
      ? `คุณใช้เบาะแสและเครื่องมือในด่านเปิดโปงความลับที่แท้จริงของ${lead?.name ?? 'เรื่องราว'}จนทุกคนในฉากอึ้งไปทั้งห้อง — กลายเป็นตำนานบทใหม่ที่เล่าขานกันไม่จบ!`
      : `You combined every in-world tool and clue to reveal the true twist behind ${lead?.name ?? 'this world'}, turning the finale into an unforgettable legend.`,
    tone: 'secret',
    lines: [],
    when: { meters: [], picked: [] },
  })
}

let updatedCount = 0
for (const file of FILES) {
  const fullPath = path.join(UNCHAINED_DIR, file)
  const entries = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as UnchainedWorldEntry[]
  for (const entry of entries) {
    for (const locale of ['th', 'en'] as const) {
      attachStoryDevice(entry, locale)
      expandStoryScenes(entry, locale)
      enrichEndings(entry, locale)
      // Guarantee strict schema validity
      entry.stories[locale] = CreatedStory.parse(entry.stories[locale])
    }
    entry.minutes = Math.max(
      entry.minutes,
      entry.category === 'solo-deep' || entry.category === 'saga' ? 14 : 9,
    )
    updatedCount += 1
  }
  fs.writeFileSync(fullPath, `${JSON.stringify(entries, null, 2)}\n`)
  console.log(`Updated ${file} (${entries.length} games)`)
}
console.log(`Wave 3 Unchained Worlds upgrade complete: ${updatedCount}/36 games upgraded!`)
