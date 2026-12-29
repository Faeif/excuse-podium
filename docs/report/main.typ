#set document(
  title: "รายงานโครงงานรายวิชา 240-229 Software Defined Architecture: Excuse Podium V3",
  author: "กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส (6810110498, 6810110275, 6810110318)",
)

#let thai_letters = ("ก", "ข", "ค", "ง", "จ", "ฉ")
#let thai_page_num(..nums) = {
  let p = nums.pos().first()
  thai_letters.at(p - 1, default: str(p))
}

#set page(
  paper: "a4",
  margin: (top: 2.54cm, bottom: 2.54cm, left: 3.81cm, right: 2.54cm),
  numbering: thai_page_num,
  footer: none,
  header: context {
    align(right)[
      #text(font: "TH SarabunPSK", size: 15pt, fill: rgb("#111827"))[#counter(page).display()]
    ]
  },
)

#set text(
  font: "TH SarabunPSK",
  size: 16pt,
  fill: rgb("#111827"),
  lang: "th",
)

#show regex("Cloud Run|Proxmox|Tailscale|Terraform|Upstash|LiveKit|Soniox|OpenRouter|PostgreSQL|Redis|gVisor|Better Auth|MediaRecorder|Playwright|Vitest|Pytest|Docker|Webhook|Stripe|Neon|Hono"): it => box(it)
#show math.equation: set text(size: 11.2pt, weight: "regular")
#show list: set par(justify: false)

#set par(
  justify: true,
  leading: 0.55em,
  spacing: 0.54em,
  first-line-indent: (amount: 1.5cm, all: true),
)

#set heading(numbering: "1.1")

#show heading.where(level: 1): it => {
  pagebreak(weak: true)
  v(0.2cm)
  align(center)[
    #set par(first-line-indent: 0pt, justify: false, leading: 0.55em)
    #if it.numbering != none {
      let nums = counter(heading).at(it.location())
      text(size: 19.5pt, weight: "bold")[บทที่ #nums.first()]
      linebreak()
    }
    #text(size: 18pt, weight: "bold")[#it.body]
  ]
  v(0.32cm)
}

#show heading.where(level: 2): it => block(above: 0.8em, below: 0.3em, sticky: true)[
  #set par(first-line-indent: 0pt, justify: false)
  #text(size: 16pt, weight: "bold")[#it]
]

#show figure: it => {
  set par(first-line-indent: 0pt, justify: false)
  it
}

#show figure.caption: it => [
  #v(3pt)
  #set par(first-line-indent: 0pt, justify: false)
  #text(size: 14pt, fill: rgb("#1f2937"))[#it]
]

#let term(body) = box(text(font: "TH SarabunPSK", size: 15.5pt, weight: "bold", fill: rgb("#0f172a"))[#body])

#let callout(title, body, accent: rgb("#334155"), bg: rgb("#f8fafc")) = block(
  width: 100%,
  fill: bg,
  stroke: (left: 2.5pt + accent, top: 0.4pt + rgb("#cbd5e1"), right: 0.4pt + rgb("#cbd5e1"), bottom: 0.4pt + rgb("#cbd5e1")),
  inset: (x: 10pt, y: 6.5pt),
  breakable: false,
)[
  #set par(first-line-indent: 0pt, justify: true, leading: 0.5em)
  #text(size: 15pt, weight: "bold", fill: accent)[#title] \
  #text(size: 15pt, fill: rgb("#1f2937"))[#body]
]

#let figbox(path, width: 100%) = box(
  stroke: 0.45pt + rgb("#d1d5db"),
  inset: 3pt,
  width: width,
  image(path, width: 100%)
)

#let booktable(columns: auto, align: left + horizon, ..args) = {
  set par(first-line-indent: 0pt, justify: false, leading: 0.44em)
  text(size: 14pt)[
    #table(
      columns: columns,
      align: align,
      stroke: (x, y) => (
        top: if y == 0 { 1.1pt + rgb("#111827") } else { none },
        bottom: if y == 0 { 0.7pt + rgb("#374151") } else { 0.35pt + rgb("#d1d5db") },
      ),
      fill: (x, y) => if y == 0 { rgb("#f3f4f6") } else { none },
      inset: 4.5pt,
      ..args
    )
  ]
}

// ==================== หน้าปก ====================
#page(header: none, margin: (top: 2.1cm, bottom: 2.2cm, left: 3.81cm, right: 2.54cm))[
  #set par(first-line-indent: 0pt, justify: false, leading: 0.55em)
  #align(center)[
    #image("assets/psu_emblem.svg", width: 2.1cm)
    #v(0.3cm)
    #text(size: 17pt, weight: "bold")[รายงานโครงงานสถาปัตยกรรมซอฟต์แวร์] \
    #text(size: 16pt, weight: "bold")[
      รายวิชา 240-229 ชุดวิชาวิศวกรสถาปัตยกรรมที่กำหนดโดยซอฟต์แวร์ \
      (Software Defined Architecture)
    ]
  ]

  #v(0.9cm)
  #line(length: 100%, stroke: 0.9pt + rgb("#111827"))
  #v(0.6cm)

  #align(center)[
    #text(size: 21pt, weight: "bold")[Excuse Podium V3]
    #v(0.2cm)
    #text(size: 17.5pt, weight: "bold")[
      การออกแบบสถาปัตยกรรมระบบเกมปาร์ตี้บทบาทสมมติด้วยปัญญาประดิษฐ์ \
      บนคลาวด์แบบผสมผสานและไปป์ไลน์ประมวลผลซ้อนทับความหน่วงต่ำ
    ]
    #v(0.15cm)
    #text(size: 15pt, fill: rgb("#374151"))[
      (Software Architecture for Real-Time Multiplayer AI Roleplay \
      on Hybrid Cloud with Overlapped Scoring Pipeline and Cost Controls)
    ]
  ]

  #v(0.6cm)
  #line(length: 100%, stroke: 0.9pt + rgb("#111827"))

  #v(0.95cm)
  #align(center)[
    #text(size: 16pt, weight: "bold")[จัดทำโดย กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส (ตอนเรียน 02)]
    #v(0.25cm)
    #box(width: 72%)[
      #booktable(
        columns: (2.2fr, 1.3fr),
        align: (left, center),
        [*ชื่อ - นามสกุล*], [*รหัสนักศึกษา*],
        [นายมูฮัมหมัดฟาอีฟ ยามา], [6810110498],
        [Manattee Vilairat], [6810110275],
        [Warit Phetkaeo], [6810110318],
      )
    ]
  ]

  #v(0.6cm)
  #align(center)[
    #text(size: 15.5pt, weight: "bold")[เสนอต่อคณาจารย์ผู้สอน] \
    #text(size: 15pt)[
      ผศ.ดร.พิชญา ตัณฑัยย์ #h(0.5cm) รศ.ดร.แสงสุรีย์ วสุพงศ์อัยยะ #h(0.5cm) ผศ.ดร.ปัญญยศ ฉายกาญจน์
    ]
  ]

  #v(1fr)
  #align(center)[
    #text(size: 16pt, weight: "bold")[
      ภาควิชาวิศวกรรมคอมพิวเตอร์ คณะวิศวกรรมศาสตร์ \
      มหาวิทยาลัยสงขลานครินทร์
    ] \
    #text(size: 15pt)[
      ปีการศึกษา 2569 (กำหนดนำเสนอวันที่ 5 มกราคม 2570 ณ ห้อง R301)
    ]
  ]
  #counter(page).update(0)
]

// ==================== บทคัดย่อ ====================
#set page(numbering: thai_page_num)

