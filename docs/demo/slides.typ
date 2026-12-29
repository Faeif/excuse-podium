// Excuse Podium V3 — 240-229 Software Defined Architecture Presentation
// Sitcom Stage Dark-Card Game-Show Edition (v1.3.0 · Cloud-First · 9 Main Slides + 7 Q&A Appendices)
// Real scannable Production QR (https://ep-web-766whykjgq-as.a.run.app) · Kanit + IBM Plex Sans Thai

#let c_bg      = rgb("#14110F") // Stage charcoal
#let c_bg2     = rgb("#1D1916") // Elevated dark card
#let c_cream   = rgb("#FFFDF5") // Warm cream comic card
#let c_ink     = rgb("#0F172A") // Deep slate ink
#let c_muted   = rgb("#334155") // Crisp body slate
#let c_sub     = rgb("#CBD5E1") // Light slate on dark
#let c_dim     = rgb("#94A3B8") // Dim caption on dark

// Vivid Sitcom Stage accents
#let c_gold    = rgb("#FACC15")
#let c_blue    = rgb("#3B82F6")
#let c_red     = rgb("#EF4444")
#let c_green   = rgb("#22C55E")
#let c_pink    = rgb("#EC4899")
#let c_amber   = rgb("#F59E0B")

#set page(
  width: 29.7cm,
  height: 16.706cm, // True 16:9 widescreen
  margin: 0pt,
  fill: c_bg,
)

#set text(
  font: ("IBM Plex Sans Thai", "Kanit", "Helvetica"),
  size: 14pt,
  fill: c_ink,
  lang: "th",
)

#set par(leading: 0.56em)

// Bold Thai display headline (Kanit)
#let hfont(size: 24pt, weight: "bold", fill: rgb("#FFFFFF"), body) = text(
  font: ("Kanit", "IBM Plex Sans Thai"),
  size: size,
  weight: weight,
  fill: fill,
  body,
)

// Pill badge
#let pill(bg: c_gold, fg: c_ink, size: 10pt, body) = box(
  fill: bg,
  radius: 999pt,
  inset: (x: 10pt, y: 3.5pt),
)[#text(font: ("Kanit", "IBM Plex Sans Thai"), size: size, weight: "bold", fill: fg)[#body]]

// Top 4-color show ribbon
#let show_ribbon = grid(
  columns: (1fr, 1fr, 1fr, 1fr),
  rect(width: 100%, height: 5pt, fill: c_red),
  rect(width: 100%, height: 5pt, fill: c_gold),
  rect(width: 100%, height: 5pt, fill: c_blue),
  rect(width: 100%, height: 5pt, fill: c_green),
)

// Comic elevated cream card with colored bottom/side offset frame
#let comic_card(accent: c_blue, inset: 12pt, height: auto, fill: c_cream, body) = block(
  width: 100%,
  height: height,
  breakable: false,
  fill: fill,
  radius: 12pt,
  stroke: (bottom: 4.5pt + accent, right: 3pt + accent, top: 1.5pt + accent, left: 1.5pt + accent),
  inset: inset,
  body,
)

// Dark stage card with colored border
#let dark_card(accent: c_gold, inset: 11pt, height: auto, body) = block(
  width: 100%,
  height: height,
  breakable: false,
  fill: c_bg2,
  radius: 12pt,
  stroke: (bottom: 4pt + accent, right: 2.5pt + accent, top: 1.5pt + accent, left: 1.5pt + accent),
  inset: inset,
  body,
)

// macOS Stage Monitor frame wrapping white architecture SVGs cleanly on dark stage
#let stage_monitor(title: "", badge: "", accent: c_blue, height: 10.4cm, body) = block(
  width: 100%,
  breakable: false,
  fill: rgb("#FFFFFF"),
  radius: 13pt,
  stroke: (bottom: 4.5pt + accent, right: 3pt + accent, top: 1.5pt + rgb("#334155"), left: 1.5pt + rgb("#334155")),
  clip: true,
)[
  #block(width: 100%, fill: rgb("#111318"), inset: (x: 12pt, y: 6pt))[
    #grid(
      columns: (auto, 1fr, auto),
      gutter: 10pt,
      align: horizon,
      [
        #box(circle(radius: 4pt, fill: c_red))
        #h(4pt)
        #box(circle(radius: 4pt, fill: c_gold))
        #h(4pt)
        #box(circle(radius: 4pt, fill: c_green))
      ],
      [#text(font: ("Kanit", "IBM Plex Sans Thai"), size: 10pt, weight: "bold", fill: rgb("#F8FAFC"), tracking: 0.04em)[#title]],
      if badge != "" { [#pill(bg: accent, fg: if accent == c_gold or accent == c_green { c_ink } else { rgb("#FFFFFF") }, size: 8.5pt)[#badge]] } else { [] },
    )
  ]
  #pad(x: 8pt, y: 6pt)[
    #align(center + horizon)[#block(height: height)[#body]]
  ]
]

// Compact live Production QR chip for top-right header
#let corner_qr = block(
  fill: c_cream,
  radius: 10pt,
  stroke: (bottom: 3pt + c_gold, right: 2pt + c_gold, top: 1pt + c_gold, left: 1pt + c_gold),
  inset: (x: 7pt, y: 4.5pt),
)[
  #grid(
    columns: (auto, auto),
    gutter: 7pt,
    align: horizon,
    [#image("assets/qr-prod.svg", width: 1.15cm, height: 1.15cm)],
    [
      #text(font: ("Kanit", "IBM Plex Sans Thai"), size: 9.5pt, weight: "bold", fill: c_ink)[สแกนเล่นจริง]\
      #text(size: 8.5pt, fill: c_muted)[Prod · v1.3.0]
    ],
  )
]

// Standard Sitcom Stage slide chrome
#let slide(
  kicker: "",
  kicker_bg: c_gold,
  kicker_fg: c_ink,
  assertion: "",
  slot: "",
  num: "",
  page_str: "",
  show_qr: false,
  body,
) = page(fill: c_bg, margin: 0pt)[
  #show_ribbon
  #pad(left: 1.1cm, right: 1.1cm, top: 0.36cm, bottom: 0.25cm)[
    #grid(
      columns: if show_qr { (1fr, auto) } else { (1fr,) },
      gutter: 0.4cm,
      align: horizon,
      [
        #pill(bg: kicker_bg, fg: kicker_fg, size: 9pt)[#kicker]
        #v(4pt)
        #hfont(size: 19pt, weight: "bold", fill: rgb("#FFFFFF"))[#assertion]
      ],
      if show_qr { corner_qr },
    )
    #v(0.2cm)
    #body
  ]
  #place(bottom + left, dx: 0cm, dy: 0cm)[
    #block(width: 29.7cm, height: 0.92cm, fill: rgb("#0D0B0A"), stroke: (top: 1.5pt + c_gold))[
      #pad(left: 1.15cm, right: 1.15cm, top: 0.2cm)[
        #grid(
          columns: (1fr, auto, auto),
          gutter: 12pt,
          align: horizon,
          [#text(size: 10pt, fill: c_sub)[*EXCUSE PODIUM V3* · 240-229 Software Defined Architecture · กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส]],
          [#text(size: 10pt, weight: "bold", fill: c_gold)[#slot]],
          [#pill(bg: c_gold, fg: c_ink, size: 9.5pt)[#num]],
        )
      ]
    ]
  ]
]

