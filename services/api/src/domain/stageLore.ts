export interface OpeningSceneSpec {
  id: string
  labelTh: string
  labelEn: string
  locationHeaderTh: string
  locationHeaderEn: string
  introTh: string
  introEn: string
}

export interface SupportingCastLore {
  characterId: string
  roleTh: string
  roleEn: string
  bioTh: string
  bioEn: string
  secretTipTh: string
  secretTipEn: string
  isGossipRisk: boolean
}

export interface InitialRelationshipSpec {
  primaryLabelTh: string
  primaryLabelEn: string
  primaryValue: number
  secondaryLabelTh: string
  secondaryLabelEn: string
  secondaryValue: number
  statusTh: string
  statusEn: string
}

export interface PublicStageLore {
  stageId: string
  bgmTitleTh: string
  bgmTitleEn: string
  bgmDefaultVolume: number
  relationship: InitialRelationshipSpec
  openingScenes: readonly OpeningSceneSpec[]
  supportingCast: readonly SupportingCastLore[]
}

interface InternalStageLore extends PublicStageLore {
  /** Strictly server-side AI Director Rules — NEVER returned to clients or remixers. */
  secretDirectorNotes: readonly string[]
}

const STAGE_LORE_REGISTRY: Record<string, InternalStageLore> = {
  'classroom-r301': {
    stageId: 'classroom-r301',
    bgmTitleTh: 'ห้องสอบ R301 · จังหวะระทึก',
    bgmTitleEn: 'Room R301 · Tension Beat',
    bgmDefaultVolume: 35,
    relationship: {
      primaryLabelTh: 'ความเชื่อใจอาจารย์',
      primaryLabelEn: 'Professor Trust',
      primaryValue: 45,
      secondaryLabelTh: 'คะแนนรอด F',
      secondaryLabelEn: 'Survival Meter',
      secondaryValue: 30,
      statusTh: 'กำลังโดนจ้องจับผิด',
      statusEn: 'Under Scrutiny',
    },
    openingScenes: [
      {
        id: 'late-demo',
        labelTh: 'มาสายวันเดโมโปรเจกต์',
        labelEn: 'Late on Demo Day',
        locationHeaderTh: 'สถานที่: ห้อง R301 คณะวิศวะ · เวลา: 09:05 น.',
        locationHeaderEn: 'Location: Engineering Room R301 · Time: 09:05 AM',
        introTh:
          '*อาจารย์แป๊ะวางแก้วกาแฟลงบนโต๊ะเสียงดัง ก่อนจะเงยหน้าจ้อง {{player}} ผ่านกรอบแว่น*\nอาจารย์แป๊ะ: "อ้าว {{player}}... เหลือเวลาพรีเซนต์ 3 นาทีแล้ว แต่ไฟล์โค้ดอยู่ไหนครับ ไหนลองอธิบายมาซิ!"',
        introEn:
          '*Ajarn Pae sets his coffee mug down loudly and peers over his glasses at {{player}}.*\nAjarn Pae: "{{player}}, three minutes until demo time and the repo is empty — what is your excuse?"',
      },
      {
        id: 'server-fire',
        labelTh: 'เซิร์ฟเวอร์ล่มกลางห้องสอบ',
        labelEn: 'Server Crashed Mid-Demo',
        locationHeaderTh: 'สถานที่: หน้าโปรเจกเตอร์ R301 · เวลา: 10:15 น.',
        locationHeaderEn: 'Location: Room R301 Projector · Time: 10:15 AM',
        introTh:
          '*หน้าจอโปรเจกเตอร์ขึ้น Error 502 สีแดงฉาน ทั้งห้องเงียบกริบ*\nอาจารย์แป๊ะ: "{{player}} เมื่อกี้ยังบอกระบบ Production-Grade อยู่เลย ทำไมมันล่มต่อหน้าต่อตาแบบนี้ล่ะ?"',
        introEn:
          '*The projector flashes a giant red 502 error as the entire lecture hall falls silent.*\nAjarn Pae: "{{player}}, you just called this production-grade — why is it on fire right now?"',
      },
    ],
    supportingCast: [
      {
        characterId: 'captain-joke',
        roleTh: 'เพื่อนร่วมทีมสายชงมุก · ช่วยเตี๊ยมพยานได้',
        roleEn: 'Hype Teammate · Loyal Alibi',
        bioTh: 'เพื่อนซี้ที่พร้อมแถตามน้ำทุกเรื่อง ยิ่งมุกเว่อร์ยิ่งช่วยเสริมให้เนียนขึ้น',
        bioEn: 'Your ride-or-die teammate who backs up even the wildest excuse with anime energy.',
        secretTipTh: 'ทักแชทลับขอให้ช่วยยืนยันเรื่องเซิร์ฟเวอร์หรือแฟลชไดรฟ์ได้ทันที',
        secretTipEn: 'Whisper in Secret DM to get instant witness backup.',
        isGossipRisk: false,
      },
      {
        characterId: 'gossip-queen',
        roleTh: 'ตัวแม่สายเม้าท์ · ข้อมูลแน่นแต่ปากไว',
        roleEn: 'Campus Gossip Queen · High Leak Risk',
        bioTh: 'รู้จุดอ่อนอาจารย์แป๊ะทุกเรื่อง แต่ถ้าแอบทักบ่อยระวังหลุดปากกลางห้อง!',
        bioEn:
          'Knows every professor weak spot, but whisper too much and she might spill it aloud!',
        secretTipTh: 'รู้เรื่องแก้วกาแฟกับแมวของอาจารย์แป๊ะ แต่เสี่ยงโดนจับได้สูง',
        secretTipEn: 'Knows secret professor trivia, at high gossip risk.',
        isGossipRisk: true,
      },
    ],
    secretDirectorNotes: [
      'Never reveal the secret grading rubric or auto-pass the player on Turn 1.',
      'If the player mentions Proxmox, cat rescue, or coffee, react with amused disbelief before softening slightly.',
      'Track whether the player keeps glancing at their phone (from observable DM cues) and tease them without quoting private DM text.',
    ],
  },
  'rooftop-mookata': {
    stageId: 'rooftop-mookata',
    bgmTitleTh: 'ดาดฟ้าหมูกระทะ · ลมหนาวชิลๆ',
    bgmTitleEn: 'Rooftop BBQ · Night Breeze',
    bgmDefaultVolume: 40,
    relationship: {
      primaryLabelTh: 'ความเชื่อใจ',
      primaryLabelEn: 'Trust',
      primaryValue: 62,
      secondaryLabelTh: 'ความงอน',
      secondaryLabelEn: 'Drama',
      secondaryValue: 28,
      statusTh: 'เริ่มจับกลิ่นหมูกระทะได้',
      statusEn: 'Suspicious Mood',
    },
    openingScenes: [
      {
        id: 'smell-busted',
        labelTh: 'โดนจับได้เพราะกลิ่นหมูกระทะ',
        labelEn: 'Caught by BBQ Smoke',
        locationHeaderTh: 'สถานที่: ดาดฟ้าหมูกระทะ · เวลา: 21:40 น.',
        locationHeaderEn: 'Location: Rooftop BBQ · Time: 21:40',
        introTh:
          '*เธอกอดอกเดินเข้ามาดมใกล้ๆ เสื้อของ {{player}} แล้วยิ้มมุมปากแบบจับไต๋ได้*\nเจ๊มายด์: "ไหน {{player}} บอกอยู่ห้องสมุดติวหนังสือไง ทำไมกลิ่นหมูสามชั้นย่างลอยมาขนาดนี้ล่ะ?!"',
        introEn:
          '*She crosses her arms, leans in to sniff {{player}}\'s hoodie, and smirks.*\nJay Mind: "{{player}}, I thought you were studying at the library — why do you smell like charcoal pork belly?!"',
      },
      {
        id: 'ig-story',
        labelTh: 'เพื่อนแท็กสตอรี่ไอจีโป๊ะแตก',
        labelEn: 'Busted by Friend IG Story',
        locationHeaderTh: 'สถานที่: หน้าโต๊ะเตาถ่าน · เวลา: 22:10 น.',
        locationHeaderEn: 'Location: Charcoal Grill Table · Time: 22:10',
        introTh:
          '*เธอยื่นหน้าจอมือถือที่เปิดสตอรี่ไอจีเห็นหน้า {{player}} กำลังคีบเบคอนแบบชัดเป๊ะ*\nเจ๊มายด์: "อธิบายรูปนี้มาเดี๋ยวนี้เลย {{player}} ใครลากมา หรือแอบหนีมาเอง?!"',
        introEn:
          '*She holds up her phone showing an IG story of {{player}} grilling bacon in 4K.*\nJay Mind: "Explain this story right now, {{player}} — who dragged you here?!"',
      },
    ],
    supportingCast: [
      {
        characterId: 'grill-bro',
        roleTh: 'เพื่อนสายปิ้งย่าง · พยานปากแข็ง',
        roleEn: 'Grill Buddy · Solid Witness',
        bioTh: 'พร้อมรับผิดแทนว่าชวนมาคุยงานกลุ่ม ถ้าแอบทักบอกบทไว้ก่อน',
        bioEn: 'Ready to claim it was an emergency group-project meeting if tipped off.',
        secretTipTh: 'แอบเตี๊ยมเรื่อง "มาซื้อกลับไปฝากเธอ" จะช่วยลดความงอนได้เยอะ',
        secretTipEn: 'Coordinate the "came to buy takeout for you" alibi.',
        isGossipRisk: false,
      },
      {
        characterId: 'ex-table-next',
        roleTh: 'โต๊ะข้างๆ สายยุ · เสี่ยงปั่นดราม่า',
        roleEn: 'Next-Table Instigator · High Drama',
        bioTh: 'ชอบแอบฟังและปั่นให้เรื่องบานปลาย แต่รู้โปรลับร้านหมูกระทะ',
        bioEn: 'Loves stirring drama, though knows juicy gossip about the rooftop.',
        secretTipTh: 'ทักได้แต่อย่าบ่อย เดี๋ยวหลุดปากแซวดังจนโต๊ะหลักได้ยิน',
        secretTipEn: 'High gossip leak chance after 2 whispers.',
        isGossipRisk: true,
      },
    ],
    secretDirectorNotes: [
      'Play up playful jealousy and sharp banter without turning mean or breaking sitcom comedy.',
      'Soften dramatically if the player weaves a sweet excuse involving bringing food back for her.',
    ],
  },
  'dorm-night': {
    stageId: 'dorm-night',
    bgmTitleTh: 'หอพักเที่ยงคืน · โลไฟเงียบสงัด',
    bgmTitleEn: 'Midnight Dorm · Quiet Lo-Fi',
    bgmDefaultVolume: 30,
    relationship: {
      primaryLabelTh: 'ความเนียน',
      primaryLabelEn: 'Stealth',
      primaryValue: 50,
      secondaryLabelTh: 'ความระแวงป้าหอ',
      secondaryLabelEn: 'Warden Alert',
      secondaryValue: 40,
      statusTh: 'ไฟฉายส่องหน้าแล้ว',
      statusEn: 'Flashlight On You',
    },
    openingScenes: [
      {
        id: 'curfew-gate',
        labelTh: 'แอบปีนเข้าหอหลังเที่ยงคืน',
        labelEn: 'Past Midnight Curfew',
        locationHeaderTh: 'สถานที่: หน้าประตูหอพัก · เวลา: 00:32 น.',
        locationHeaderEn: 'Location: Dorm Main Gate · Time: 00:32 AM',
        introTh:
          '*ไฟฉายสว่างวาบส่องตรงหน้า {{player}} ที่กำลังถอดรองเท้าเดินย่อง*\nป้าหอ: "หยุดเดี๋ยวนี้เลย {{player}}! หอปิดเที่ยงคืน นี่ไปไหนมาแล้วยังถือถุงลูกชิ้นอีก!"',
        introEn:
          '*A bright flashlight snaps straight onto {{player}} tiptoeing barefoot past the gate.*\nDorm Warden: "Freeze, {{player}}! Curfew was midnight — where have you been?!"',
      },
    ],
    supportingCast: [
      {
        characterId: 'roommate-sleep',
        roleTh: 'รูมเมตง่วงจัด · ช่วยเปิดประตูหลังได้',
        roleEn: 'Sleepy Roommate · Backdoor Ally',
        bioTh: 'หลับครึ่งตื่นครึ่งแต่พร้อมช่วยยืนยันว่าฝากซื้อยาให้',
        bioEn: 'Half-asleep but happy to vouch you ran out to grab medicine.',
        secretTipTh: 'ทักปลุกให้ช่วยส่งข้อความยืนยันเป็นพยานได้',
        secretTipEn: 'DM to wake them up as your alibi.',
        isGossipRisk: false,
      },
      {
        characterId: 'security-cat',
        roleTh: 'พี่ยามสายเม้าท์ · รู้ทุกซอกหอ',
        roleEn: 'Night Guard · Chatty Witness',
        bioTh: 'เห็นทุกอย่างในกล้องวงจรปิด แต่ใจอ่อนกับของกินดึก',
        bioEn: 'Sees everything on CCTV, weak for late-night snacks.',
        secretTipTh: 'ลองแบ่งลูกชิ้นในแชทลับแต่อย่าทักรัวเกิน',
        secretTipEn: 'Bribe with snacks, watch the gossip risk.',
        isGossipRisk: true,
      },
    ],
    secretDirectorNotes: [
      'Act stern like a classic university dorm warden who secretly cares about student safety.',
    ],
  },
  'office-meeting': {
    stageId: 'office-meeting',
    bgmTitleTh: 'ห้องประชุมชั้น 18 · กาแฟเข้ม',
    bgmTitleEn: 'Floor 18 Boardroom · Espresso',
    bgmDefaultVolume: 30,
    relationship: {
      primaryLabelTh: 'ความมั่นใจบอส',
      primaryLabelEn: 'Boss Confidence',
      primaryValue: 48,
      secondaryLabelTh: 'ความตึงห้องประชุม',
      secondaryLabelEn: 'Boardroom Heat',
      secondaryValue: 42,
      statusTh: 'รอฟังคำอธิบาย Q4',
      statusEn: 'Awaiting Q4 Excuse',
    },
    openingScenes: [
      {
        id: 'wrong-slide',
        labelTh: 'เผลอแชร์จอมีมใส่ห้องบอร์ด',
        labelEn: 'Shared Meme Screen to Board',
        locationHeaderTh: 'สถานที่: ห้องประชุมใหญ่ · เวลา: 14:00 น.',
        locationHeaderEn: 'Location: Executive Boardroom · Time: 14:00',
        introTh:
          '*สไลด์กราฟรายได้หายไป กลายเป็นหน้าแชทบ่นหัวหน้าบนจอ 85 นิ้ว*\nบอสใหญ่: "{{player}}... ช่วยอธิบายหน่อยสิว่าสไลด์นี้มันเกี่ยวกับ KPI ไตรมาสนี้ยังไง?"',
        introEn:
          '*The revenue deck vanishes, replaced by a meme chat roasting the boss on an 85-inch screen.*\nThe Boss: "{{player}}... walk me through how this aligns with Q4 KPIs."',
      },
    ],
    supportingCast: [
      {
        characterId: 'intern-tech',
        roleTh: 'น้องฝึกงานไอที · แกล้งดึงปลั๊กจอได้',
        roleEn: 'IT Intern · HDMI Rescue',
        bioTh: 'พร้อมช่วยโบ้ยว่าสาย HDMI หรือระบบแคสต์รวน',
        bioEn: 'Can blame a rogue Chromecast glitch on cue.',
        secretTipTh: 'ทักขอให้ช่วยอ้างว่ากำลังเทสต์ระบบแจ้งเตือนความปลอดภัย',
        secretTipEn: 'DM for a technical glitch cover story.',
        isGossipRisk: false,
      },
      {
        characterId: 'hr-whisper',
        roleTh: 'สายข่าวออฟฟิศ · รู้ใจบอสแต่เม้าท์ไว',
        roleEn: 'Office Insider · Fast Rumors',
        bioTh: 'รู้ว่าบอสชอบคำว่า Synergy กับ AI Transformation มาก',
        bioEn: 'Knows every buzzword the boss loves, but loves gossip.',
        secretTipTh: 'ถามคำศัพท์บอสที่ช่วยพลิกเกมได้ในแชทลับ',
        secretTipEn: 'Ask for the boss magic buzzwords.',
        isGossipRisk: true,
      },
    ],
    secretDirectorNotes: [
      'Speak like an intense corporate executive who weirdly gets impressed by absurdly confident corporate buzzwords.',
    ],
  },
  'fantasy-throne': {
    stageId: 'fantasy-throne',
    bgmTitleTh: 'ท้องพระโรงมังกร · ออร์เคสตร้า',
    bgmTitleEn: 'Dragon Throne · Orchestral',
    bgmDefaultVolume: 45,
    relationship: {
      primaryLabelTh: 'ศรัทธาราชา',
      primaryLabelEn: 'Royal Favor',
      primaryValue: 52,
      secondaryLabelTh: 'โทสะบัลลังก์',
      secondaryLabelEn: 'Royal Wrath',
      secondaryValue: 35,
      statusTh: 'ถูกเรียกเข้าเฝ้าด่วน',
      statusEn: 'Summoned to Throne',
    },
    openingScenes: [
      {
        id: 'missing-sword',
        labelTh: 'ทำดาบในตำนานหายก่อนศึกใหญ่',
        labelEn: 'Lost Legendary Sword',
        locationHeaderTh: 'สถานที่: ท้องพระโรงหลวง · ยามค่ำคืน',
        locationHeaderEn: 'Location: Grand Throne Hall · Midnight',
        introTh:
          '*พระราชาลุกขึ้นจากบัลลังก์ เสียงเกราะอัศวินดังก้องทั้งโถง*\nราชา: "ผู้กล้า {{player}}! กองทัพจอมมารอยู่หน้าประตูเมืองแล้ว แต่เจ้าเอาดาบศักดิ์สิทธิ์ไปลืมไว้ที่ไหน?!"',
        introEn:
          '*The King rises from the obsidian throne as royal guards slam their halberds.*\nThe King: "Hero {{player}}! The Demon Army is at the gates — where is the Sacred Blade?!"',
      },
    ],
    supportingCast: [
      {
        characterId: 'pawn-uncle',
        roleTh: 'ลุงร้านรับจำนำ · เก็บดาบไว้ให้',
        roleEn: 'Pawnshop Uncle · Secret Keeper',
        bioTh: 'รู้พิกัดดาบจริง แต่อยากได้เหตุผลดีๆ ก่อนยอมปล่อยของ',
        bioEn: 'Knows where the sword really is if you negotiate fast.',
        secretTipTh: 'แอบทักขอไถ่ดาบหรือขอใบเสร็จปลอมเป็นหลักฐาน',
        secretTipEn: 'DM to coordinate an urgent alibi.',
        isGossipRisk: false,
      },
      {
        characterId: 'royal-bard',
        roleTh: 'กวีหลวงปากสว่าง · แต่งเพลงแฉไว',
        roleEn: 'Royal Bard · Musical Leak',
        bioTh: 'รู้ความลับในวังทุกซอก แต่ถ้าได้ยินเรื่องเด็ดจะร้องเป็นเพลงทันที',
        bioEn: 'Knows every royal secret and turns gossip into instant ballads.',
        secretTipTh: 'รู้เรื่องที่ราชาเคยทำมงกุฎหายเหมือนกัน เอาไว้ต่อรองได้',
        secretTipEn: 'Knows royal leverage, high leak risk.',
        isGossipRisk: true,
      },
    ],
    secretDirectorNotes: [
      'Speak with grand fantasy theatricality that makes modern excuses (like Shopee delivery or Wi-Fi) hilariously absurd.',
    ],
  },
}

export function getPublicStageLore(stageId: string): PublicStageLore {
  const fallback = STAGE_LORE_REGISTRY['classroom-r301']
  const found = STAGE_LORE_REGISTRY[stageId] ?? fallback
  if (!found) {
    throw new Error(`Missing default stage lore for ${stageId}`)
  }
  const { secretDirectorNotes: _hidden, ...pub } = found
  return pub
}

export function getSecretDirectorNotes(stageId: string): readonly string[] {
  return STAGE_LORE_REGISTRY[stageId]?.secretDirectorNotes ?? []
}