#[
  #set par(leading: 0.44em, spacing: 0.65em)
  #align(center)[
    #set par(first-line-indent: 0pt, justify: false)
    #text(size: 18pt, weight: "bold")[บทคัดย่อ]
  ]
  #v(0.08cm)

  รายงานฉบับนี้นำเสนอการออกแบบและประเมินผลสถาปัตยกรรมของ *Excuse Podium V3* ระบบเกมปาร์ตี้บทบาทสมมติด้วยปัญญาประดิษฐ์แบบเรียลไทม์สำหรับผู้เล่น 20 ถึง 30 คนในห้องเรียน (จอโปรเจกเตอร์ส่วนกลางประสานงานกับมือถือผู้เล่นผ่าน Server-Sent Events) ระบบถูกออกแบบเพื่อแก้ปัญหาเชิงวิศวกรรมหลัก 4 ประการ ได้แก่ ความหน่วงรอผลประมวลผลแบบจำลองภาษาและเสียงสังเคราะห์ ภาวะการแข่งขันของข้อมูลเมื่อผู้ชมส่งคำสั่งพร้อมกัน ความเสี่ยงจากการโจมตีแบบ Prompt Injection บนอินพุตสาธารณะ และต้นทุนโครงสร้างพื้นฐานคลาวด์

  สถาปัตยกรรมแบ่งภาระงานตามลักษณะการใช้งาน (Workload-Driven Placement) ได้แก่ ชั้นเอพีไอไร้สถานะบน Google Cloud Run ที่กระจายเหตุการณ์ SSE ผ่านตัวรับ Redis Pub/Sub ร่วม 1 ช่องต่ออินสแตนซ์ ชั้นสถานะและตัวจับเวลาแบบกระจายด้วย Redis Sorted Set ร่วมกับสคริปต์ Lua แบบอะตอมมิก และชั้นเวิร์กเกอร์ประมวลผลบน Proxmox VE / Cloud Run ที่แยกงานรอเครือข่าย (ThreadPoolExecutor เรียกตัวละคร AI 3 ตัวและสังเคราะห์เสียงพากย์ครบทั้ง 3 กรรมการขนานกัน) ออกจากงานคำนวณซีพียู (ProcessPoolExecutor ตรวจเงื่อนไขภาษาไทยและคำนวณคะแนน) เพื่อซ่อนเวลาประมวลผลประมาณ 3.9 วินาทีไว้ภายในช่วงเล่นเสียงย้อนหลัง 15 วินาทีจนไม่เกิดช่วงหยุดรอหลังจบคลิป พร้อมจัดเก็บแคชเสียงบน Cloud Storage เพื่อประหยัดค่าเสียงในโหมดเดี่ยว

  จากการทดลองเชื่อมต่อ Cloud Run กับฐานข้อมูลภายในผ่าน Tailscale Userspace Sidecar (ทดสอบ 20 ครั้งต่อเนื่องบนภูมิภาค asia-southeast1) พบข้อจำกัดของ gVisor Userspace Networking ที่ MTU 1360 ซึ่งทำให้คำสั่ง PostgreSQL ขนาดต่ำกว่า 200 ไบต์ผ่านครบ 20 ครั้ง (p95 เท่ากับ 83 ถึง 103 มิลลิวินาที) แต่คำสั่ง Redis INFO ขนาด 5,726 ไบต์ล้มเหลวทั้งหมด 0 จาก 20 ครั้ง ทีมจึงสลับชั้นข้อมูลของเอพีไอไปใช้บริการจัดการแบบไร้เซิร์ฟเวอร์ (Neon PostgreSQL 16 และ Upstash Redis Singapore) ผ่านตัวแปรสภาพแวดล้อมโดยไม่แก้ไขซอร์สโค้ด พร้อมคง Proxmox ไว้สำหรับเวิร์กเกอร์ที่เชื่อมต่อขาออกทางเดียว และติดตั้งระบบหยุดเครื่องเสมือนอัตโนมัติที่วงเงิน 1,000 บาท

  #v(0.18cm)
  #align(center)[
    #set par(first-line-indent: 0pt, justify: false)
    #text(size: 16.5pt, weight: "bold")[Abstract]
  ]
  #v(0.06cm)

  This report presents the architecture design and empirical evaluation of *Excuse Podium V3*, a real-time multiplayer AI roleplay party system built for classroom-scale sessions (20--30 mobile controllers synchronized to a central host projector via Server-Sent Events). The design addresses four engineering constraints: multi-second LLM and TTS response latency, concurrent write race conditions under crowd interaction, prompt injection over untrusted public inputs, and cloud operating cost control.

  Following workload-driven placement, the architecture separates a stateless edge API on Google Cloud Run (one shared Redis Pub/Sub subscriber per instance for SSE fan-out), atomic distributed state and deadline scheduling in Redis (Lua scripts and a Sorted Set ticker), and an outbound-only Python 3.12 worker on Proxmox VE / Cloud Run. Within the worker, I/O-bound 3-way parallel LLM and 3-way parallel TTS synthesis (ThreadPoolExecutor with GCS audio offload) are isolated from CPU-bound deterministic Thai scoring (ProcessPoolExecutor). Overlapping the 3.9-second scoring and all-cast voice pipeline inside the 15-second replay window eliminates perceptible post-replay waiting while giving every judge an expressive voice on stage. An empirical Cloud Run sidecar test (20 readiness probes) revealed gVisor MTU 1360 retransmission loss on 5,726-byte Redis bursts (0/20 passed vs. 20/20 on sub-200-byte Postgres probes), leading to an environment-configured failover to managed Neon and Upstash datastores with no code changes, alongside a 1,000-THB automated budget shutdown mechanism.
]

// ==================== สารบัญ ====================
#pagebreak()
#align(center)[
  #set par(first-line-indent: 0pt, justify: false)
  #text(size: 18pt, weight: "bold")[สารบัญ]
]
#v(0.15cm)
#block[
  #set par(first-line-indent: 0pt, justify: false, leading: 0.46em)
  #text(size: 14.5pt)[
    #outline(title: none, indent: 1.2em, depth: 2)
  ]
]

#pagebreak()
#align(center)[
  #set par(first-line-indent: 0pt, justify: false)
  #text(size: 16pt, weight: "bold")[สารบัญรูป]
]
#v(0.08cm)
#block[
  #set par(first-line-indent: 0pt, justify: false, leading: 0.44em)
  #text(size: 14pt)[
    #outline(title: none, target: figure.where(kind: image))
  ]
]

#v(0.4cm)
#align(center)[
  #set par(first-line-indent: 0pt, justify: false)
  #text(size: 16pt, weight: "bold")[สารบัญตาราง]
]
#v(0.08cm)
#block[
  #set par(first-line-indent: 0pt, justify: false, leading: 0.44em)
  #text(size: 14pt)[
    #outline(title: none, target: figure.where(kind: table))
  ]
]

// ==================== บทที่ 1 ====================
#pagebreak()
#set page(numbering: "1")
#counter(page).update(1)

= ภาพรวมระบบ ขอบเขต และข้อกำหนดเชิงวิศวกรรม

== ปัญหาเชิงวิศวกรรมและแนวคิดของระบบ

แอปพลิเคชันบทบาทสมมติด้วยแบบจำลองภาษาขนาดใหญ่ (Large Language Models: LLMs) ส่วนใหญ่มักออกแบบให้ผู้ใช้สื่อสารแบบหนึ่งต่อหนึ่งผ่านหน้าต่างข้อความ เมื่อนำรูปแบบดังกล่าวมาปรับใช้กับกิจกรรมกลุ่มขนาด 20 ถึง 30 คนในห้องเรียนจะพบข้อจำกัดเชิงระบบ 4 ประการ ได้แก่ (1) ความหน่วงสะสมจากการถอดเสียง เรียกแบบจำลองภาษาหลายตัวละครแบบเรียงลำดับ และสังเคราะห์เสียงพูดซึ่งใช้เวลา 8 ถึง 15 วินาทีต่อรอบ (2) ภาวะการแข่งขันของข้อมูล (Race Condition) เมื่อผู้ชมจำนวนมากส่งคำสั่งแย่งสิทธิ์การ์ดหรือลงคะแนนพร้อมกัน (3) ความเสี่ยงด้านความปลอดภัยจากอินพุตเสียงและข้อความสาธารณะที่อาจมีคำสั่งแฝง (Prompt Injection) หรือข้อความไม่เหมาะสม และ (4) ต้นทุนบริการฐานข้อมูลคลาวด์และเอพีไอเสียงที่ควบคุมได้ยาก

*Excuse Podium V3* แก้ปัญหาดังกล่าวด้วยสถาปัตยกรรมสองหน้าจอ (Dual-Screen Architecture) ที่ใช้เครื่องยนต์เกมชุดเดียวขับเคลื่อนทุกฉาก ประกอบด้วย 3 บทบาท ได้แก่
- *จอโฮสต์ส่วนกลาง (Host Projector ขนาด 1440 x 900 พิกเซล):* เป็นจุดแสดงผลหลักและแหล่งกำเนิดเสียงเพียงจุดเดียวในห้องเพื่อป้องกันเสียงสะท้อนจากมือถือหลายเครื่อง แสดงคิวอาร์โค้ดเข้าห้อง เล่นเสียงย้อนหลังของจำเลย พร้อมเสียงพากย์และกล่องคำพูดของคณะกรรมการ AI ครบทั้ง 3 ตัวละครแบบประสานจังหวะกับป้ายคะแนน
- *มือถือจำเลย (จำนวน 3 คนต่อรอบ):* เข้าร่วมด้วยรหัสห้อง 4 ตัวอักษรโดยไม่ต้องลงทะเบียนบัญชี รับโจทย์และเงื่อนไขการ์ดป่วน แล้วบันทึกเสียงแก้ตัว 15 วินาที (รองรับการพิมพ์ข้อความสำรองเมื่อไมโครโฟนไม่สามารถใช้งานได้)
- *มือถือลูกขุน (จำนวน 20 ถึง 30+ คน):* มีส่วนร่วมตลอดรอบการเล่นผ่านการส่งการ์ดป่วน (จำกัดโควตา 2 ใบต่อลูกขุน และไม่เกิน 2 ใบต่อจำเลย) การทายผล การส่งปฏิกิริยาสด และการลงคะแนนรอบตัดสิน

== ขอบเขตของระบบ (Goals และ Non-Goals)

เพื่อให้สถาปัตยกรรมสอดคล้องกับระยะเวลาพัฒนาและงบประมาณโครงงาน ทีมกำหนดขอบเขตอย่างชัดเจนดังนี้

*เป้าหมายหลักที่ดำเนินการ (Goals):*
- รองรับผู้เล่นในห้องเรียน 20 ถึง 30 คนพร้อมกันในโหมดปาร์ตี้ให้จบรอบภายในเวลาไม่เกิน 3 นาที และรองรับการทดสอบโหลดจำลอง 200 ผู้ใช้พร้อมกัน
- แยกตรรกะตัดสินเกม การจับเวลา และการตรวจเงื่อนไขการ์ดไว้ฝั่งเซิร์ฟเวอร์ทั้งหมด ไม่ให้แบบจำลองภาษาหรือฝั่งไคลเอนต์กำหนดผลแพ้ชนะได้เอง
- ออกแบบโครงสร้างพื้นฐานแบบ Infrastructure as Code พร้อมกลไกจำกัดงบประมาณอัตโนมัติไม่เกิน 1,000 บาท และนโยบายลบคลิปเสียงภายใน 24 ชั่วโมงตามหลักคุ้มครองข้อมูลส่วนบุคคล

*สิ่งที่อยู่นอกขอบเขตหลักในระยะเดโม (Non-Goals):*
- ไม่ทำระบบฐานข้อมูลหลายภูมิภาค (Multi-Region Active-Active) หรือการรับประกันความพร้อมระดับร้อยละ 99.99 เนื่องจากไม่คุ้มค่าต่อโครงสร้างงบประมาณโครงงาน
- ไม่เปิดให้ผู้ใช้ทั่วไปแก้ไข System Prompt ของแบบจำลองภาษาโดยอิสระ เพื่อป้องกันการละเมิดขอบเขตความปลอดภัยของตัวละคร
- ไม่เปิดใช้งานโหมดเสริมที่ต้องพึ่งพาทรัพยากรเพิ่มเติม (เช่น การสนทนาเสียงสองทางสดหรือการโคลนเสียง) ในรอบเดโมหลัก หากการทดสอบแบบครบวงจรยังไม่ผ่านเกณฑ์เสถียรภาพ โดยควบคุมผ่าน Feature Flags

== ข้อกำหนดเชิงปริมาณของระบบ (Quantitative Requirements)

