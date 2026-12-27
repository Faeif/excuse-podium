import { CreatedStory, FINISH, LIE, type Locale } from '@ep/contracts'
import { loadScenarios } from './index.ts'

const COPY = {
  th: {
    meter: 'ความน่าเชื่อถือ',
    scene1: 'เปิดฉากจับโป๊ะ',
    scene2: 'หลักฐานชิ้นแรก',
    scene3: 'คำชี้ขาดรอบสุดท้าย',
    clue1: 'ถุงหลักฐาน',
    clue2: 'มือถือพยาน',
    oldAsk: 'เมื่อกี้ก่อนมาถึงที่นี่ คุณอ้างกับทุกคนว่าไปทำอะไรมา?',
    oldIdeas: ['ช่วยแมวข้ามถนนครับ', 'ไปส่งงานที่คณะครับ', 'รถติดหนักมากครับ'],
    prompt1: 'คุณจะแก้ตัวยังไงให้ทุกคนเชื่อ?',
    prompt2: 'เจอหลักฐานนี้เข้าไป คุณจะแถต่อยังไง?',
    prompt3: 'โอกาสสุดท้ายแล้ว — พูดปิดเกมให้รอด!',
    optBold: 'ยืนยันหน้าตายพร้อมยกเหตุผลสุดล้ำ',
    optDodge: 'โยนความผิดให้ดวงและสถานการณ์เฉพาะหน้า',
    optAdmit: 'ยอมรับครึ่งหนึ่งแล้วปั่นมุกกลบเกลื่อน',
    optFlip: 'สวนกลับด้วยทฤษฎีสมคบคิดสุดปั่น',
    believed1: 'เอ๊ะ… ฟังดูมีเหตุผลแฮะ เดี๋ยวขอดูหลักฐานอีกชิ้นก่อน',
    doubted1: 'เดี๋ยวก่อนนะ! ข้ออ้างนี้มันพิรุธตั้งแต่คำแรกแล้ว!',
    believed2: 'โอ้โห แถได้เนียนจนเกือบเชื่อเลยนะเนี่ย!',
    doubted2: 'ไม่เนียนเลย! ยิ่งพูดยิ่งมัดตัวเองชัดๆ!',
    winTitle: 'รอดตัวหวุดหวิด!',
    winText: 'ทุกคนในห้องยอมยกธงขาวให้สกิลการเอาตัวรอดระดับตำนานของคุณ',
    loseTitle: 'โป๊ะแตกกลางเวที!',
    loseText: 'หลักฐานมัดตัวแน่นทุกมุม คราวหน้าต้องซ้อมข้ออ้างให้เนียนกว่านี้!',
    lieLine: `ไหนตอนแรกคุณอ้างว่า "${LIE}" ไง! แล้วเรื่องนี้จะอธิบายยังไง?`,
    twistIntro: (twist: string) => `เดี๋ยวก่อน! มีหลักฐานโผล่ขึ้นมาใหม่: ${twist}`,
    finalIntro: (sit: string) => `ยังไม่จบ! เรื่องใหม่มาซ้ำอีก: ${sit}`,
  },
  en: {
    meter: 'Credibility',
    scene1: 'Caught Red-Handed',
    scene2: 'Exhibit A Hits the Table',
    scene3: 'Final Cross-Examination',
    clue1: 'Evidence Bag',
    clue2: 'Witness Phone',
    oldAsk: 'Before you walked in here, what was your original alibi?',
    oldIdeas: ['Helping a stray cat', 'Stuck in wild traffic', 'Helping a friend move'],
    prompt1: 'How do you talk your way out of this?',
    prompt2: 'That proof just landed on the table — what now?',
    prompt3: 'Last chance — deliver a closing excuse that saves you!',
    optBold: 'Double down with a bold, wildly specific story',
    optDodge: 'Blame cosmic bad luck and a freak coincidence',
    optAdmit: 'Confess half of it and spin a joke to distract them',
    optFlip: 'Counter-accuse with an outrageous conspiracy theory',
    believed1: 'Wait... that actually sounds weirdly plausible. Still checking the proof.',
    doubted1: 'Hold on! That excuse had red flags from the very first word!',
    believed2: 'Incredible — you spun that so smoothly the room almost bought it!',
    doubted2: 'Not buying a single word! You just dug the hole twice as deep!',
    winTitle: 'Smooth Escape!',
    winText: 'Somehow you talked your way past every judge and walked out smiling.',
    loseTitle: 'Caught Red-Handed!',
    loseText: 'The receipts crushed your alibi. Better rehearse a sharper lie next round!',
    lieLine: `Wait — earlier you claimed "${LIE}"! How does that match this?!`,
    twistIntro: (twist: string) => `Hold everything! Fresh evidence just dropped: ${twist}`,
    finalIntro: (sit: string) => `And it gets worse — explain this too: ${sit}`,
  },
} as const