// Styled cream table for Appendix slides
#let stage_table(columns: (), align: left, accent: c_blue, ..cells) = block(
  width: 100%,
  fill: c_cream,
  radius: 13pt,
  stroke: (bottom: 5pt + accent, right: 3.5pt + accent, top: 1.5pt + accent, left: 1.5pt + accent),
  clip: true,
)[
  #table(
    columns: columns,
    align: align,
    inset: (x: 10pt, y: 7.5pt),
    stroke: (x, y) => (bottom: if y == 0 { 2pt + c_ink } else { 0.6pt + rgb("#CBD5E1") }),
    fill: (_, row) => if row == 0 { rgb("#181512") } else if calc.odd(row) { c_cream } else { rgb("#F8F4E8") },
    ..cells.pos().enumerate().map(((i, cell)) => {
      let cols = columns.len()
      if i < cols {
        text(font: ("Kanit", "IBM Plex Sans Thai"), size: 11.5pt, weight: "bold", fill: c_gold)[#cell]
      } else {
        text(size: 11.5pt, fill: c_ink)[#cell]
      }
    }),
  )
]

// ==================== SLIDE 1: OPENING COVER (0:00 - 0:20) ====================
#page(fill: c_bg, margin: 0pt)[
  #show_ribbon
  #pad(left: 1.3cm, right: 1.3cm, top: 0.9cm, bottom: 0.9cm)[
    #grid(
      columns: (1.25fr, 1.0fr),
      gutter: 0.95cm,
      align: horizon,
      [
        #box(pill(bg: c_red, fg: rgb("#FFFFFF"), size: 10pt)[● LIVE ON GCP])
        #h(8pt)
        #box(pill(bg: c_bg2, fg: c_gold, size: 10pt)[240-229 SOFTWARE DEFINED ARCHITECTURE · SEC 02])
        #v(0.45cm)
        #hfont(size: 46pt, weight: "bold", fill: c_gold)[EXCUSE PODIUM] #h(6pt) #box(baseline: -12pt, pill(bg: c_red, fg: rgb("#FFFFFF"), size: 12pt)[v1.3.0])
        #v(0.32cm)
        #comic_card(accent: c_red, inset: 13pt)[
          #hfont(size: 17pt, weight: "bold", fill: c_ink)[
            สถาปัตยกรรมเกม AI เรียลไทม์บน Google Cloud\
            แบบ Serverless Auto-Scale และไปป์ไลน์ซ้อนทับ
          ]
        ]
        #v(0.5cm)
        #dark_card(accent: c_gold, inset: 13pt)[
          #text(font: ("Kanit", "IBM Plex Sans Thai"), size: 12.5pt, weight: "bold", fill: c_gold)[กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส · ภาควิชาวิศวกรรมคอมพิวเตอร์ ม.อ.]
          #v(8pt)
          #grid(
            columns: (1fr, 1fr, 1fr),
            gutter: 10pt,
            [#text(size: 12pt, weight: "bold", fill: rgb("#FFFFFF"))[มูฮัมหมัดฟาอีฟ ยามา]\ #text(size: 10.5pt, fill: c_dim)[6810110498]],
            [#text(size: 12pt, weight: "bold", fill: rgb("#FFFFFF"))[Manattee Vilairat]\ #text(size: 10.5pt, fill: c_dim)[6810110275]],
            [#text(size: 12pt, weight: "bold", fill: rgb("#FFFFFF"))[Warit Phetkaeo]\ #text(size: 10.5pt, fill: c_dim)[6810110318]],
          )
        ]
      ],
      [
        #dark_card(accent: c_gold, inset: 9pt)[
          #image("../report/assets/classroom-r301.jpg", width: 100%)
          #v(8pt)
          #grid(
            columns: (1fr, auto),
            align: horizon,
            [#text(font: ("Kanit", "IBM Plex Sans Thai"), size: 12pt, weight: "bold", fill: rgb("#FFFFFF"))[ห้อง R301 · 5 มกราคม 2570]],
            [#pill(bg: c_green, fg: c_ink, size: 9.5pt)[10 MIN + 5 MIN Q&A]],
          )
        ]
        #v(0.35cm)
        #align(center)[
          #text(size: 10.5pt, fill: c_sub)[
            เสนอต่อ: #box[ผศ.ดร.พิชญา ตัณฑัยย์] · #box[รศ.ดร.แสงสุรีย์ วสุพงศ์อัยยะ] · #box[ผศ.ดร.ปัญญยศ ฉายกาญจน์]
          ]
        ]
      ],
    )
  ]
  #place(bottom + left)[
    #block(width: 29.7cm, height: 0.85cm, fill: rgb("#0D0B0A"), stroke: (top: 1.5pt + c_gold))[
      #pad(left: 1.3cm, right: 1.3cm, top: 0.18cm)[
        #grid(
          columns: (1fr, auto),
          align: horizon,
          [#text(size: 10pt, fill: c_sub)[Production: `https://ep-web-766whykjgq-as.a.run.app` · Region: `asia-southeast1`]],
          [#pill(bg: c_gold, fg: c_ink, size: 9.5pt)[1 / 9]],
        )
      ]
    ]
  ]
]

// ==================== SLIDE 2: WHAT WE BUILT (0:20 - 1:00) ====================
#slide(
  kicker: "01 · WHAT WE BUILT · แนะนำโปรเจกต์",
  kicker_bg: c_gold,
  assertion: "Excuse Podium V3: เกมแก้ตัวสดด้วยเสียง ตัดสินโดยกรรมการ AI 3 ตัว",
  slot: "0:20–1:00 · Overview",
  num: "2 / 9",
  show_qr: true,
)[
  #v(0.15cm)
  #grid(
    columns: (1.02fr, 1.18fr),
    gutter: 0.7cm,
    align: horizon,
    [
      #comic_card(accent: c_gold, inset: 14pt)[
        #pill(bg: c_ink, fg: c_gold, size: 10pt)[เล่นยังไง?]
        #v(8pt)
        #text(size: 13.5pt, fill: c_ink)[
          • *2 หน้าจอพร้อมกัน:* จอโปรเจกเตอร์เป็นเวทีหลัก เพื่อนทั้งห้องสแกน QR เล่นผ่านเว็บทันที (ไม่ต้องสมัคร)\
          #v(7pt)
          • *แก้ตัวสด 15 วินาที:* จำเลยอัดเสียงหรือพิมพ์แก้ตัว ขณะที่ลูกขุนส่งการ์ดป่วนแบบเรียลไทม์\
          #v(7pt)
          • *AI 3 ตัวพากย์ครบ + โหวตสด:* กรรมการ AI 3 คาแรกเตอร์วิจารณ์และพากย์เสียงครบทุกตัวพร้อมปุ่มโหวต
        ]
      ]
      #v(0.32cm)
      #grid(
        columns: (1fr, 1fr, 1fr),
        gutter: 8pt,
        dark_card(accent: c_blue, inset: 7pt)[
          #grid(columns: (auto, 1fr), gutter: 6pt, align: horizon,
            [#box(radius: 6pt, clip: true, image("assets/judge-pae.png", width: 1.05cm, height: 1.05cm))],
            [#text(size: 10.5pt, weight: "bold", fill: rgb("#FFFFFF"))[อ.เป้]\ #text(size: 9.2pt, fill: c_sub)[สายตรรกะ]],
          )
        ],
        dark_card(accent: c_amber, inset: 7pt)[
          #grid(columns: (auto, 1fr), gutter: 6pt, align: horizon,
            [#box(radius: 6pt, clip: true, image("assets/judge-joke.png", width: 1.05cm, height: 1.05cm))],
            [#text(size: 10.5pt, weight: "bold", fill: rgb("#FFFFFF"))[กัปตันโจ๊ก]\ #text(size: 9.2pt, fill: c_sub)[สายปั่น]],
          )
        ],
        dark_card(accent: c_pink, inset: 7pt)[
          #grid(columns: (auto, 1fr), gutter: 6pt, align: horizon,
            [#box(radius: 6pt, clip: true, image("assets/judge-gossip.png", width: 1.05cm, height: 1.05cm))],
            [#text(size: 10.5pt, weight: "bold", fill: rgb("#FFFFFF"))[ควีนกอสซิป]\ #text(size: 9.2pt, fill: c_sub)[สายดราม่า]],
          )
        ],
      )
      #v(0.28cm)
      #dark_card(accent: c_green, inset: 8pt)[
        #text(size: 10.5pt, fill: rgb("#FFFFFF"))[
          #pill(bg: c_green, fg: c_ink, size: 9pt)[1 ENGINE · 5 MODES] #h(5pt)
          Party ห้องเรียน · Online/Duo · Solo 100+ ตอน · Studio · Live Talk
        ]
      ]
    ],
    [
      #grid(
        columns: (1.58fr, 0.78fr),
        gutter: 10pt,
        dark_card(accent: c_blue, inset: 7pt)[
          #image("../report/assets/screen-showtime.jpg", width: 100%, height: 7.4cm, fit: "contain")
          #v(4pt)
          #align(center)[#text(font: ("Kanit", "IBM Plex Sans Thai"), size: 11.5pt, weight: "bold", fill: rgb("#FFFFFF"))[Host Projector · เวทีและลำโพงเดียว]]
        ],
        dark_card(accent: c_pink, inset: 7pt)[
          #image("../report/assets/screen-join.jpg", width: 100%, height: 7.4cm, fit: "contain")
          #v(4pt)
          #align(center)[#text(font: ("Kanit", "IBM Plex Sans Thai"), size: 11.5pt, weight: "bold", fill: rgb("#FFFFFF"))[Mobile UI]]
        ],
      )
      #v(0.22cm)
      #block(width: 100%, fill: c_gold, radius: 10pt, inset: 8pt)[
        #align(center)[
          #hfont(size: 11.8pt, weight: "bold", fill: c_ink)[1\. สแกน QR $->$ 2. โยนการ์ดป่วน $->$ 3. แก้ตัว 15 วิ $->$ 4. AI 3 ตัวพากย์ & โหวต!]
        ]
      ]
    ],
  )
]