#figure(
  booktable(
    columns: (1.55fr, 1.3fr, 2.15fr),
    align: (left, center, left),
    [*ตัวชี้วัดเชิงระบบ*], [*ค่าเป้าหมาย*], [*กลไกทางสถาปัตยกรรมที่รองรับ*],
    [ระยะเวลารอคำตัดสินหลังจบคลิป], [ไม่เกิดช่วงรอหน้าเวที], [ไปป์ไลน์ประมวลผลซ้อนทับภายในหน้าต่างเล่นเสียงย้อนหลัง 15 วินาที],
    [ความหน่วงตอบสนอง API ที่ 200 ผู้ใช้], [p95 $<$ 500 มิลลิวินาที], [Stateless Cloud Run ร่วมกับสคริปต์ Lua แบบ 1 รอบเครือข่าย],
    [ความถูกต้องของโควตาการ์ดและโหวต], [เกินโควตาร้อยละ 0], [Redis Atomic Lua Lock และ Idempotency Key ทุกคำขอเขียน],
    [ระยะเวลาเล่น 1 รอบ (3 จำเลย)], [$<=$ 3 นาที (เป้า 2:51)], [สังเคราะห์เสียงกรรมการทั้ง 3 ตัวขนานกันผ่าน ThreadPool ($<=$ 115 ตัวอักษร/ตัว)],
    [กรอบงบประมาณคลาวด์สูงสุด], [$<=$ 1,000 บาท], [การแบ่งระดับต้นทุน 4 ชั้น ร่วมกับระบบหยุด VM อัตโนมัติ],
    [อายุการจัดเก็บไฟล์เสียงผู้เล่น], [ลบอัตโนมัติใน 24 ชั่วโมง], [GCS Lifecycle Policy 1 วัน และปิดช่วง Soft Delete],
  ),
  caption: [ข้อกำหนดเชิงปริมาณและกลไกทางสถาปัตยกรรมของระบบ Excuse Podium V3],
) <tbl-req>

// ==================== บทที่ 2 ====================
= สถาปัตยกรรมระบบและการตัดสินใจออกแบบ

เพื่อให้เห็นภาพรวมทั้งระดับบริบทระบบ ระดับเอนจินซอฟต์แวร์ภายในคลังโค้ด และระดับโครงสร้างพื้นฐานคลาวด์โดยไม่ปะปนกัน รายงานฉบับนี้แบ่งมุมมองสถาปัตยกรรมตามมาตรฐาน *C4 Model* ออกเป็น 3 มุมมองไล่จากภาพใหญ่ลงรายละเอียด ได้แก่ ภาพรวมบริบทระบบ (C4 Level 1 System Context ดังแสดงใน @fig-context) มุมมองเอนจินซอฟต์แวร์ทั้งระบบ (C4 Level 2 Container View) และมุมมองการติดตั้งบนคลาวด์แบบผสมผสาน (C4 Deployment View)

#figure(
  figbox("../diagrams/arch-system-context.svg"),
  caption: [ภาพรวมบริบทระบบและขอบเขตการเชื่อมต่อของ Excuse Podium V3 (C4 Level 1 System Context)],
) <fig-context>

== โครงสร้างซอฟต์แวร์และเอนจินทั้งระบบ (Software & Engine Architecture)