const SECOND_BACKDROP: Record<string, string> = {
  'interrogation-sync': 'backdrop.police-station',
  'live-talkshow': 'backdrop.talk-show-set',
  'startup-scam-pitch': 'backdrop.company-meeting-room',
  'wedding-disaster': 'backdrop.hotel-lobby',
  'haunted-temple-3am': 'backdrop.temple-courtyard',
  'parents-curfew-2am': 'backdrop.thai-wooden-house',
}

/** Builds a playable & remixable CreatedStory from an official party stage when no standalone novel exists. */
export function getStageStory(id: string, locale: Locale): CreatedStory | null {
  const stage = loadScenarios().stages.find(({ spec }) => spec.id === id)
  const content = stage?.content[locale]
  if (!stage || !content) return null
  const c = COPY[locale]
  const [lead, second, third] = stage.spec.cast
  if (!lead || !second || !third) return null
  const sits = stage.spec.situations.map((sid) => content.situations[sid] ?? content.tagline)
  const twists = content.twists ?? []
  const t1 = twists[0]?.text ?? sits[1] ?? content.tagline
  const t2 = twists[1]?.text ?? sits[2] ?? content.tagline
  const secondBackdrop = SECOND_BACKDROP[id] ?? stage.spec.backdrop

  return CreatedStory.parse({
    locale,
    title: content.title,
    tagline: content.tagline,
    synopsis: sits[0] ?? content.tagline,
    mood: 'laugh',
    cast: stage.spec.cast.map((member) => ({
      id: member.id,
      name: content.cast[member.id]?.name ?? member.id,
      portrait: member.asset,
      about: content.cast[member.id]?.criterion ?? content.tagline,
      ...(locale === 'th' && stage.personas[member.id]?.secret
        ? { secret: stage.personas[member.id]?.secret }
        : {}),
    })),
    meters: [{ id: 'trust', label: c.meter, start: 0, goal: 5 }],
    oldLies: [
      {
        id: 'opening-alibi',
        who: lead.id,
        ask: c.oldAsk,
        ideas: [...c.oldIdeas],
        by: 'phone',
      },
    ],
    scenes: [
      {
        id: 'scene-1',
        name: c.scene1,
        backdrop: stage.spec.backdrop,
        things: [
          {
            id: 'evidence-1',
            asset: 'prop.evidence-bag',
            name: c.clue1,
            x: 80,
            y: 92,
            size: 10,
            note: t1,
          },
        ],
        lines: [
          { say: content.tagline },
          { who: lead.id, pose: 'shocked-rage', say: sits[0] ?? content.tagline },
          { who: second.id, pose: 'roast-laugh', say: c.twistIntro(t1) },
        ],
        after: {
          kind: 'ask',
          prompt: c.prompt1,
          options: [
            {
              id: 's1-bold',
              label: c.optBold,
              change: { trust: 2 },
              reply: { who: lead.id, pose: 'neutral', say: c.believed1 },
              next: 'scene-2',
            },
            {
              id: 's1-dodge',
              label: c.optDodge,
              change: { trust: -2 },
              reply: { who: second.id, pose: 'facepalm-done', say: c.doubted1 },
              next: 'scene-2',
            },
          ],
          say: {
            to: lead.id,
            believed: {
              change: { trust: 2 },
              reply: { who: lead.id, pose: 'neutral', say: c.believed1 },
              next: 'scene-2',
            },
            doubted: {
              change: { trust: -2 },
              reply: { who: lead.id, pose: 'shocked-rage', say: c.doubted1 },
              next: 'scene-2',
            },
          },
        },
      },
      {
        id: 'scene-2',
        name: c.scene2,
        backdrop: secondBackdrop,
        things: [
          {
            id: 'evidence-2',
            asset: 'prop.phone-cracked',
            name: c.clue2,
            x: 20,
            y: 92,
            size: 8,
            note: t2,
          },
        ],
        lines: [
          { say: c.twistIntro(t1) },
          { who: third.id, pose: 'roast-laugh', say: c.lieLine },
          { who: lead.id, pose: 'facepalm-done', say: sits[1] ?? content.tagline },
        ],
        after: {
          kind: 'ask',
          prompt: c.prompt2,
          options: [
            {
              id: 's2-admit',
              label: c.optAdmit,
              change: { trust: 2 },
              reply: { who: third.id, pose: 'roast-laugh', say: c.believed2 },
              next: 'scene-3',
            },
            {
              id: 's2-flip',
              label: c.optFlip,
              change: { trust: -2 },
              reply: { who: lead.id, pose: 'shocked-rage', say: c.doubted2 },
              next: 'scene-3',
            },
          ],
          say: {
            to: second.id,
            believed: {
              change: { trust: 2 },
              reply: { who: second.id, pose: 'roast-laugh', say: c.believed2 },
              next: 'scene-3',
            },
            doubted: {
              change: { trust: -2 },
              reply: { who: second.id, pose: 'facepalm-done', say: c.doubted2 },
              next: 'scene-3',
            },
          },
        },
      },
      {
        id: 'scene-3',
        name: c.scene3,
        backdrop: stage.spec.backdrop,
        lines: [
          { say: c.finalIntro(sits[2] ?? sits[0] ?? content.tagline) },
          { who: lead.id, pose: 'shocked-rage', say: c.twistIntro(t2) },
        ],
        after: {
          kind: 'ask',
          prompt: c.prompt3,
          options: [
            {
              id: 's3-bold',
              label: c.optBold,
              change: { trust: 2 },
              reply: { who: lead.id, pose: 'roast-laugh', say: c.believed2 },
              next: FINISH,
            },
            {
              id: 's3-dodge',
              label: c.optDodge,
              change: { trust: -2 },
              reply: { who: third.id, pose: 'facepalm-done', say: c.doubted2 },
              next: FINISH,
            },
          ],
          say: {
            to: lead.id,
            believed: {
              change: { trust: 2 },
              reply: { who: lead.id, pose: 'roast-laugh', say: c.believed2 },
              next: FINISH,
            },
            doubted: {
              change: { trust: -2 },
              reply: { who: lead.id, pose: 'shocked-rage', say: c.doubted2 },
              next: FINISH,
            },
          },
        },
      },
    ],
    endings: [
      {
        id: 'smooth-escape',
        title: c.winTitle,
        text: c.winText,
        tone: 'good',
        when: { meters: [{ id: 'trust', min: 3 }], picked: [] },
        lines: [{ who: lead.id, pose: 'roast-laugh', say: c.believed2 }],
      },
      {
        id: 'caught-out',
        title: c.loseTitle,
        text: c.loseText,
        tone: 'bad',
        lines: [{ who: lead.id, pose: 'facepalm-done', say: c.doubted2 }],
      },
    ],
    words: {
      must: content.words.must.slice(0, 6),
      banned: content.words.banned.slice(0, 6),
    },
    rules: { judge: 'ai', rounds: 3, strictness: 'normal' },
    remix: true,
  })
}