// ==================== SLIDE 3: 3 CLOUD CHALLENGES -> SOLUTIONS (1:00 - 1:45) ====================
#slide(
  kicker: "02 · PROBLEM BREAKDOWN · แตกย่อย 3 โจทย์ยากบน Cloud",
  kicker_bg: c_red,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "เกม AI สดสำหรับคนจำนวนมาก ต้องแก้ 3 โจทย์: ช้า · แย่งกด · งบบาน",
  slot: "1:00–1:45 · Challenges",
  num: "3 / 9",
  show_qr: true,
)[
  #v(0.15cm)
  #grid(
    columns: (1fr, 1.08fr),
    gutter: 0.65cm,
    [
      #pill(bg: c_red, fg: rgb("#FFFFFF"), size: 10pt)[ปัญหาหน้างาน (THE 3 CONSTRAINTS)]
      #v(0.2cm)
      #comic_card(accent: c_blue, inset: 11pt, height: 2.95cm)[
        #hfont(size: 15.5pt, fill: c_ink)[1. ความหน่วงสะสม (8–15 วินาที)]
        #v(3pt)
        #text(size: 12.8pt, fill: c_muted)[ถอดเสียง + เรียก AI 3 ตัวทีละตัว + พากย์ 3 เสียง → หน้าเวทีเงียบ]
      ]
      #v(0.22cm)
      #comic_card(accent: c_red, inset: 11pt, height: 2.95cm)[
        #hfont(size: 15.5pt, fill: c_ink)[2. คนกดพร้อมกันเยอะ & สเกลไม่ทัน]
        #v(3pt)
        #text(size: 12.8pt, fill: c_muted)[แย่งโควตาการ์ด/โหวตพร้อมกัน + Worker ตัวเดียวรับหลายห้องไม่ไหว]
      ]
      #v(0.22cm)
      #comic_card(accent: c_amber, inset: 11pt, height: 2.95cm)[
        #hfont(size: 15.5pt, fill: c_ink)[3. งบประมาณคลาวด์จำกัด ($<=$ ฿1,000)]
        #v(3pt)
        #text(size: 12.8pt, fill: c_muted)[เปิด Cloud SQL / LB / VM ทิ้งไว้ 24 ชม. แพงเกินงบนักศึกษา]
      ]
    ],
    [
      #pill(bg: c_green, fg: c_ink, size: 10pt)[วิธีแก้ทางสถาปัตยกรรม (CLOUD SOLUTIONS · v1.3.0)]
      #v(0.2cm)
      #dark_card(accent: c_blue, inset: 11pt, height: 2.95cm)[
        #pill(bg: c_blue, fg: rgb("#FFFFFF"), size: 8.5pt)[PARALLEL PIPELINE] #h(5pt)
        #hfont(size: 15pt, fill: c_gold)[ซ่อนเวลา AI \~3.9 วิ ใต้คลิป 15 วิ]
        #v(4pt)
        #text(size: 12.2pt, fill: rgb("#F8FAFC"))[รัน *3× LLM + 3× TTS* ขนานกันใน ThreadPool → จบคลิปเล่นคำตัดสินทันที (0 วิรอ)]
      ]
      #v(0.22cm)
      #dark_card(accent: c_red, inset: 11pt, height: 2.95cm)[
        #pill(bg: c_red, fg: rgb("#FFFFFF"), size: 8.5pt)[AUTO-SCALE & LOCKS] #h(5pt)
        #hfont(size: 15pt, fill: c_gold)[Redis Lua + Serverless 0→20]
        #v(4pt)
        #text(size: 12.2pt, fill: rgb("#F8FAFC"))[1-RTT Lua กันโควตาเกิน 0% + Cloud Run Edge `0..20` & Pub/Sub Worker `0..20`]
      ]
      #v(0.22cm)
      #dark_card(accent: c_amber, inset: 11pt, height: 2.95cm)[
        #pill(bg: c_amber, fg: c_ink, size: 8.5pt)[FINOPS & HYBRID] #h(5pt)
        #hfont(size: 15pt, fill: c_gold)[฿0 ตอนไม่มีคนเล่น + ตัดงบอัตโนมัติ]
        #v(4pt)
        #text(size: 12.2pt, fill: rgb("#F8FAFC"))[ใช้ GFE ฟรี + Managed Free Tier + Cloud Fn หยุด VM อัตโนมัติที่ ฿1,000]
      ]
    ],
  )
]

// ==================== SLIDE 4: ALL-IN-ONE CLOUD OVERVIEW (1:45 - 2:35) ====================
#slide(
  kicker: "03 · SYSTEM OVERVIEW · ภาพรวมสถาปัตยกรรมทั้งระบบ",
  kicker_bg: c_blue,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "Google Cloud 5 บริการหลัก เชื่อมผู้ใช้ ข้อมูล และ AI ในภาพเดียว",
  slot: "1:45–2:35 · Overview",
  num: "4 / 9",
  show_qr: true,
)[
  #v(0.05cm)
  #stage_monitor(
    title: "EXCUSE PODIUM V3 · ALL-IN-ONE CLOUD ARCHITECTURE (GCP ASIA-SOUTHEAST1 · v1.3.0)",
    badge: "0..20 AUTO-SCALE · ฿0 IDLE",
    accent: c_blue,
    height: 9.8cm,
  )[
    #image("../diagrams/arch-cloud-overview.svg", width: 100%, height: 9.7cm, fit: "contain")
  ]
]