ระบบใช้สถาปัตยกรรมแบบ *Thick Presentation Client ร่วมกับ Authoritative Server* โดยจัดกลุ่มเอนจินทั้งหมดในคลังโค้ดออกเป็น 4 ชั้นหลักจากซ้ายไปขวา พร้อมแยกส่วนต่อขยายเชิงพาณิชย์ด้วยกรอบประ (#term("EXT")) ออกจากเส้นทางหลักของรอบเดโมดังแสดงใน @fig-engines และสรุปชุดเทคโนโลยีทั้งคลังโค้ดใน @tbl-stack

1. *ชั้นไคลเอนต์ (#term("apps/web")):* แอปพลิเคชัน React 19 และ Vite ชุดเดียวที่สลับโหมดแสดงผลระหว่างจอโฮสต์ส่วนกลาง (เวที Showtime, ตัวละคร #term("CastRig") และเครื่องผสมเสียง #term("WebAudio BGM/SFX")) กับมือถือผู้เล่น (หน้าเข้าห้อง, เครื่องบันทึกเสียง 15 วินาทีพร้อมสตรีม Soniox STT, การ์ดป่วนและโหวต) รวมถึงส่วนต่อขยายสตูดิโอโคลนเสียง ร้านเหรียญ และห้องคุยสด
2. *ชั้นเอพีไอควบคุม (#term("services/api")):* เซิร์ฟเวอร์ Hono บน Node.js 24 ที่รับผิดชอบเครื่องยนต์ห้องเกมและสคริปต์ Lua แบบอะตอมมิก ตัวกระจายเหตุการณ์ SSE ผ่าน Redis Pub/Sub ระบบยืนยันตัวตน (Better Auth สำหรับโฮสต์ และโทเคน HMAC สำหรับผู้เล่น) การออกลิงก์ Signed PUT ไปยัง Cloud Storage รวมถึงจุดเชื่อมต่อส่วนต่อขยาย (LiveKit / Discord-Stage Router, Voice Clone CRUD และ Stripe Live Checkout/Webhook)
3. *ชั้นเอนจินปัญญาประดิษฐ์และเสียง (#term("services/worker")):* เวิร์กเกอร์ Python 3.12 ที่รวมกลไกแกนหลักของรอบเกม ได้แก่ ตัวจับเวลาแบบกระจาย #term("FSM ZSET Ticker"), ตัวกำกับฉากและความจำตัวละคร (#term("Director / Memory / Meters")), การเรียกแบบจำลองภาษา 3 ตัวละครขนานกันพร้อมสลับผู้ให้บริการ 4 ชั้น, ด่านป้องกันคำสั่งแฝงและการคำนวณคะแนนภาษาไทยฝั่งโค้ด (#term("ProcessPool")), การสังเคราะห์เสียงพากย์ครบทั้ง 3 กรรมการขนานกันผ่าน #term("ThreadPool") พร้อมจัดเก็บบน GCS (#term("3x Parallel TTS")), ตัวแปลภาษาและกรองคำ รวมถึงเอเจนต์เสียงสดสองทาง #term("LiveKit Agent") ที่เชื่อมต่อแบบขาออกทางเดียว
4. *ชั้นข้อมูล บริการภายนอก และปฏิบัติการ (#term("services/ops-fn") และ #term("infra/terraform")):* ประกอบด้วย Upstash Redis, Neon PostgreSQL 16, Cloud Storage (ลบอัตโนมัติใน 24 ชั่วโมง), บริการภายนอก (OpenRouter, Soniox, LiveKit, Stripe) และ Cloud Function Gen 2 ที่รับเหตุการณ์จาก Cloud Pub/Sub เพื่อส่งสรุปผลเข้า Discord 3 ช่องพร้อมตัวกรองการแจ้งเตือนงบซ้ำบน GCS และสั่งหยุดเครื่องเสมือนอัตโนมัติเมื่อยอดค่าใช้จ่ายถึงวงเงิน 1,000 บาท

#figure(
  figbox("../diagrams/arch-software-engines.svg"),
  caption: [สถาปัตยกรรมซอฟต์แวร์และเอนจินทั้งระบบของ Excuse Podium V3 (C4 Level 2 Container View)],
) <fig-engines>

#figure(
  booktable(
    columns: (1.25fr, 1.75fr, 2.0fr),
    align: (left, left, left),
    [*ชั้นระบบ (Layer)*], [*เทคโนโลยีหลักที่ใช้จริงในคลังโค้ด*], [*บทบาทและขอบเขตการทำงาน*],
    [Frontend (apps/web)], [React 19, Vite, TypeScript, Tailwind v4, Web Audio API], [จอโฮสต์ 1440x900, มือถือผู้เล่น, BGM/SFX Mixer, Soniox STT, Voice Studio, Coin Shop],
    [Edge API (services/api)], [Hono, Node.js 24, Better Auth, Zod, Stripe SDK, ioredis], [Room Lua API, 1-Sub SSE Fan-out, HMAC Player Session, Signed PUT, Billing/Stage API],
    [AI Worker (services/worker)], [Python 3.12, Pydantic v2, ThreadPool, ProcessPool, LiveKit Agents], [ZSET FSM Ticker, Director/Memory/Meters, 3x LLM Failover, Thai M_det, 3x Parallel TTS, LiveKit],
    [Data & Storage], [Upstash Redis (TLS), Neon PostgreSQL 16, GCS (24h TTL)], [ล็อกและคิวเกมความหน่วงต่ำ, บัญชี/ประวัติ/เหรียญ, จัดเก็บคลิปเสียงชั่วคราวตาม PDPA],
    [Cloud, IaC & Ops], [GCP Cloud Run, Cloud Build CD, Pub/Sub, Cloud Fn Gen 2 v3, K3s KEDA, Terraform], [วางระบบแบบผสมผสาน, 4 Least-Privilege SAs, Auto-Migrate Job, ตัดงบ ฿1,000 + Dedupe],
    [Shared & QA (packages/\*)], [Zod/Pydantic Golden Fixtures, JSON Scenarios, Biome, Vitest, Pytest, k6], [สัญญาข้อมูลสองภาษา, 5 ฉาก 33 สถานการณ์, i18n ไทย/อังกฤษ, CI 11 ด่าน และโหลด 200 VU],
  ),
  caption: [สรุปชุดเทคโนโลยี (Full-Repo Tech Stack) แยกตามชั้นสถาปัตยกรรมของระบบ Excuse Podium V3],
) <tbl-stack>

== สถาปัตยกรรมคลาวด์แบบผสมผสานและขอบเขตเครือข่าย (Hybrid Cloud Deployment)

ในมุมมองการติดตั้งระบบจริงบนโครงสร้างพื้นฐาน (@fig-deployment) ทีมจัดวางองค์ประกอบตามลักษณะภาระงาน (Workload-Driven Placement) เพื่อให้สมดุลระหว่างความยืดหยุ่นของคลาวด์สาธารณะ ความปลอดภัยของขอบเขตเครือข่าย และต้นทุนระยะยาว ดังนี้
- *Google Cloud Platform (ภูมิภาค asia-southeast1):* รัน Cloud Run API แบบไร้สถานะ (ขยายตัว 0 ถึง N อินสแตนซ์ พร้อม Google Front End HTTPS ในตัวและ timeout 3,600 วินาทีสำหรับสตรีม SSE), Cloud Storage สำหรับไฟล์เสียงที่อัปโหลดตรงจากมือถือด้วย Signed PUT (ขนาดไม่เกิน 1 เมกะไบต์ ลบอัตโนมัติใน 24 ชั่วโมง) และ Cloud Pub/Sub ร่วมกับ Cloud Function Gen 2 สำหรับงานแจ้งเตือน Discord และตัดงบประมาณ
- *ชั้นจัดเก็บสถานะแบบจัดการ (ภูมิภาค Singapore):* ใช้ Upstash Redis (ปิด Eviction เพื่อความปลอดภัยของล็อกและคิว) และ Neon PostgreSQL 16 (แยกการเชื่อมต่อ Pooled สำหรับรันไทม์และ Unpooled สำหรับ Migration) เชื่อมต่อผ่าน TLS
- *คลาวด์ส่วนตัว Proxmox VE (Outbound-Only):* รันคลัสเตอร์ K3s สำหรับเวิร์กเกอร์ Python 3.12 (รองรับ KEDA 1 ถึง 12 พอด และโหมด Cloud Run 24/7 HTTP Push) โดยเชื่อมต่อแบบขาออกทางเดียวไปยัง Redis และบริการ AI ภายนอก จึงไม่เปิดพอร์ตขาเข้าบนไฟร์วอลล์ พร้อมคง PostgreSQL ภายในไว้สำหรับการซ้อมสำรองและกู้คืนด้วย #term("vzdump") รวมถึงรองรับการย้ายโหลดกลับเมื่อถึงจุดคุ้มทุนบนฮาร์ดแวร์องค์กร

#figure(
  figbox("../diagrams/arch-cloud-deployment.svg"),
  caption: [สถาปัตยกรรมการติดตั้งระบบคลาวด์แบบผสมผสานและขอบเขตเครือข่าย (C4 Deployment View)],
) <fig-deployment>

== การตัดสินใจออกแบบและทางเลือกที่พิจารณา

ในงานวิศวกรรมซอฟต์แวร์ตามมาตรฐาน ISO/IEC/IEEE 42010 การบันทึกเหตุผลเบื้องหลังการเลือกโครงสร้างหรือ Architecture Decision Records (ADRs) ช่วยอธิบายข้อแลกเปลี่ยน (Trade-offs) และทางเลือกที่ถูกตัดออกได้อย่างเป็นระบบ @tbl-decisions สรุปการตัดสินใจออกแบบหลักของโครงงาน

#figure(
  booktable(
    columns: (1.25fr, 1.5fr, 1.35fr, 1.4fr),
    align: (left, left, left, left),
    [*ประเด็นออกแบบ*], [*แนวทางที่เลือก*], [*ทางเลือกที่พิจารณาและตัดออก*], [*ข้อแลกเปลี่ยนและเหตุผลหลัก*],
    [รูปแบบการวางคลาวด์], [Hybrid: Cloud Run + Neon/Upstash Free Tier + Outbound Proxmox Worker], [Full GCP (Cloud SQL + Memorystore + VPC \~2,100+ บาท/ด.) หรือ Tailscale Sidecar], [ประหยัดค่าฐานข้อมูลคงที่กว่า 2,100 บาท/เดือนช่วงเริ่มต้นโดยยังใช้โปรโตคอลมาตรฐานสลับกลับได้ทันที และหลีกเลี่ยงปัญหา gVisor MTU 1360 จากการทดลองจริง],
    [ตัวกระจายโหลด (Load Balancer)], [ใช้ Built-in GFE ของ Cloud Run และผูก External GLB ด้วยตัวแปร Terraform], [เปิด External Global HTTP(S) LB ทิ้งไว้ตลอดช่วงพัฒนา], [หลีกเลี่ยงค่าใช้จ่ายคงที่ประมาณ 630 บาท/เดือน และเปิดใช้เฉพาะช่วงที่ต้องการ Same-Origin หรือ WAF],
    [การแยกคิวตามความหน่วง], [Redis Queue สำหรับเทิร์นเกม ($<$ 10 ms); Cloud Pub/Sub สำหรับงาน Ops], [ส่งทุกเทิร์นเกมผ่าน Cloud Pub/Sub ทั้งหมด], [ลดความหน่วงสะสมบนเส้นทางหลักของเกม ขณะที่ยังแยกสิทธิ์ IAM งานสั่งหยุด VM ได้เด็ดขาด],
    [ระบบยืนยันตัวตน], [Better Auth เฉพาะโฮสต์; ผู้เล่นใช้รหัสห้อง 4 หลัก + โทเคน HMAC], [บังคับสมัครสมาชิกผ่าน OAuth ทุกคน], [ผู้ชม 30 คนเข้าห้องได้ภายในไม่กี่วินาทีโดยไม่สร้างข้อมูลผู้ใช้ชั่วคราวค้างในฐานข้อมูล],
    [ระบบเสียงหลักในห้องเรียน], [อัดคลิป 15 วินาที + สตรีม Soniox STT + ลำโพงเฉพาะจอโฮสต์], [เปิด WebRTC สองทางพร้อมกัน 30 เครื่องในห้องเรียน], [ป้องกันเสียงหอน (Acoustic Feedback) และปัญหาไฟร์วอลล์ UDP ของเครือข่ายมหาวิทยาลัย],
    [ขอบเขตอำนาจของ AI], [เครื่องสถานะและตรวจการ์ดอยู่ฝั่งโค้ด; LLM คืนเฉพาะคะแนนที่จำกัดช่วง], [ให้ LLM ตัดสินผู้ชนะและเปลี่ยนสถานะเกมเอง], [รับประกันความถูกต้องของกติกาและจำกัดผลกระทบจาก Prompt Injection ให้อยู่ในกรอบแคบ],
  ),
  caption: [สรุปการตัดสินใจออกแบบหลัก ทางเลือกที่ตัดออก และข้อแลกเปลี่ยนเชิงวิศวกรรม],
) <tbl-decisions>

== สถาปัตยกรรมแยกค่าคอนฟิกและสัญญาข้อมูลสองภาษา

โครงสร้างคลังโค้ดแบบ Monorepo แบ่งชั้นความรับผิดชอบออกเป็น 2 ระดับอย่างเคร่งครัด ได้แก่ กลุ่มแอปพลิเคชันและบริการรันไทม์ (เว็บ เอพีไอ เวิร์กเกอร์ และฟังก์ชันปฏิบัติการ) ที่อ้างอิงเฉพาะแพ็กเกจกลางแบบทางเดียวโดยไม่มีการพึ่งพาย้อนกลับ ประกอบด้วย
- *สัญญาข้อมูลร่วมสองภาษา (Dual-Language Contracts):* นิยามโครงสร้างข้อมูลทั้งหมดด้วย Zod ในฝั่ง TypeScript และแบบจำลองคู่ขนานด้วย Pydantic v2 ในฝั่ง Python โดยตรวจสอบความสอดคล้องผ่านชุดข้อมูลมาตรฐาน (Golden JSON Fixtures) ทั้งใน Vitest และ Pytest ทุกครั้งที่รันการตรวจสอบอัตโนมัติ
- *การแยกข้อมูลเนื้อหาและการแสดงผลออกจากโค้ด (Configuration-Driven Design):* แยกค่าสีและสัดส่วนการแสดงผลไว้ในแพ็กเกจ Design Tokens (คอมไพล์เป็น Tailwind v4), ข้อความภาษาไทยและอังกฤษในแพ็กเกจ i18n, ฉาก 5 ฉาก 33 สถานการณ์ กติกาเวลา และพรอมต์ตัวละครเป็นไฟล์ข้อมูล JSON ที่ตรวจสอบโครงสร้างได้ ทำให้เพิ่มฉากหรือภาษาใหม่ได้โดยไม่แก้ไขตรรกะโปรแกรม

// ==================== บทที่ 3 ====================
= กลไกแกนกลางด้านภาวะพร้อมกัน ไปป์ไลน์ และความปลอดภัย

== เครื่องสถานะฝั่งเซิร์ฟเวอร์และการจัดการภาวะพร้อมกัน

ความท้าทายสำคัญของแอปพลิเคชันแบบเรียลไทม์บนแพลตฟอร์มไร้สถานะอย่าง Cloud Run คืออินสแตนซ์ของเซิร์ฟเวอร์สามารถขยายตัวหรือถูกปิดได้ตลอดเวลา ระบบจึงออกแบบกลไกระดับระบบปฏิบัติการและระบบกระจาย 3 ส่วนทำงานร่วมกัน ได้แก่

1. *การจัดตารางเวลาแบบกระจาย (Distributed Deadline Scheduling):* เนื่องจากไม่สามารถใช้ตัวจับเวลาในหน่วยความจำอย่าง #term("setTimeout") บนคอนเทนเนอร์ไร้สถานะได้ เอพีไอจึงบันทึกเวลาหมดเขตของแต่ละเฟส (เช่น เฟสป่วน 15 วินาที เฟสเตรียมตัว 30 วินาที และเฟสอัดเสียง 15 วินาที) ลงใน Redis Sorted Set โดยเวิร์กเกอร์จะดึงห้องที่ครบกำหนดทุก 500 มิลลิวินาที และใช้คำสั่งอะตอมมิก #term("SET NX PX") จองสิทธิ์การเปลี่ยนสถานะเพื่อให้เกิดการเปลี่ยนเฟสเพียงครั้งเดียวแน่นอนแม้จะมีเวิร์กเกอร์ทำงานพร้อมกันหลายพอด
2. *การป้องกันภาวะแข่งขันด้วยสคริปต์ Lua แบบอะตอมมิก (1-RTT Atomicity):* การดำเนินการที่มีเงื่อนไขหลายขั้น ได้แก่ การสุ่มสร้างรหัสห้องไม่ซ้ำ การจำกัดโควตาการ์ดป่วน (2 ใบต่อลูกขุน และไม่เกิน 2 ใบต่อจำเลยพร้อมย้ายเป้าหมายอัตโนมัติ) การกันโหวตซ้ำด้วยโครงสร้างเซต และการปล่อยล็อกของเวิร์กเกอร์แบบตรวจสอบรหัสเจ้าของ ล้วนทำงานแบบอะตอมมิกภายใน Redis ในรอบการสื่อสารเดียว พร้อมบังคับ Idempotency Key ในทุกคำขอเขียน
3. *การกระจายเหตุการณ์ SSE ระดับหลายร้อยการเชื่อมต่อ:* เพื่อป้องกันการเปิดการเชื่อมต่อ Redis แบบ 1 ต่อ 1 ตามจำนวนมือถือ แต่ละอินสแตนซ์ของ Cloud Run จะเปิดตัวรับ Redis Pub/Sub ร่วมเพียง 1 ช่อง แล้วกระจายเหตุการณ์ลงไปยังสตรีมของลูกค้าในหน่วยความจำ ส่งสัญญาณชีพทุก 15 วินาที ปิดการบัฟเฟอร์ฝั่งพร็อกซี และส่งสถานะห้องฉบับเต็มพร้อมเลขลำดับเพิ่มทางเดียวทุกครั้งที่ไคลเอนต์เชื่อมต่อใหม่เพื่อชดเชยสัญญาณเครือข่ายที่ขาดหาย

== ไปป์ไลน์ประมวลผลซ้อนทับและการแยกเธรดกับโพรเซส

เพื่อลดช่วงเวลารอบนเวทีโดยไม่สูญเสียความหลากหลายของตัวละคร AI ทั้ง 3 ตัว ระบบผสานหลักการซ่อนความหน่วงแบบไปป์ไลน์ (Pipelining & Latency Hiding) เข้ากับการแยกงาน I/O และ CPU ใน Python 3.12 Worker ดังแสดงใน @fig-pipeline

*1. การซ้อนทับเวลาประมวลผลใต้ช่วงเล่นเสียงย้อนหลัง (Overlapped Pipeline):* ทันทีที่จำเลยทั้ง 3 คนบันทึกเสียง 15 วินาทีเสร็จ จอโฮสต์จะเริ่มเล่นเสียงย้อนหลังของจำเลยคนที่ 1 ทันที ระหว่างช่วงเวลา 15 วินาทีดังกล่าว เวิร์กเกอร์เบื้องหลังจะดำเนินการถอดเสียงขั้นสุดท้าย (ประมาณ 0.5 วินาที) เรียกตัวละคร AI 3 ตัวขนานกัน (ประมาณ 2.0 วินาที) คำนวณคะแนนเงื่อนไขภาษาไทย (ต่ำกว่า 5 มิลลิวินาที) และสังเคราะห์เสียงพากย์ครบทั้ง 3 กรรมการขนานกันผ่าน #term("ThreadPoolExecutor") พร้อมอัปโหลดขึ้น Cloud Storage (ประมาณ 1.4 วินาที) รวมใช้เวลาประมวลผลประมาณ 3.9 วินาที ซึ่งเสร็จสิ้นก่อนคลิปจบราว 10 วินาที ทำให้เมื่อคลิปจบ คำตัดสินและเสียงพากย์ของกรรมการทุกตัวสามารถเล่นประสานกับสปอตไลต์และป้ายคะแนนได้ทันทีโดยไม่เกิดช่วงเงียบรอ ขณะที่โหมดเดี่ยวใช้ระบบแคชเสียงถาวรบน GCS เพื่อให้การเล่นซ้ำมีค่าสังเคราะห์เสียงเป็นศูนย์ นอกจากนี้เวิร์กเกอร์ยังคำนวณผลของจำเลยคนที่ 2 และ 3 ล่วงหน้าเก็บไว้ในแคช Redis ก่อนถึงคิวแสดงผล

*2. การแยก ThreadPool (I/O) ออกจาก ProcessPool (CPU) และข้อแลกเปลี่ยนเรื่อง Python GIL:* ใน Python กลไก Global Interpreter Lock (GIL) อนุญาตให้ประมวลผล bytecode ได้ทีละหนึ่งเธรดต่อโพรเซส ระบบจึงใช้ #term("ThreadPoolExecutor") สำหรับยิงคำขอ HTTP ไปยังตัวละคร AI ทั้ง 3 ตัวพร้อมกัน (ลดเวลาจากประมาณ 6.0 วินาทีเมื่อเรียกเรียงลำดับ เหลือประมาณ 2.0 วินาที คิดเป็นอัตราเร่ง 2.5 ถึง 3.0 เท่า พร้อมเส้นตายร่วม 4.5 วินาที) ควบคู่กับ #term("ProcessPoolExecutor") (2 โพรเซส พร้อมระบบรีเซ็ตอัตโนมัติเมื่อพูลขัดข้อง) สำหรับงานปรับรูปแบบข้อความ Unicode NFKC ตัดคำภาษาไทยเทียบรายการคำพ้องเสียง ตรวจรูปแบบคำสั่งแฝง และคำนวณคะแนนถ่วงน้ำหนัก AI ร้อยละ 85 ร่วมกับคะแนนผู้ชมแบบ Bayesian Smoothing ร้อยละ 15

#callout("ข้อแลกเปลี่ยนด้านต้นทุนการสื่อสารข้ามโพรเซส (IPC Trade-Off)")[
  สำหรับห้องเกมเดี่ยวที่มีข้อความไม่เกิน 600 ตัวอักษร การคำนวณคะแนนฝั่งซีพียูใช้เวลาเพียง 1 ถึง 5 มิลลิวินาที ทำให้ต้นทุนการส่งข้อมูลข้ามโพรเซสของ ProcessPool ใกล้เคียงกับการรันโดยตรง อย่างไรก็ตาม ระยะเวลาดังกล่าวถูกซ่อนอยู่ใต้เวลารอเครือข่าย LLM ประมาณ 2 วินาทีทั้งหมด และเมื่อระบบรองรับหลายสิบห้องจบพร้อมกัน การแยกโพรเซสช่วยป้องกันไม่ให้งานตัดคำภาษาไทยแย่ง GIL จนกระทบความหน่วงของเธรดเครือข่าย
]

#figure(
  figbox("../diagrams/arch-concurrency-pipeline.svg"),
  caption: [แผนภาพเวลาไปป์ไลน์ซ้อนทับ (บน) และโครงสร้างการทำงานขนานแยก ThreadPool กับ ProcessPool ในเวิร์กเกอร์ (ล่าง)],
) <fig-pipeline>

== ระบบเสียงและการสลับผู้ให้บริการแบบจำลองภาษา

- *ระบบเสียงสองโหมด:* โหมดหลักในห้องเรียนใช้ #term("MediaRecorder") ที่ตรวจลำดับ Codec อัตโนมัติรองรับทั้ง Android Chrome และ iOS Safari สตรีมถอดเสียงตรงเข้า Soniox ด้วยกุญแจชั่วคราวอายุ 60 วินาที พร้อมโหมดพิมพ์ข้อความสำรอง ส่วนโหมดเสริมคุยสดสองทางเชื่อมต่อผ่าน LiveKit Cloud SFU ร่วมกับเอเจนต์ฝั่งเวิร์กเกอร์ที่เชื่อมต่อแบบขาออกทางเดียว
- *สายโซ่สลับผู้ให้บริการ LLM:* เพื่อหลีกเลี่ยงจุดล้มเหลวเดี่ยวจากผู้ให้บริการรายเดียว เวิร์กเกอร์กำหนดลำดับการเรียกเป็น 4 ระดับ ได้แก่ OpenRouter รุ่นหลัก (#term("google/gemini-3.1-flash-lite")) $->$ OpenRouter ข้ามค่ายแบบจ่ายเงิน (#term("anthropic/claude-haiku-5.5")) $->$ Google Direct (#term("gemini-3.5-flash-lite")) $->$ บทพูดสำรองในเครื่องเมื่อเกิดการหมดเวลา

== ความมั่นคงปลอดภัยของระบบห้องสาธารณะ

เนื่องจากผู้เข้าร่วมสามารถส่งเสียงและข้อความเข้าสู่ระบบได้ผ่านคิวอาร์โค้ดสาธารณะ ระบบจึงใช้แนวทางการป้องกันเชิงลึก 5 ขั้นตอนดังแสดงใน @fig-security

#figure(
  figbox("../diagrams/arch-security-flow.svg"),
  caption: [ขั้นตอนการป้องกันความปลอดภัยเชิงลึก 5 ระดับสำหรับอินพุตสาธารณะและโครงสร้างพื้นฐานคลาวด์],
) <fig-security>