// ==================== SLIDE 5: WHY EACH GCP & CLOUD SERVICE? (2:35 - 3:35) ====================
#slide(
  kicker: "04 · CLOUD SERVICES & WHY · ใช้อะไร และทำไมถึงเลือก?",
  kicker_bg: c_green,
  kicker_fg: c_ink,
  assertion: "เลือกแต่ละบริการ Cloud จากงานจริงและต้นทุน — ไม่ใช้ของแพงเกินจำเป็น",
  slot: "2:35–3:35 · Why GCP",
  num: "5 / 9",
  show_qr: true,
)[
  #v(0.12cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    rows: (5.6cm, 5.6cm),
    gutter: 0.38cm,
    comic_card(accent: c_blue, inset: 12pt, height: 5.55cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/gcp-run.svg", width: 0.8cm, height: 0.8cm)],
        [#hfont(size: 14.5pt, fill: c_ink)[1. Cloud Run (Web & API)]],
      )
      #v(5pt)
      #text(size: 12pt, fill: c_ink)[*ใช้ทำอะไร:* รันเว็บ React + API Hono ขยาย `0 → 20` เครื่อง (5,000 conn)]
      #v(5pt)
      #text(size: 11.5pt, fill: c_muted)[*ทำไมไม่ใช้ GKE / VM?* สเกลลง `0` ได้จริง (`฿0` ตอนว่าง) + ได้ HTTPS LB ฟรี ประหยัด ~฿630/ด.]
    ],
    comic_card(accent: c_amber, inset: 12pt, height: 5.55cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/pubsub.svg", width: 0.8cm, height: 0.8cm)],
        [#hfont(size: 14.5pt, fill: c_ink)[2. Pub/Sub + Worker HTTP]],
      )
      #v(5pt)
      #text(size: 12pt, fill: c_ink)[*ใช้ทำอะไร:* คิวงาน AI แบบ OIDC Push ปลุก `ep-worker-http` (`0 → 20`)]
      #v(5pt)
      #text(size: 11.5pt, fill: c_muted)[*ทำไมไม่เปิด VM รอ 24 ชม.?* จ่ายเฉพาะตอนเล่น (80 เทิร์นพร้อมกัน) + มี Retry & DLQ 5× กันงานหาย]
    ],
    comic_card(accent: c_red, inset: 12pt, height: 5.55cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/gcs.svg", width: 0.8cm, height: 0.8cm)],
        [#hfont(size: 14.5pt, fill: c_ink)[3. Cloud Storage (GCS)]],
      )
      #v(5pt)
      #text(size: 12pt, fill: c_ink)[*ใช้ทำอะไร:* เก็บคลิปเสียงผู้เล่น + เสียงพากย์ 3× TTS + แคชเสียง Solo]
      #v(5pt)
      #text(size: 11.5pt, fill: c_muted)[*ทำไมไม่ส่งผ่าน API / Redis?* อัปตรงด้วย Signed PUT (1 MB) ไม่กิน RAM + ลบอัตโนมัติใน 24 ชม.]
    ],
    comic_card(accent: c_pink, inset: 12pt, height: 5.55cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/docker.svg", width: 0.8cm, height: 0.8cm)],
        [#hfont(size: 14.5pt, fill: c_ink)[4. Cloud Build + Secret Mgr]],
      )
      #v(5pt)
      #text(size: 12pt, fill: c_ink)[*ใช้ทำอะไร:* Build Alpine Non-Root, ย้าย DB อัตโนมัติ, แยกคีย์ Stg/Prod]
      #v(5pt)
      #text(size: 11.5pt, fill: c_muted)[*ทำไมต้องมี Canary Gate?* ตรวจ `/readyz` ก่อนสลับทราฟฟิก 100% — ถ้าพังเว็บจริงไม่ล่มตาม]
    ],
    comic_card(accent: c_green, inset: 12pt, height: 5.55cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/gcp-fn.svg", width: 0.8cm, height: 0.8cm)],
        [#hfont(size: 14.5pt, fill: c_ink)[5. Cloud Fn Gen 2 + Budget]],
      )
      #v(5pt)
      #text(size: 12pt, fill: c_ink)[*ใช้ทำอะไร:* เฝ้างบ ฿1,000 สั่งหยุด VM อัตโนมัติ + แจ้ง Discord 3 ช่อง]
      #v(5pt)
      #text(size: 11.5pt, fill: c_muted)[*ทำไมแยกเป็น Function?* แยกสิทธิ์ IAM เฉพาะ `vm_stopper` (`sa-ep-ops-fn`) ออกจาก API หลัก]
    ],
    comic_card(accent: c_gold, inset: 12pt, height: 5.55cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/upstash.svg", width: 0.8cm, height: 0.8cm)],
        [#hfont(size: 14.5pt, fill: c_ink)[6. Hybrid: Redis + Neon PG]],
      )
      #v(5pt)
      #text(size: 12pt, fill: c_ink)[*ใช้ทำอะไร:* Redis เก็บสถานะ/Lua (`<10ms`), Neon เก็บผู้ใช้/เหรียญ (`RLS`)]
      #v(5pt)
      #text(size: 11.5pt, fill: c_muted)[*ทำไมไม่ใช้ Cloud SQL?* ประหยัดค่าคงที่ ~฿2,100+/ด. แต่ใช้โปรโตคอลมาตรฐานสลับกลับได้ทันที]
    ],
  )
]

// ==================== SLIDE 6: LATENCY HIDING + AUTO-SCALE (3:35 - 4:30) ====================
#slide(
  kicker: "05 · DEEP DIVE #1 · ซ่อนความหน่วง & Auto-Scale",
  kicker_bg: c_blue,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "ซ่อนเวลา AI (~3.9 วิ) ใต้คลิป 15 วิ + สเกล Worker อัตโนมัติ 0→20",
  slot: "3:35–4:30 · Pipeline",
  num: "6 / 9",
  show_qr: true,
)[
  #v(0.05cm)
  #stage_monitor(
    title: "OVERLAPPED REPLAY-SCORING PIPELINE (3× LLM + 3× PARALLEL TTS) & GIL ISOLATION",
    badge: "0s WAIT · 3× VOICE",
    accent: c_amber,
    height: 7.5cm,
  )[
    #image("../diagrams/arch-concurrency-pipeline.svg", width: 100%, height: 7.4cm, fit: "contain")
  ]
  #v(0.2cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    gutter: 0.42cm,
    dark_card(accent: c_blue, inset: 8pt)[
      #hfont(size: 13pt, fill: c_gold)[Edge `0..20` · 5,000 conn] \
      #text(size: 10.5pt, fill: c_sub)[1-Sub Redis SSE + `MAX_SSE_PER_IP=300`]
    ],
    dark_card(accent: c_green, inset: 8pt)[
      #hfont(size: 13pt, fill: c_gold)[Worker `0..20` · 80 เทิร์นพร้อมกัน] \
      #text(size: 10.5pt, fill: c_sub)[ทดสอบจริงสเกล *0→7 เครื่องใน $<$9s* (฿0 Idle)]
    ],
    dark_card(accent: c_red, inset: 8pt)[
      #hfont(size: 13pt, fill: c_gold)[1-RTT EVALSHA Lua (-85–95%)] \
      #text(size: 10.5pt, fill: c_sub)[ลดคำสั่ง Redis & กันแย่งโควตาเกิน 0%]
    ],
  )
]