1. *การยืนยันตัวตนและการจำกัดอัตรา:* รหัสห้อง 4 ตัวอักษรจากชุดอักขระ 32 ตัว (ประมาณ 1 ล้านรูปแบบ) จำกัดจำนวนคำขอต่อไอพี โฮสต์ใช้ Better Auth พร้อมตรวจสอบ Origin กัน CSRF ส่วนผู้เล่นใช้โทเคน HMAC ผูกห้องเก็บใน #term("sessionStorage") อายุ 4 ชั่วโมง และตรวจสอบกับบัญชีระงับสิทธิ์ (Session Revocation) ใน Redis ทุกคำขอเขียน
2. *การแยกข้อมูลออกจากคำสั่งด้วย Nonce:* ข้อความถอดเสียง (จำกัด 600 ตัวอักษร ปรับรูปแบบ NFKC) และชื่อผู้เล่นถูกห่อหุ้มด้วยแท็กสุ่มต่อคำขอภายในฟิลด์ข้อมูล JSON แยกขาดจาก System Prompt ที่ควบคุมโดยโค้ด
3. *การจำกัดผลลัพธ์และอำนาจตัดสินฝั่งโค้ด:* บังคับรูปแบบ JSON Schema เข้มงวด ปิดความสามารถเรียกใช้เครื่องมือของ LLM ตัดขอบค่าคะแนนให้อยู่ในช่วง $[-30, +30]$ และตรวจรูปแบบ Prompt Injection ฝั่งโค้ดโดยหักคะแนน $-3.0$ เมื่อตรวจพบ
4. *การคัดกรองก่อนแสดงผลและปุ่มควบคุมโฮสต์:* ข้อความทั้งหมดผ่านตัวกรองเนื้อหาก่อนขึ้นจอโปรเจกเตอร์หรือส่งสังเคราะห์เสียง (พร้อมล้างสัญลักษณ์ที่ไม่ใช่คำพูด) และมีปุ่มลัดฝั่งโฮสต์สำหรับปิดเสียงหรือตัดภาพทันที
5. *การแยกข้อมูลระดับแถว ความเป็นส่วนตัว และสิทธิ์คลาวด์:* บังคับใช้ PostgreSQL Row-Level Security แบบป้องกันเชิงลึก (#term("ENABLE + FORCE ROW LEVEL SECURITY") บนตารางข้อมูลผู้ใช้ทุกตาราง 10+ ตารางครอบคลุม 26 ไฟล์ migration ผ่านค่าท้องถิ่นต่อธุรกรรม #term("set_config(..., true)") ที่ปลอดภัยกับ PgBouncer พร้อมด่าน CI อัตโนมัติ #term("rlsCoverage.test.ts")), ตั้งกฎลบคลิปเสียงอัตโนมัติใน 24 ชั่วโมง (ปิด Soft Delete), แยก Service Account บน GCP 4 ตัวตามหลักสิทธิ์น้อยที่สุด (API, Worker, Ops-Fn, CloudBuild), เก็บความลับและกุญแจ Web Push VAPID ใน Secret Manager และบังคับส่วนหัว CSP/HSTS

// ==================== บทที่ 4 ====================
= การประเมินผลเชิงประจักษ์ การวิเคราะห์ต้นทุน และข้อจำกัด

== การทดลองที่ 1: การเชื่อมต่อ Cloud Run ผ่าน Tailscale Userspace Sidecar

ความเสี่ยงหลักของสถาปัตยกรรมผสมผสานระยะแรกคือความเสถียรของอุโมงค์เครือข่ายซ้อนทับระหว่างคอนเทนเนอร์ Cloud Run กับฐานข้อมูลภายในผ่าน Tailscale Userspace Sidecar ทีมจึงดำเนินการทดลองเชิงประจักษ์บน GCP Cloud Run ภูมิภาค #term("asia-southeast1") (เมื่อวันที่ 21 ธันวาคม 2569) โดยสร้างคอนเทนเนอร์คู่ (API + #term("tailscaled 1.104.7") ร่วมกับ #term("socat") และพอร์ตโพรบแยก) แล้วทดสอบเรียกจุดตรวจสอบความพร้อม #term("/readyz") ต่อเนื่อง 20 ครั้งใน 2 เงื่อนไข ดังแสดงใน @tbl-tailscale และ @fig-tailscale

#figure(
  booktable(
    columns: (1.55fr, 0.9fr, 0.72fr, 0.72fr, 0.72fr, 0.75fr),
    align: (left, center, center, center, center, center),
    [*ชุดการทดลองและตัวชี้วัด*], [*ผลผ่าน*], [*Min (ms)*], [*Avg (ms)*], [*p95 (ms)*], [*Max (ms)*],
    [*ชุดที่ 1* (CPU Throttling ปกติ)\ รวม HTTP /readyz], [0 / 20\ (HTTP 503)], [280], [327], [409], [429],
    [ชุดที่ 1 — PostgreSQL SELECT 1 ($<$ 200 B)], [20 / 20], [61], [73], [83], [85],
    [ชุดที่ 1 — Redis INFO (5,726 B)], [0 / 20], [1], [1], [1], [1],
    [*ชุดที่ 2* (ปิด CPU Throttling + Pre-warm)\ รวม HTTP /readyz], [0 / 20\ (HTTP 503)], [285], [458], [978], [1,181],
    [ชุดที่ 2 — PostgreSQL SELECT 1 ($<$ 200 B)], [20 / 20], [60], [84], [103], [227],
    [ชุดที่ 2 — Redis INFO (5,726 B)], [0 / 20], [1], [1], [1], [2],
  ),
  caption: [ผลการวัดความหน่วงและอัตราการผ่านของการทดลองเชื่อมต่อ Cloud Run ผ่าน Tailscale Userspace Sidecar],
) <tbl-tailscale>

*การวิเคราะห์สาเหตุและการตัดสินใจปรับสถาปัตยกรรม:* จากบันทึกการทำงานของระบบพบว่าภายใต้สภาพแวดล้อมจำลอง gVisor ของ Cloud Run โปรแกรม #term("tailscaled") เกิดข้อผิดพลาดการส่งแพ็กเก็ตและเชื่อมต่อใหม่ทุกประมาณ 22 วินาที พร้อมความไม่สมมาตรของการส่งซ้ำสูง (#term("tx 391,432 / rx 42,808")) บนเส้นทาง IPv6 ที่ค่า MTU 1360 ส่งผลให้คำสั่งขนาดเล็กกว่า 200 ไบต์ (1 แพ็กเก็ต) ของ PostgreSQL ผ่านครบ 20 ครั้ง แต่คำสั่ง Redis INFO ขนาด 5,726 ไบต์ (หลายแพ็กเก็ตต่อเนื่อง ซึ่งเป็นขนาดเดียวกับข้อมูลสถานะห้องจริง) เกิดการหมดเวลาที่ 3 วินาทีทั้งหมด ทีมจึงสลับชั้นฐานข้อมูลและแคชของ Cloud Run API ไปยัง Neon และ Upstash ผ่านตัวแปรสภาพแวดล้อมโดยไม่แก้ไขซอร์สโค้ด และคง Proxmox ไว้สำหรับเวิร์กเกอร์ที่เชื่อมต่อขาออกทางเดียว

#figure(
  figbox("../diagrams/arch-tailscale-experiment.svg"),
  caption: [ผลการทดลองเปรียบเทียบอัตราการผ่านตามขนาดแพ็กเก็ต (ซ้าย) และการสลับสู่สถาปัตยกรรมสำรองผ่านตัวแปรสภาพแวดล้อม (ขวา)],
) <fig-tailscale>

== การตรวจสอบอัตโนมัติและรายการทดสอบบนสภาพแวดล้อมจริง

ระบบใช้ชุดตรวจสอบอัตโนมัติแบบขนานในเครื่องจำนวน 11 ถึง 12 ด่าน (ใช้เวลารวมประมาณ 3 ถึง 9 วินาที และชุดเบราว์เซอร์ Playwright E2E 4 ขนาดจอ) ครอบคลุมการตรวจรูปแบบโค้ด การตรวจสอบไทป์ การทดสอบยูนิตและสัญญาข้อมูลสองภาษา ด่านตรวจ PostgreSQL FORCE RLS อัตโนมัติครอบคลุมทั้ง 26 ไฟล์ migration การทดสอบ Redis Lua Lock และการตรวจกุญแจลับย้อนหลัง 200 #box[คอมมิต] พร้อมชุดประเมินแบบจำลองภาษา 4 รุ่นบน 5 แกน และได้ดำเนินการทดสอบยืนยันผลบนสภาพแวดล้อมคลาวด์จริง (GCP #term("asia-southeast1")) ระหว่างวันที่ 22--29 ธันวาคม 2569 ดังสรุปใน @tbl-prod-tests

#figure(
  booktable(
    columns: (1.5fr, 1.25fr, 1.55fr),
    align: (left, center, left),
    [*รายการทดสอบบนสภาพแวดล้อมจริง*], [*เกณฑ์การผ่าน*], [*ผลยืนยันจริง (อัปเดต 29 ธ.ค. 2569)*],
    [ทดสอบโหลด k6 (30 / 200 / 534 VU โหมด mock)], [p95 $<$ 500 ms, 5xx $<$ 1%], [ผ่าน: 30 VU หลัง Keepalive เหลือ p95 186.9 ms (-40.4%), 534 VU 35,345 reqs 5xx = 0.00%, ค่า AI = ฿0],
    [สแกนช่องโหว่อิมเมจคอนเทนเนอร์ด้วย Trivy], [0 HIGH / 0 CRITICAL], [ผ่าน: ปรับฐานเป็น Alpine Non-Root ลดช่องโหว่จาก 198 เหลือ 0 ทั้ง 3 อิมเมจ (api, web, worker)],
    [ซ้อมสำรองและกู้คืน PostgreSQL + RLS CI Gate], [กู้คืนครบ + 100% FORCE RLS], [ผ่าน: กู้คืน PG16 ครบ 14 ตาราง + เพิ่ม CI Gate ตรวจ FORCE RLS ทุก migration (26 ไฟล์, 10+ ตารางผู้ใช้)],
    [Cloud Functions Gen 2 + Discord Ops v3], [รับ Pub/Sub + ส่ง Discord 200], [ผ่านบน GCP: แก้ OOM ด้วย Lazy Import และแก้ Buildpacks Stale Wheel จนส่ง 3 ช่อง Discord 200 ใน 1.85 s (0 OOM)],
    [Cloud Build CD + Auto-Migrate + Web Push], [Canary Gate + VAPID Live], [ผ่านบน GCP: รัน Cloud Run Job ep-api-migrate ก่อน deploy, เปิด Web Push VAPID จริง (enabled: true) พร้อม header traceparent],
    [Serverless OIDC Worker + Prod Burst (v1.3)], [Auto-Scale $<$ 10s, 0% err], [ผ่านบน GCP: ยิง 16 Pub/Sub turns → ep-worker-http สเกลจริง 0→7 ใน $<$9s (16/16 204, GCS 3× TTS 200 OK); Burst p95 368.6 ms],
    [3-Layer DR Snapshots + Scheduler (v1.3.1)], [Write-Only IAM + SHA256], [ผ่านบน GCP: Cloud Scheduler ยิง ep-db-snapshot (sa-ep-backup) ดัมพ์ Neon PG18 ครบ 51 ตาราง (251 KB, SHA256) + story-voices Versioned + Pub/Sub Rollout Snapshot],
    [Scale Hardening (PR \#250--\#252) + LiveKit], [ลด Redis 85%+, LiveKit 0% fail], [ผ่าน: ลด Redis heartbeat 85--95% (EVALSHA), Lazy i18n เหลือ index.js 19 KB gzip, Worker GCS Offload + HTTP 24/7 + KEDA + AI Circuit Breaker, LiveKit 60 VU p95 614 ms],
  ),
  caption: [สรุปผลการทดสอบและยืนยันความพร้อมบนสภาพแวดล้อมจริง (Staging & Production Verification ณ 29 ธ.ค. 2569)],
) <tbl-prod-tests>

ไปป์ไลน์ส่งมอบซอฟต์แวร์แบบไร้ช่วงหยุดระบบ (Zero-Downtime CI/CD) ตั้งแต่ด่านตรวจสอบอัตโนมัติ 11 ด่านในเครื่อง การสร้างอิมเมจ Alpine Non-Root บน Cloud Build การรัน #term("ep-api-migrate") Job อัตโนมัติ การตรวจ Canary Revision ก่อนสลับทราฟฟิก ไปจนถึงระบบแจ้งเตือน Discord 3 ช่องพร้อมกลไกกันแจ้งเตือนงบซ้ำด้วย GCS แสดงใน @fig-cicd-ops

#figure(
  figbox("../diagrams/arch-cicd-ops-pipeline.svg"),
  caption: [ไปป์ไลน์ CI/CD แบบไร้ช่วงหยุดระบบร่วมกับ Auto-Migrate Job, Canary Gate และระบบปฏิบัติการ Discord Ops 3 ช่อง],
) <fig-cicd-ops>