// ==================== SLIDE 7: LIVE DEMO (4:30 - 7:30) ====================
#page(fill: c_bg, margin: 0pt)[
  #show_ribbon
  #pad(left: 1.3cm, right: 1.3cm, top: 0.55cm, bottom: 0.7cm)[
    #grid(
      columns: (1.28fr, 0.92fr),
      gutter: 0.85cm,
      align: horizon,
      [
        #box(pill(bg: c_red, fg: rgb("#FFFFFF"), size: 10pt)[● LIVE DEMO · 4:30–7:30])
        #h(8pt)
        #box(pill(bg: c_gold, fg: c_ink, size: 10pt)[PRODUCTION · v1.3.0])
        #v(0.18cm)
        #hfont(size: 34pt, weight: "bold", fill: rgb("#FFFFFF"))[สาธิตระบบจริง ห้อง R301]
        #v(0.16cm)
        #block(width: 100%, fill: c_gold, radius: 11pt, inset: 9pt)[
          #text(font: ("Kanit", "IBM Plex Sans Thai"), size: 9.5pt, weight: "bold", fill: c_red)[ภารกิจแก้ตัวประจำรอบ · EPISODE R301]\
          #hfont(size: 16.5pt, weight: "bold", fill: c_ink)[“ไฟล์งานกลุ่มหายก่อนพรีเซนต์ 1 ชั่วโมง”]
        ]
        #v(0.22cm)
        #grid(
          columns: (1fr, 1fr),
          gutter: 9pt,
          comic_card(accent: c_blue, inset: 9pt)[
            #hfont(size: 12.5pt, fill: c_ink)[1. LOBBY (สแกน QR)] \
            #text(size: 10.8pt, fill: c_muted)[จำเลย 3 คน + เพื่อนทั้งห้องเป็นลูกขุน]
          ],
          comic_card(accent: c_amber, inset: 9pt)[
            #hfont(size: 12.5pt, fill: c_ink)[2. SABOTAGE (15s)] \
            #text(size: 10.8pt, fill: c_muted)[โยนการ์ดป่วนผ่าน Redis Lua Lock]
          ],
          comic_card(accent: c_red, inset: 9pt)[
            #hfont(size: 12.5pt, fill: c_ink)[3. RECORD (15s)] \
            #text(size: 10.8pt, fill: c_muted)[อัดเสียงสด / พิมพ์แก้ตัวส่ง GCS]
          ],
          comic_card(accent: c_green, inset: 9pt)[
            #hfont(size: 12.5pt, fill: c_ink)[4. SHOWTIME & VERDICT] \
            #text(size: 10.8pt, fill: c_muted)[Replay 15s + AI 3 ตัวพากย์ (0s รอ)]
          ],
        )
        #v(0.22cm)
        #dark_card(accent: c_red, inset: 8pt)[
          #text(size: 10.5pt, fill: rgb("#F8FAFC"))[
            #pill(bg: c_red, fg: rgb("#FFFFFF"), size: 8.5pt)[FALLBACK] #h(5pt)
            ไมค์ขัดข้อง $->$ พิมพ์แทน · ช้า $->$ ปุ่มลัด `S` `F` `M` `K` · Wi-Fi ล่ม $->$ 5G Hotspot
          ]
        ]
      ],
      [
        #comic_card(accent: c_gold, inset: 13pt)[
          #align(center)[
            #pill(bg: c_ink, fg: c_gold, size: 10pt)[สแกน QR เข้าเล่นบน Production จริง]
            #v(0.22cm)
            #block(
              fill: rgb("#FFFFFF"),
              radius: 12pt,
              stroke: 2pt + c_ink,
              inset: 8pt,
            )[
              #image("assets/qr-prod.svg", width: 6.0cm, height: 6.0cm)
            ]
            #v(0.2cm)
            #hfont(size: 13.5pt, weight: "bold", fill: c_ink)[Excuse Podium V3 · Live]
            #v(2pt)
            #text(size: 9.5pt, fill: c_muted)[`https://ep-web-766whykjgq-as.a.run.app`]
            #v(0.18cm)
            #pill(bg: c_green, fg: c_ink, size: 9.5pt)[เปิดด้วย Safari หรือ Chrome ได้ทันที]
          ]
        ]
      ],
    )
  ]
  #place(bottom + left)[
    #block(width: 29.7cm, height: 0.85cm, fill: rgb("#0D0B0A"), stroke: (top: 1.5pt + c_gold))[
      #pad(left: 1.3cm, right: 1.3cm, top: 0.18cm)[
        #grid(
          columns: (1fr, auto),
          align: horizon,
          [#text(size: 10pt, fill: c_sub)[*EXCUSE PODIUM V3* · Live Production Demo (`ep-web` + `ep-api` + `ep-worker-http`)]],
          [#pill(bg: c_gold, fg: c_ink, size: 9.5pt)[7 / 9]],
        )
      ]
    ]
  ]
]

// ==================== SLIDE 8: 3 REAL CLOUD FAILURES -> ROOT-CAUSE FIXES (7:30 - 8:45) ====================
#slide(
  kicker: "06 · DEEP DIVE #2 · ปัญหาจริงที่เจอบน GCP & การแก้ถึงต้นตอ",
  kicker_bg: c_red,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "3 ปัญหาจริงจากการ Deploy บน GCP ที่เราสืบหาต้นตอและแก้จนผ่าน 100%",
  slot: "7:30–8:45 · Cloud RCA",
  num: "8 / 9",
  show_qr: true,
)[
  #v(0.2cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    gutter: 0.5cm,
    comic_card(accent: c_red, inset: 14pt, height: 10.7cm)[
      #pill(bg: c_red, fg: rgb("#FFFFFF"), size: 9.5pt)[CASE 1 · NETWORKING]
      #v(8pt)
      #hfont(size: 16.5pt, fill: c_ink)[Tailscale บน Cloud Run\ ล่ม 0/20 กับ Redis]
      #v(9pt)
      #text(size: 12.5pt, fill: c_ink)[*สาเหตุที่วัดเจอ:*\ gVisor Netstack มีปัญหา IPv6 MTU 1360 ทำแพ็กเก็ต Redis 5.7 KB หลุดทั้งหมด (แต่ PG $<$200 B ผ่าน 20/20)]
      #v(10pt)
      #block(fill: rgb("#FEF2F2"), stroke: 1pt + rgb("#FECACA"), radius: 8pt, inset: 9pt, width: 100%)[
        #text(size: 12pt, weight: "bold", fill: c_red)[วิธีแก้ & ผลลัพธ์:]\
        #text(size: 11.8pt, fill: c_ink)[สลับไป Upstash + Neon ผ่าน *env เท่านั้น (ไม่แก้โค้ด)* → ผ่าน 100%, RTT ลดเหลือ *3 ms*]
      ]
    ],
    comic_card(accent: c_blue, inset: 14pt, height: 10.7cm)[
      #pill(bg: c_blue, fg: rgb("#FFFFFF"), size: 9.5pt)[CASE 2 · AUTO-SCALE & IAM]
      #v(8pt)
      #hfont(size: 16.5pt, fill: c_ink)[ติดโควตา 20 vCPU,\ GFE /healthz และ GCS 403]
      #v(9pt)
      #text(size: 12.5pt, fill: c_ink)[*สาเหตุที่วัดเจอ:*\ Free Trial จำกัด 20 vCPU/Service, GFE จอง `/healthz`, และ `sa-ep-worker` มีแค่สิทธิ์อ่านบน GCS]
      #v(10pt)
      #block(fill: rgb("#EFF6FF"), stroke: 1pt + rgb("#BFDBFE"), radius: 8pt, inset: 9pt, width: 100%)[
        #text(size: 12pt, weight: "bold", fill: c_blue)[วิธีแก้ & ผลลัพธ์:]\
        #text(size: 11.8pt, fill: c_ink)[จูน 1 vCPU×20 + เปิด `/readyz` + ให้สิทธิ์ `objectUser` → สเกลจริง *0→7 ใน $<$9s* · GCS *200 OK*]
      ]
    ],
    comic_card(accent: c_amber, inset: 14pt, height: 10.7cm)[
      #pill(bg: c_amber, fg: c_ink, size: 9.5pt)[CASE 3 · FINOPS & OPS-FN]
      #v(8pt)
      #hfont(size: 16.5pt, fill: c_ink)[แจ้งเตือนงบสแปมทุก 25 นาที\ และ Cloud Fn OOM]
      #v(9pt)
      #text(size: 12.5pt, fill: c_ink)[*สาเหตุที่วัดเจอ:*\ GCP Billing ส่ง Pub/Sub ซ้ำทุก 25 นาที + Buildpacks แคชไฟล์เก่า + Import SDK หนักเกิน RAM]
      #v(10pt)
      #block(fill: rgb("#FFFBEB"), stroke: 1pt + rgb("#FDE68A"), radius: 8pt, inset: 9pt, width: 100%)[
        #text(size: 12pt, weight: "bold", fill: rgb("#B45309"))[วิธีแก้ & ผลลัพธ์:]\
        #text(size: 11.8pt, fill: c_ink)[Lazy Import + เก็บสถานะงบรายเดือนบน GCS → บล็อกสแปมใน *0.48 s* · *0 OOM*]
      ]
    ],
  )
]

// ==================== SLIDE 9: VERIFIED CLOUD PROOF & 3-LENS SUMMARY (8:45 - 10:00) ====================
#slide(
  kicker: "07 · VERIFIED CLOUD PROOF & 3-LENS SDA SUMMARY",
  kicker_bg: c_gold,
  assertion: "พิสูจน์จริงบน GCP (0→7 Auto-Scale · 534 VU 0% 5xx · งบ ≤ ฿1,000) ครบ 3 แกน",
  slot: "8:45–10:00 · Summary",
  num: "9 / 9",
)[
  #v(0.08cm)
  #grid(
    columns: (1fr, 1fr, 1fr, 1fr),
    gutter: 0.38cm,
    dark_card(accent: c_green, inset: 9pt)[
      #hfont(size: 18.5pt, fill: c_green)[0 → 7 เครื่อง] \
      #text(size: 10pt, fill: c_sub)[Auto-Scale จริงใน $<$9s (เพดาน 20)]
    ],
    dark_card(accent: c_blue, inset: 9pt)[
      #hfont(size: 18.5pt, fill: c_gold)[0.00% 5xx] \
      #text(size: 10pt, fill: c_sub)[k6 534 VU · Burst p95 368.6 ms]
    ],
    dark_card(accent: c_amber, inset: 9pt)[
      #hfont(size: 18.5pt, fill: c_amber)[$<=$ ฿1,000] \
      #text(size: 10pt, fill: c_sub)[4-Tier FinOps · ฿0 Idle · Auto-Stop]
    ],
    dark_card(accent: c_pink, inset: 9pt)[
      #hfont(size: 18.5pt, fill: rgb("#FFFFFF"))[0 / 0 · 1,268] \
      #text(size: 10pt, fill: c_sub)[Trivy 0/0 · FORCE RLS · Tests ผ่าน]
    ],
  )
  #v(0.28cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    gutter: 0.45cm,
    comic_card(accent: c_blue, inset: 12pt, height: 6.25cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#box(radius: 8pt, clip: true, image("assets/judge-pae.png", width: 1.15cm, height: 1.15cm))],
        [#pill(bg: c_blue, fg: rgb("#FFFFFF"), size: 8pt)[CLOUD & FINOPS]\ #hfont(size: 16pt, fill: c_ink)[Cloud Technology]],
      )
      #v(7pt)
      #text(size: 12.2pt, fill: c_ink)[
        • Serverless Edge `0..20` + Worker OIDC `0..20`\
        #v(5pt)
        • Terraform IaC 95+ + 4 Least-Privilege SAs\
        #v(5pt)
        • Env Failover + Break-Even 300–500/วัน
      ]
    ],
    comic_card(accent: c_amber, inset: 12pt, height: 6.25cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#box(radius: 8pt, clip: true, image("assets/judge-joke.png", width: 1.15cm, height: 1.15cm))],
        [#pill(bg: c_amber, fg: c_ink, size: 8pt)[OS & CONCURRENCY]\ #hfont(size: 16pt, fill: c_ink)[Operating Systems]],
      )
      #v(7pt)
      #text(size: 12.2pt, fill: c_ink)[
        • Redis ZSET Timer + 1-RTT EVALSHA Lua\
        #v(5pt)
        • ThreadPool (I/O) vs ProcessPool (GIL)\
        #v(5pt)
        • ป้องกัน 5 ชั้น + PostgreSQL FORCE RLS (26)
      ]
    ],
    comic_card(accent: c_pink, inset: 12pt, height: 6.25cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#box(radius: 8pt, clip: true, image("assets/judge-gossip.png", width: 1.15cm, height: 1.15cm))],
        [#pill(bg: c_pink, fg: rgb("#FFFFFF"), size: 8pt)[PIPELINE & AI]\ #hfont(size: 16pt, fill: c_ink)[Computer Arch.]],
      )
      #v(7pt)
      #text(size: 12.2pt, fill: c_ink)[
        • Overlapped Replay-Scoring (0 วิรอ)\
        #v(5pt)
        • 3× Parallel LLM + 3× Parallel TTS → GCS\
        #v(5pt)
        • AI Circuit Breaker (L0→L2) & 4-Tier Failover
      ]
    ],
  )
  #v(0.28cm)
  #block(width: 100%, fill: c_gold, radius: 10pt, stroke: (bottom: 3.5pt + c_red), inset: 9pt)[
    #grid(
      columns: (auto, 1fr),
      gutter: 12pt,
      align: horizon,
      [#hfont(size: 16.5pt, weight: "bold", fill: c_ink)[ขอบคุณครับ · พร้อมรับคำถาม (Q&A 5 นาที)]],
      [#align(right)[#pill(bg: c_ink, fg: c_gold, size: 9pt)[Appendix A1–A7: gVisor · Sec · Cost · CI/CD · 6 Modes · ADRs · SDA Map]]],
    )
  ]
]

// ==================== APPENDIX A1: EMPIRICAL TAILSCALE BENCHMARK ====================
#slide(
  kicker: "APPENDIX A1 · Q&A REFERENCE (EMPIRICAL CLOUD EXPERIMENT)",
  kicker_bg: c_red,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "ผลวัดบน Cloud Run เผย gVisor MTU 1360 — สลับฐานข้อมูลผ่าน env โดยไม่แก้โค้ด",
  slot: "Q&A · Cloud Benchmark",
  num: "A1",
)[
  #v(0.08cm)
  #stage_monitor(
    title: "EMPIRICAL gVISOR TAILSCALE BENCHMARK & ZERO-CODE FAILOVER",
    badge: "20/20 PG · 0/20 REDIS",
    accent: c_red,
    height: 9.7cm,
  )[
    #image("../diagrams/arch-tailscale-experiment.svg", width: 100%, height: 9.6cm, fit: "contain")
  ]
]