== การวิเคราะห์ต้นทุนและจุดคุ้มทุน (Cost & Break-Even Analysis)

การเลือกระหว่างคลาวด์แบบไร้เซิร์ฟเวอร์ล้วนกับสถาปัตยกรรมผสมผสานร่วมกับ Proxmox ขึ้นอยู่กับปริมาณการใช้งานจริงดังแสดงใน @fig-cost ดังนี้
- *ช่วงเริ่มต้น (0 ถึง 50 ห้องต่อวัน):* บริการไร้เซิร์ฟเวอร์ (Cloud Run + Neon + Upstash Free Tier) มีต้นทุนต่ำสุดที่ประมาณ 0 ถึง 300 บาทต่อเดือน เนื่องจากไม่มีต้นทุนฮาร์ดแวร์คงที่
- *ช่วงโหลดสม่ำเสมอสูง (500 ถึง 2,000 ห้องต่อวัน):* บริการฐานข้อมูลและเครือข่ายแบบจัดการเต็มรูปแบบบนคลาวด์สาธารณะ (Cloud SQL, Memorystore, Cloud NAT) มีต้นทุนพุ่งขึ้นสู่ 8,000 ถึง 20,000 บาทต่อเดือน ขณะที่เครื่องเซิร์ฟเวอร์ On-Premises Proxmox มีต้นทุนคงที่ประมาณ 1,500 ถึง 3,500 บาทต่อเดือน โดยมีจุดคุ้มทุนราว 300 ถึง 500 ห้องต่อวัน
- *ข้อจำกัดเมื่อเกิด Traffic Spike สูงมาก:* การรัน K3s HPA บน Proxmox เครื่องเดียวมีเพดานทรัพยากรฮาร์ดแวร์ของเครื่องนั้น จึงต้องคงเอพีไอไร้สถานะไว้บน Cloud Run เพื่อรองรับการขยายตัวฉับพลัน

#callout("ความโปร่งใสด้านต้นทุนการจำลอง Proxmox และ Load Balancer")[
  (1) ในช่วงพัฒนาโครงงาน การรัน Proxmox บนเครื่องเสมือน GCE Nested VM มีค่าใช้จ่ายเครดิตรายชั่วโมง (ไม่ใช่ 0 บาท) ทีมจึงตั้งเวลาปิดเครื่องอัตโนมัติทุก 22:00 น. และตั้งระบบหยุด VM อัตโนมัติผ่าน Cloud Function เมื่อยอดใช้จ่ายแตะ 1,000 บาท โดยความประหยัดแบบคงที่จะเกิดเมื่อติดตั้งบนฮาร์ดแวร์ On-Premises จริง (2) ทีมเลือกปิด External Cloud Load Balancer (ค่าคงที่ประมาณ 630 บาท/เดือน) เป็นค่าเริ่มต้นใน Terraform และใช้ Google Front End ฟรีของ Cloud Run แทน เพื่อลดต้นทุนช่วงพัฒนา
]

#figure(
  figbox("../diagrams/arch-cost-breakeven.svg"),
  caption: [เส้นกราฟจุดคุ้มทุนระหว่างคลาวด์แบบจัดการกับไฮบริด และโครงสร้างควบคุมต้นทุน 4 ระดับ],
) <fig-cost>

== เทคนิคการขยายระบบ สถาปัตยกรรม Snapshot 3 ชั้น และแผนขยายสู่ 100K+ (v1.3.1)

เพื่อรองรับทั้ง 6 โหมดการเล่น (Party Classroom, Online/Duo, Solo 100+ ตอน, Creator Studio, Live Talk และ Mega-Room) บนสถาปัตยกรรมเดียว ระบบใช้เทคนิคการขยายระบบระดับ Production 4 เสาหลักร่วมกับอัลกอริทึมลดต้นทุนแบบ #term("Discord-Stage") (สลับผู้ฟังที่เกิน 50 คนจาก WebRTC SFU ไปยัง LL-HLS ผ่าน CDN ช่วยลดค่าแบนด์วิดท์ลงประมาณ 20 เท่า) และแคชเสียงพากย์ Solo บน GCS (#term("story-voices")) ทำให้การเล่นซ้ำมีต้นทุน AI เป็นศูนย์ ดังแสดงใน @fig-scale-tech และ @fig-discord-cost

#figure(
  figbox("../diagrams/arch-scale-techniques.svg"),
  caption: [4 เสาการขยายระบบระดับ Production (Compute/PubSub · Redis Lua/SSE/HLL · PostgreSQL Outbox/Buffer · GCS Cache/Lazy i18n) เปรียบเทียบแบบเดิมกับ v1.3.1],
) <fig-scale-tech>

#figure(
  figbox("../diagrams/arch-discord-stage-cost.svg"),
  caption: [อัลกอริทึม Discord-Stage Hybrid Audio Router (WebRTC $<=$ 50 vs LL-HLS $>$ 50) และกรวยลดต้นทุน 4 ระดับ (T0--T3)],
) <fig-discord-cost>

*สถาปัตยกรรม Snapshot และกู้คืนระบบ 3 ชั้นตามระดับความสำคัญของข้อมูล (Data Classification):* ระบบหลีกเลี่ยงการถ่าย Snapshot เครื่อง Stateless Container โดยเน้นปกป้องเฉพาะข้อมูลที่มีสถานะสำคัญจริง ได้แก่ (1) *Cross-Provider DB Snapshot* ผ่าน Cloud Run Job #term("ep-db-snapshot") (#term("postgres:18-alpine") Non-Root) ภายใต้บัญชีสิทธิ์ขั้นต่ำ #term("sa-ep-backup") ที่มีสิทธิ์เพียง #term("roles/storage.objectCreator") (Write-Only ห้ามลบของเก่า) ถ่ายดัมพ์ Neon PostgreSQL 18 ครบ 51 ตารางพร้อมไฟล์ SHA256 Manifest ลงถัง #term("db-snapshots") ทั้งตามตารางเวลา Cloud Scheduler 03:00 น. และก่อนรัน #term("ep-api-migrate") ทุก Production Release (2) *Durable Media Versioning* เปิด Object Versioning และ Soft Delete 7 วันบนถัง #term("story-voices") ขณะที่จงใจปิด Soft Delete และตั้ง TTL 24 ชม. บนถัง #term("audio-clips") เพื่อคุ้มครองข้อมูลเสียงส่วนบุคคล (PDPA) และ (3) *Event Replay Safety* ถ่าย Cloud Pub/Sub Snapshot อัตโนมัติก่อนปล่อย Worker เวอร์ชันใหม่เพื่อย้อนจุดประมวลผลคิวได้ทันที พร้อมวางแผนต่อยอดสู่ระดับ 10K--100K+ ผู้ใช้โดยไม่ต้องรื้อโค้ดดัง @fig-roadmap

#figure(
  figbox("../diagrams/arch-future-scale-roadmap.svg"),
  caption: [แผนวิวัฒนาการสถาปัตยกรรมคลาวด์จาก Production ปัจจุบัน (v1.3.1) สู่ระดับ 10K Growth และ 100K+ Global],
) <fig-roadmap>

นอกจากนี้ ระบบยังพัฒนาส่วนต่อยอดเพื่อรองรับเศรษฐศาสตร์ต่อหน่วยในเชิงพาณิชย์ ได้แก่ บัญชีเหรียญและระดับสมาชิกบน Neon PostgreSQL เชื่อมต่อ Stripe Checkout (รองรับ PromptPay และดอลลาร์สหรัฐฯ พร้อม Idempotency ของ Webhook) และระบบโคลนเสียงผ่าน Soniox พร้อมการยืนยันความยินยอมและการคืนเหรียญอัตโนมัติหากการสร้างเสียงล้มเหลว

== แผนรองรับการทำงานแบบลดระดับและข้อจำกัดจากการพัฒนาจริง