// ==================== APPENDIX A2: 5-LAYER SECURITY & LIVE VERIFICATION ====================
#slide(
  kicker: "APPENDIX A2 · Q&A REFERENCE (SECURITY & LIVE PROOF)",
  kicker_bg: c_green,
  kicker_fg: c_ink,
  assertion: "ป้องกันอินพุตสาธารณะ 5 ชั้น พร้อมผลยืนยันบน Production v1.3.0",
  slot: "Q&A · Security & Load",
  num: "A2",
)[
  #v(0.05cm)
  #stage_monitor(
    title: "DEFENSE-IN-DEPTH PIPELINE (5 SECURITY LAYERS FOR PUBLIC ROOMS)",
    badge: "5 LAYERS · TRIVY 0/0",
    accent: c_blue,
    height: 4.35cm,
  )[
    #image("../diagrams/arch-security-flow.svg", width: 100%, height: 4.25cm, fit: "contain")
  ]
  #v(0.22cm)
  #grid(
    columns: (1.55fr, 0.95fr),
    gutter: 0.45cm,
    align: horizon,
    comic_card(accent: c_green, inset: 10pt)[
      #text(size: 10pt, weight: "bold", fill: c_ink)[EMPIRICAL CLOUD VERIFICATION · v1.3.0 (GCP asia-southeast1)]
      #v(4pt)
      #text(size: 10.8pt, fill: c_ink)[
        • *Auto-Scale:* `ep-worker-http` สเกล *0→7 เครื่องใน $<$9s* (16/16 `204`, GCS TTS `200 OK`, ฿0 Idle)\
        #v(2.5pt)
        • *Load & Burst:* k6 534 VU (*0.00% 5xx*) · 30 VU p95 *186.9 ms* · Prod Burst p95 *368.6 ms*\
        #v(2.5pt)
        • *Security & RLS:* Private OIDC (*403* Unauth) · Trivy *0/0* · FORCE RLS CI Gate (*26* migrations)\
        #v(2.5pt)
        • *Live Ops:* Auto-Migrate · Stripe Live · Web Push *VAPID ON* · `ops-fn` Dedupe *0.48 s*
      ]
    ],
    [
      #grid(
        columns: (1fr,),
        row-gutter: 6pt,
        dark_card(accent: c_green, inset: 8pt)[
          #hfont(size: 16pt, fill: c_green)[0 → 7] #h(8pt) #text(size: 10.5pt, fill: rgb("#FFFFFF"))[Auto-Scale ใน $<$9s (เพดาน 20)]
        ],
        dark_card(accent: c_blue, inset: 8pt)[
          #hfont(size: 16pt, fill: c_gold)[186.9 ms] #h(8pt) #text(size: 10.5pt, fill: rgb("#FFFFFF"))[k6 p95 · 534 VU 0.00% 5xx]
        ],
        dark_card(accent: c_gold, inset: 8pt)[
          #hfont(size: 16pt, fill: c_gold)[1,268] #h(8pt) #text(size: 10.5pt, fill: rgb("#FFFFFF"))[Tests (Vitest + 125 Pytest)]
        ],
      )
    ],
  )
]

// ==================== APPENDIX A3: FINOPS BREAK-EVEN & 4-TIER BUDGET ====================
#slide(
  kicker: "APPENDIX A3 · Q&A REFERENCE (FINOPS & BREAK-EVEN)",
  kicker_bg: c_gold,
  assertion: "Serverless ถูกสุดช่วงเริ่ม ส่วน Proxmox คุ้มเมื่อเกิน 300–500 ห้อง/วัน",
  slot: "Q&A · Cost & FinOps",
  num: "A3",
)[
  #v(0.05cm)
  #stage_monitor(
    title: "FINOPS BREAK-EVEN CURVE & 4-LAYER BUDGET GUARDRAILS",
    badge: "HARD CAP ฿1,000",
    accent: c_gold,
    height: 8.2cm,
  )[
    #image("../diagrams/arch-cost-breakeven.svg", width: 100%, height: 8.1cm, fit: "contain")
  ]
  #v(0.15cm)
  #dark_card(accent: c_amber, inset: 7pt)[
    #align(center)[
      #text(size: 10.5pt, fill: rgb("#F8FAFC"))[*ความโปร่งใสด้านต้นทุน:* GCE Proxmox VM ปิดอยู่ (฿0/ชม. + Auto-Stop 22:00 น.) · ปิด External Cloud LB (~฿630/ด.) ใช้ Built-in GFE ฟรีแทน]
    ]
  ]
]

// ==================== APPENDIX A4: ZERO-DOWNTIME CI/CD & 3-CHANNEL DISCORD OPS ====================
#slide(
  kicker: "APPENDIX A4 · Q&A REFERENCE (DEVOPS & OBSERVABILITY)",
  kicker_bg: c_blue,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "ไปป์ไลน์ CI/CD ไร้ช่วงหยุดระบบ (Auto-Migrate + Canary Gate) และ Discord Ops 3 ช่อง",
  slot: "Q&A · CI/CD & Ops",
  num: "A4",
)[
  #v(0.06cm)
  #stage_monitor(
    title: "ZERO-DOWNTIME CI/CD PIPELINE, AUTO-MIGRATE JOB & 3-CHANNEL DISCORD OPS",
    badge: "CLOUD BUILD · DEDUPE 0.48s",
    accent: c_blue,
    height: 9.7cm,
  )[
    #image("../diagrams/arch-cicd-ops-pipeline.svg", width: 100%, height: 9.6cm, fit: "contain")
  ]
]

// ==================== APPENDIX A5: ALL 6 PLAY MODES & AUTO-SCALING CAPACITY ====================
#slide(
  kicker: "APPENDIX A5 · Q&A REFERENCE (PLAY MODES & CAPACITY MATRIX)",
  kicker_bg: c_pink,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "รองรับครบทั้ง 6 โหมดการเล่น พร้อมกำลัง Auto-Scale จริงบน Production v1.3.0",
  slot: "Q&A · Modes & Scale",
  num: "A5",
)[
  #v(0.18cm)
  #stage_table(
    columns: (1.15fr, 1.7fr, 1.25fr, 1.35fr),
    align: (left, left, center, left),
    accent: c_pink,
    [โหมดการเล่น], [รูปแบบเกมและฟีเจอร์หลัก], [Auto-Scale Path], [กำลังรองรับจริง (v1.3.0)],
    [*1. Party Classroom*], [จอโปรเจกเตอร์กลาง + 3 จำเลย + ลูกขุนป่วน/โหวต + 3× Parallel TTS], [Edge `0..20` + Worker OIDC `0..20`], [100–300 ห้องพร้อมกัน (80 เทิร์นพร้อมกัน · สูงสุด 64 คน/ห้อง · 300/IP)],
    [*2. Online / Duo-Duel*], [เล่นข้ามจอ 1v1 / 2v2 / 3 คน + กรรมการสายปั่น + โปสเตอร์มีม 9:16], [Edge `0..20` + Worker OIDC `0..20`], [ใช้ไปป์ไลน์เดียวกับ Party · Redis Lua 1-RTT + SSE 1-Sub Fan-out],
    [*3. Solo Interactive*], [นิยายบทบาทสมมติ 100+ ตอน (มีตัวเลือก/สายเรื่อง/เสียงพากย์)], [`ep-api` `0..20` + GCS Voice Cache], [500–2,000+ คนพร้อมกัน · แคชเสียงบน GCS (`$0` เมื่อเล่นซ้ำ)],
    [*4. Creator Studio*], [แต่งเรื่อง AI + วาดภาพ + โคลนเสียง Soniox + เติมเหรียญ Stripe Live], [`API_ROLE=studio` + Outbox], [แยกโหลดหนักออกจากห้องปาร์ตี้ได้ทันที · คืนเหรียญอัตโนมัติถ้าล้มเหลว],
    [*5. Mega-Room (Ready)*], [ผู้ชมจำนวนมาก (อีเวนต์/สตรีมเมอร์) แยก Stage ออกจาก Audience], [`roomShardRouter` + HLL], [โค้ดและเทสต์พร้อมรองรับ 5,000+ ผู้ชม/ห้อง (สลับเปิดเมื่อเกิน 64 คน)],
    [*6. Live Talk (EXT)*], [โทรคุยสด 2 ทางกับ AI ผ่าน LiveKit Cloud SFU + Outbound Agent], [Discord-Stage (`LIVE_MODE`)], [อัตโนมัติ $<=$50 คนใช้ WebRTC ($<$300ms) / $>$50 คนใช้ LL-HLS],
  )
]