*แผนรองรับการทำงานแบบลดระดับ (Fallback & Degraded-Mode Plan):* สำหรับการสาธิตในห้องเรียน R301 ระบบเตรียมทางเลือกสำรอง 3 ระดับ ได้แก่ (1) กรณีไมโครโฟนถูกปิดกั้นหรือเปิดผ่านเบราว์เซอร์ภายในแอปอื่น ผู้เล่นสลับไปโหมดพิมพ์ข้อความได้ทันที (2) กรณีบริการ AI หรือเครือข่ายตอบสนองช้าเกินกำหนด ระบบสลับใช้บทพูดสำรองอัตโนมัติหรือโฮสต์กดปุ่มลัดควบคุม (#term("S") ข้าม/ใช้คลิปสำรอง, #term("F") บทพูดสำรอง, #term("M") ปิดเสียง, #term("K") ตัดภาพ) และ (3) กรณีเครือข่ายห้องเรียนขัดข้อง สลับใช้ Hotspot 5G หรือวิดีโอบันทึกการสาธิตสำรอง

*ข้อจำกัดและบทเรียนจากการพัฒนาจริง:* นอกเหนือจากปัญหา gVisor MTU 1360 ในการทดลองที่ 1 ทีมพบและแก้ไขปัญหาความแตกต่างของ Codec เสียงระหว่าง iOS Safari (#term("audio/mp4")) กับ Android Chrome (#term("audio/webm")), ปัญหาการนับจำนวนตัวอักษรภาษาไทยที่มีสระและวรรณยุกต์แยกหน่วย Unicode จึงขยายขีดจำกัดอินพุตเป็น 600 ตัวอักษร, การย้ายโทเคนห้องเข้า #term("sessionStorage") เพื่อป้องกันสถานะค้างข้ามแท็บ และตัวกรองสัญลักษณ์ก่อนส่งเข้าเครื่องสังเคราะห์เสียง รายละเอียดการเชื่อมโยงไฟล์และเกณฑ์ประเมินรายวิชาแสดงในภาคผนวก ข และ ค

// ==================== ภาคผนวก ====================
#pagebreak()
#set heading(numbering: none)

= ภาคผนวก ก: เอกสารอ้างอิง

#set par(first-line-indent: 0pt, hanging-indent: 1cm, justify: false)
1. ผศ.ดร.พิชญา ตัณฑัยย์, รศ.ดร.แสงสุรีย์ วสุพงศ์อัยยะ และ ผศ.ดร.ปัญญยศ ฉายกาญจน์. เอกสารประกอบการสอนรายวิชา 240-229 Software Defined Architecture (PT0--PT10). ภาควิชาวิศวกรรมคอมพิวเตอร์ คณะวิศวกรรมศาสตร์ มหาวิทยาลัยสงขลานครินทร์, 2569.
2. ISO/IEC/IEEE 42010:2022. *Software, Systems and Enterprise — Architecture Description*.
3. Google Cloud Architecture Center. *Google Cloud Well-Architected Framework & Cloud Run Multi-Container Documentation*. https://cloud.google.com/architecture/framework
4. Brown, S. *The C4 Model for Visualising Software Architecture*. https://c4model.com
5. Redis Documentation. *Distributed Locks with Redis & Lua Scripting Atomicity*. https://redis.io/docs
6. Soniox & LiveKit Developer Documentation. *Real-Time STT/TTS, Voice Cloning, and LiveKit Agents*. https://soniox.com/docs , https://docs.livekit.io

#pagebreak()
= ภาคผนวก ข: การเชื่อมโยงองค์ประกอบกับซอร์สโค้ดและจุดเชื่อมต่อ API

#set par(first-line-indent: 0pt, hanging-indent: 0pt, justify: false)
ตารางด้านล่างแสดงการเชื่อมโยงระหว่างองค์ประกอบทางสถาปัตยกรรมที่อธิบายในบทที่ 2--4 กับตำแหน่งซอร์สโค้ดและจุดเชื่อมต่อ API จริงในคลังโค้ด (Repository Traceability)

#v(0.15cm)
#figure(
  booktable(
    columns: (1.2fr, 1.85fr, 1.95fr),
    align: (left, left, left),
    [*องค์ประกอบ*], [*ตำแหน่งหลักในคลังโค้ด*], [*จุดเชื่อมต่อ API / หน้าที่สำคัญ*],
    [Edge API & Auth], [services/api/src/app.ts,\ services/api/src/routes/rooms.ts], [GET /healthz, /readyz, /api/config;\ POST /api/rooms, /api/rooms/:code/join;\ /api/auth/\* (Better Auth)],
    [SSE & Distributed FSM], [services/api/src/routes/sse.ts,\ services/worker/src/worker/fsm_ticker.py], [GET /api/rooms/:code/stream (1-Sub Fan-out);\ POST /phase, /ready; Redis ZSET Ticker],
    [AI Worker & Voice], [services/worker/src/worker/pipeline.py,\ storage.py, http\_server.py,\ llm/circuit\_breaker.py], [ThreadPool 3x LLM + Circuit Breaker + ProcessPool;\ GCS TTS Offload + 24/7 HTTP Push + Heartbeat],
    [Scale, Trace & Outbox], [services/api/src/lib/trace.ts,\ adapters/roomShardRouter.ts, outbox.ts,\ domain/discordStage.ts, pppPricing.ts], [W3C traceparent, API\_ROLE Bulkhead, Mega-Room HLL,\ LL-HLS Stage Sync, Outbox (026), PPP & 4-Stage Feed],
    [Voice Cloning, Billing & RLS], [services/api/src/routes/voiceClone.ts,\ routes/billing.ts, routes/push.ts,\ tests/rlsCoverage.test.ts], [CRUD /api/voices/cloned, /api/billing/\*, Live Web Push;\ PostgreSQL FORCE RLS CI Gate (26 migrations)],
    [IaC, DR & Budget Ops], [infra/terraform/iam.tf, cdn.tf, dr\_snapshots.tf,\ infra/backup/db-snapshot.sh, k3s/worker-keda.yaml;\ services/ops-fn/src/ops\_fn/handler.py], [GCS 24h TTL & Versioned story-voices, Write-Only DB Snapshot Job,\ Cloud Scheduler 03:00, Pub/Sub Rollout Snapshots, Ops-Fn v3],
    [Contracts & CI], [packages/contracts, packages/scenarios,\ scripts/ci-local.sh, loadtest/arena-200vu.js], [Zod/Pydantic Golden Fixtures, 11--12 Local CI Gates, สคริปต์โหลด 200 VU],
  ),
  caption: [ตารางเชื่อมโยงองค์ประกอบสถาปัตยกรรมกับซอร์สโค้ดและจุดเชื่อมต่อ API],
) <tbl-trace>

#pagebreak()
= ภาคผนวก ค: การเชื่อมโยงเกณฑ์การประเมินรายวิชา 240-229 SDA

#figure(
  booktable(
    columns: (0.95fr, 1.95fr, 0.9fr, 1.15fr),
    align: (left, left, center, center),
    [*หมวดเกณฑ์ SDA*], [*องค์ประกอบที่ส่งมอบในระบบ*], [*บทอ้างอิง*], [*สถานะหลักฐาน (29 ธ.ค.)*],
    [Cat I: Cloud & Serverless], [Cloud Run (web/api/worker-http 0..20 + migrate/snapshot Jobs), Cloud Build CD, GCS 3× TTS, Cloud Function Gen 2 v3], [2.2, 4.2], [Live บน GCP (0→7 $<$9s)],
    [Cat II: IaC & Hybrid], [Terraform (100+ resources, 0 Drift + Gated CDN), Alpine Docker, K3s KEDA YAML, Tailscale Benchmark, Makefile], [2.2, 4.1], [Applied จริง + 0 Drift],
    [Cat III: Event-Driven], [1-Sub SSE, Outbox (026), Cloud Pub/Sub OIDC Push + DLQ + Rollout Snapshots, Live Web Push VAPID], [2.1, 3.1], [Live บน GCP + 534 VU 0% 5xx],
    [Cat IV: Security & Ops], [3-Layer DR Snapshots (Write-Only sa-ep-backup + Scheduler) + Backup DR, 4 Alert Policies, 5 SAs, FORCE RLS (26), Trivy 0/0], [3.4, 4.2, 4.4], [ครบ 6/6 (SHA256 Verified)],
    [Cat V: Parallel & Cost], [EVALSHA Lua (-95%), ZSET FSM, ThreadPool + ProcessPool (GIL), Discord-Stage (≈20×), 4-Tier FinOps (\$300 Credit)], [3.1, 3.2, 4.3], [ผ่าน CI + 1,268 Tests],
    [Cat VI: Others & Scale], [Upstash Redis, Mega-Room HLL, LL-HLS Stage, Solo GCS \$0 Cache, Lazy i18n (19 KB), Stripe Live, k6 534 VU], [4.1, 4.2, 4.4], [ครบ 26/27 รายการจริง],
  ),
  caption: [ตารางเชื่อมโยงองค์ประกอบของระบบกับเกณฑ์การประเมินรายวิชา 240-229 SDA],
) <tbl-rubric>

#pagebreak()
= ภาคผนวก ง: ภาพตัวอย่างหน้าจอออกแบบระบบจริง

#v(0.15cm)
#figure(
  grid(
    columns: (1fr, 1fr),
    gutter: 10pt,
    box(stroke: 0.5pt + rgb("#9ca3af"), inset: 3pt, width: 100%)[
      #image("assets/screen-lobby.jpg", width: 100%)
      #v(3pt)
      #align(center)[#text(size: 13pt, weight: "bold")[จอโฮสต์ — หน้า Lobby พร้อม QR Code]]
    ],
    box(stroke: 0.5pt + rgb("#9ca3af"), inset: 3pt, width: 100%)[
      #image("assets/screen-showtime.jpg", width: 100%)
      #v(3pt)
      #align(center)[#text(size: 13pt, weight: "bold")[จอโฮสต์ — เวที Showtime ตัวละคร 3 ตัวในฉาก]]
    ],
  ),
  caption: [ตัวอย่างหน้าจอโปรเจกเตอร์ส่วนกลาง (Host View 1440 x 900) ช่วง Lobby และ Showtime],
) <fig-ui-host>

#v(0.35cm)
#figure(
  grid(
    columns: (1fr, 1fr, 1fr),
    gutter: 12pt,
    align(center)[
      #box(stroke: 0.5pt + rgb("#9ca3af"), inset: 3pt, width: 88%)[
        #image("assets/screen-join.jpg", width: 100%)
      ]
      #v(2pt)
      #text(size: 13pt, weight: "bold")[มือถือ — หน้าเข้าห้อง]
    ],
    align(center)[
      #box(stroke: 0.5pt + rgb("#9ca3af"), inset: 3pt, width: 88%)[
        #image("assets/screen-recorder.jpg", width: 100%)
      ]
      #v(2pt)
      #text(size: 13pt, weight: "bold")[มือถือจำเลย — อัดเสียง 15 วินาที]
    ],
    align(center)[
      #box(stroke: 0.5pt + rgb("#9ca3af"), inset: 3pt, width: 88%)[
        #image("assets/screen-mic-blocked.jpg", width: 100%)
      ]
      #v(2pt)
      #text(size: 13pt, weight: "bold")[มือถือจำเลย — โหมดพิมพ์สำรอง]
    ],
  ),
  caption: [ตัวอย่างหน้าจอมือถือผู้เล่น (390 x 844) แสดงการเข้าร่วม การอัดเสียง และโหมดพิมพ์สำรอง],
) <fig-ui-mobile>