// ==================== APPENDIX A6: KEY ADRs & 4-LEVEL LLM FAILOVER ====================
#slide(
  kicker: "APPENDIX A6 · Q&A REFERENCE (ADRs & AI FAILOVER)",
  kicker_bg: c_blue,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "การตัดสินใจออกแบบหลัก (ADRs) และสายโซ่สลับผู้ให้บริการ LLM 4 ชั้น",
  slot: "Q&A · ADRs & AI",
  num: "A6",
)[
  #v(0.15cm)
  #grid(
    columns: (1.42fr, 0.92fr),
    gutter: 0.55cm,
    stage_table(
      columns: (0.95fr, 1.35fr, 1.35fr),
      align: left,
      accent: c_blue,
      [ประเด็น], [แนวทางที่เลือก], [เหตุผลหลัก (Why Not Alternative)],
      [*Cloud Compute*], [Cloud Run Edge `0..20` + Worker OIDC Push `0..20`], [฿0 ตอนว่าง + Auto-Scale `<9s` แทน GKE/VM 24 ชม.],
      [*Load Balancer*], [Built-in GFE ฟรี + Terraform flag `enable_cloud_lb`], [ประหยัด ~฿630/ด. เปิด GLB/WAF เฉพาะเมื่อต้องการ],
      [*Datastore*], [Neon PG 16 + Upstash Redis (มาตรฐาน TLS)], [ประหยัด ~฿2,100+/ด. แทน Cloud SQL + หนี gVisor MTU],
      [*Queue Tiering*], [Redis Lua (State `<10ms`) + Pub/Sub (AI Push & Ops)], [แยกความหน่วงต่ำออกจากงาน AI burst & IAM ตัดงบ],
      [*Auth & Audio*], [Host OAuth · ผู้เล่น HMAC · ไมค์ 15s + ลำโพงเดียว], [เข้าห้องทันทีไม่สร้างบัญชีขยะ + กันเสียงหอนห้อง R301],
    ),
    [
      #comic_card(accent: c_pink, inset: 11pt)[
        #hfont(size: 15.5pt, fill: c_ink)[4-Level LLM Failover]
        #v(6pt)
        #text(size: 11.8pt, fill: c_ink)[
          #pill(bg: c_blue, fg: rgb("#FFFFFF"), size: 8.5pt)[1] *Primary:* OpenRouter `gemini-3.1-flash-lite`\
          #v(5pt)
          #pill(bg: c_amber, fg: c_ink, size: 8.5pt)[2] *Cross-Vendor:* OpenRouter `claude-haiku-5.5`\
          #v(5pt)
          #pill(bg: c_green, fg: c_ink, size: 8.5pt)[3] *Direct Backup:* Google `gemini-3.5-flash-lite`\
          #v(5pt)
          #pill(bg: c_red, fg: rgb("#FFFFFF"), size: 8.5pt)[4] *Local Fallback:* บทพูดสำรอง (4.5s timeout)
        ]
      ]
      #v(0.22cm)
      #dark_card(accent: c_gold, inset: 11pt)[
        #hfont(size: 14.5pt, fill: c_gold)[ความเร่งไปป์ไลน์ & Full Master Map]
        #v(5pt)
        #text(size: 11.2pt, fill: rgb("#F8FAFC"))[
          • Sequential: $3 times 2.0"s" + 3 times 1.4"s" = 10.2"s"$\
          • Overlapped Parallel: $approx 3.9"s"$ ใต้คลิป 15s (เหลือ margin $> 10"s"$)\
          • แผนภาพละเอียด 6 ชั้น & C4 L2 ดูใน `README.md`
        ]
      ]
    ],
  )
]

// ==================== APPENDIX A7: 240-229 SDA RUBRIC MAPPING ====================
#slide(
  kicker: "APPENDIX A7 · Q&A REFERENCE (240-229 SDA RUBRIC MAP)",
  kicker_bg: c_gold,
  assertion: "การเชื่อมโยงองค์ประกอบระบบกับเกณฑ์รายวิชา 240-229 SDA (Cat I–VI) ครบทุกหมวด",
  slot: "Q&A · Course Alignment",
  num: "A7",
)[
  #v(0.15cm)
  #stage_table(
    columns: (1.1fr, 2.25fr, 1.35fr),
    align: (left, left, center),
    accent: c_green,
    [หมวดเกณฑ์ SDA], [องค์ประกอบที่ส่งมอบจริงในคลังโค้ดและ GCP], [สถานะหลักฐาน (`v1.3.0`)],
    [*Cat I · Cloud & Serverless*], [Cloud Run (`web/api` 0..20 + `ep-worker-http` 0..20 + migrate Job), Cloud Build CD, GCS 3× TTS, `ops-fn` v3], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Live · 0→7 Scale ($<$9s)]],
    [*Cat II · IaC & Hybrid*], [Terraform (95+ resources + Gated CDN/LB), Alpine Docker, KEDA 1..12 YAML, Tailscale Spike], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Applied · Tailscale 20/20]],
    [*Cat III · Event-Driven*], [1-Sub SSE, Outbox (026), Pub/Sub OIDC Push + Eventarc + DLQ 5×, Web Push VAPID ON], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Live · 534 VU (0% 5xx)]],
    [*Cat IV · Security & Ops*], [FORCE RLS CI Gate (26 migrations), 4 SAs, Private OIDC (`403`), Trivy `0/0`, `traceparent`, 3-Ch Discord], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Trivy 0/0 · Dedupe 0.48s]],
    [*Cat V · Parallel & Cost*], [EVALSHA Lua (-85–95%), 3× LLM + 3× TTS ThreadPool, ProcessPool, Circuit Breaker, Cap ฿1,000], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[1,268 Tests · ฿0 Idle]],
    [*Cat VI · Others & Scale*], [Upstash (`3ms`), Lazy i18n (`19 KB` gz), Stripe Live, Mega-Room HLL, LL-HLS Stage, LiveKit 60 VU], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Live Burst p95 368.6 ms]],
  )
  #v(0.28cm)
  #block(width: 100%, fill: c_gold, radius: 10pt, stroke: (bottom: 3.5pt + c_red), inset: 9pt)[
    #align(center)[
      #text(size: 12pt, weight: "bold", fill: c_ink)[
        Production `v1.3.0` (`https://ep-web-766whykjgq-as.a.run.app`) พร้อมใช้งานจริงแล้ว · ซ้อมห้อง R301 (`4 ม.ค.`) $->$ นำเสนอจริง (`5 ม.ค.`)
      ]
    ]
  ]
]
