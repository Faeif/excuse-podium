// Excuse Podium V3 — 240-229 Software Defined Architecture Presentation
// Cloud-Architecture & Staff-SWE Scaling Edition (v1.3.0 · 10 Main Slides + 6 Q&A Appendices = 16 Pages)
// Sitcom Stage Dark-Card Aesthetic · Real Scannable Prod QR · Kanit + IBM Plex Sans Thai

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
#let c_purple  = rgb("#A855F7")

#set page(
  width: 29.7cm,
  height: 16.706cm, // True 16:9 widescreen
  margin: 0pt,
  fill: c_bg,
)

#set text(
  font: ("IBM Plex Sans Thai", "Kanit", "Helvetica"),
  size: 13.5pt,
  fill: c_ink,
  lang: "th",
)

#set par(leading: 0.54em)

// Bold Thai display headline (Kanit)
#let hfont(size: 24pt, weight: "bold", fill: rgb("#FFFFFF"), body) = text(
  font: ("Kanit", "IBM Plex Sans Thai"),
  size: size,
  weight: weight,
  fill: fill,
  body,
)

// Pill badge
#let pill(bg: c_gold, fg: c_ink, size: 9.5pt, body) = box(
  fill: bg,
  radius: 999pt,
  inset: (x: 9.5pt, y: 3.2pt),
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
#let comic_card(accent: c_blue, inset: 11pt, height: auto, fill: c_cream, body) = block(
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
#let dark_card(accent: c_gold, inset: 10pt, height: auto, body) = block(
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
#let stage_monitor(title: "", badge: "", accent: c_blue, height: 9.8cm, body) = block(
  width: 100%,
  breakable: false,
  fill: rgb("#FFFFFF"),
  radius: 13pt,
  stroke: (bottom: 4.5pt + accent, right: 3pt + accent, top: 1.5pt + rgb("#334155"), left: 1.5pt + rgb("#334155")),
  clip: true,
)[
  #block(width: 100%, fill: rgb("#111318"), inset: (x: 12pt, y: 5.5pt))[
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
      [#text(font: ("Kanit", "IBM Plex Sans Thai"), size: 9.8pt, weight: "bold", fill: rgb("#F8FAFC"), tracking: 0.04em)[#title]],
      if badge != "" { [#pill(bg: accent, fg: if accent == c_gold or accent == c_green { c_ink } else { rgb("#FFFFFF") }, size: 8.5pt)[#badge]] } else { [] },
    )
  ]
  #pad(x: 8pt, y: 5pt)[
    #align(center + horizon)[#block(height: height)[#body]]
  ]
]

// Compact live Production QR chip for top-right header
#let corner_qr = block(
  fill: c_cream,
  radius: 10pt,
  stroke: (bottom: 3pt + c_gold, right: 2pt + c_gold, top: 1pt + c_gold, left: 1pt + c_gold),
  inset: (x: 7pt, y: 4pt),
)[
  #grid(
    columns: (auto, auto),
    gutter: 7pt,
    align: horizon,
    [#image("assets/qr-prod.svg", width: 1.1cm, height: 1.1cm)],
    [
      #text(font: ("Kanit", "IBM Plex Sans Thai"), size: 9.2pt, weight: "bold", fill: c_ink)[สแกนเล่นจริง]\
      #text(size: 8.2pt, fill: c_muted)[Prod · v1.3.1]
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
  show_qr: false,
  body,
) = page(fill: c_bg, margin: 0pt)[
  #show_ribbon
  #pad(left: 1.1cm, right: 1.1cm, top: 0.34cm, bottom: 0.25cm)[
    #grid(
      columns: if show_qr { (1fr, auto) } else { (1fr,) },
      gutter: 0.4cm,
      align: horizon,
      [
        #pill(bg: kicker_bg, fg: kicker_fg, size: 8.8pt)[#kicker]
        #v(3.5pt)
        #hfont(size: 17.6pt, weight: "bold", fill: rgb("#FFFFFF"))[#assertion]
      ],
      if show_qr { corner_qr },
    )
    #v(0.18cm)
    #body
  ]
  #place(bottom + left, dx: 0cm, dy: 0cm)[
    #block(width: 29.7cm, height: 0.9cm, fill: rgb("#0D0B0A"), stroke: (top: 1.5pt + c_gold))[
      #pad(left: 1.15cm, right: 1.15cm, top: 0.19cm)[
        #grid(
          columns: (1fr, auto, auto),
          gutter: 12pt,
          align: horizon,
          [#text(size: 9.8pt, fill: c_sub)[*EXCUSE PODIUM V3* · 240-229 Software Defined Architecture · กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส]],
          [#text(size: 9.8pt, weight: "bold", fill: c_gold)[#slot]],
          [#pill(bg: c_gold, fg: c_ink, size: 9.2pt)[#num]],
        )
      ]
    ]
  ]
]

// Styled cream table
#let stage_table(columns: (), align: left, accent: c_blue, text_size: 11pt, inset_y: 6.8pt, ..cells) = block(
  width: 100%,
  breakable: false,
  fill: c_cream,
  radius: 13pt,
  stroke: (bottom: 5pt + accent, right: 3.5pt + accent, top: 1.5pt + accent, left: 1.5pt + accent),
  clip: true,
)[
  #table(
    columns: columns,
    align: align,
    inset: (x: 9pt, y: inset_y),
    stroke: (x, y) => (bottom: if y == 0 { 2pt + c_ink } else { 0.6pt + rgb("#CBD5E1") }),
    fill: (_, row) => if row == 0 { rgb("#181512") } else if calc.odd(row) { c_cream } else { rgb("#F8F4E8") },
    ..cells.pos().enumerate().map(((i, cell)) => {
      let cols = columns.len()
      if i < cols {
        text(font: ("Kanit", "IBM Plex Sans Thai"), size: text_size + 0.4pt, weight: "bold", fill: c_gold)[#cell]
      } else {
        text(size: text_size, fill: c_ink)[#cell]
      }
    }),
  )
]

// ==================== SLIDE 1: OPENING COVER (0:00 - 0:20) ====================
#page(fill: c_bg, margin: 0pt)[
  #show_ribbon
  #pad(left: 1.3cm, right: 1.3cm, top: 0.85cm, bottom: 0.9cm)[
    #grid(
      columns: (1.28fr, 0.97fr),
      gutter: 0.9cm,
      align: horizon,
      [
        #box(pill(bg: c_red, fg: rgb("#FFFFFF"), size: 10pt)[● LIVE ON GCP · ASIA-SOUTHEAST1])
        #h(8pt)
        #box(pill(bg: c_bg2, fg: c_gold, size: 10pt)[240-229 SDA · SEC 02])
        #v(0.42cm)
        #hfont(size: 46pt, weight: "bold", fill: c_gold)[EXCUSE PODIUM] #h(6pt) #box(baseline: -12pt, pill(bg: c_red, fg: rgb("#FFFFFF"), size: 12pt)[v1.3.1])
        #v(0.28cm)
        #comic_card(accent: c_blue, inset: 13pt)[
          #hfont(size: 16.8pt, weight: "bold", fill: c_ink)[
            สถาปัตยกรรมแพลตฟอร์มความบันเทิง AI หลายโหมดบน Google Cloud\
            แบบ Serverless Auto-Scale · Redis/DB Scaling & Cost Algorithms
          ]
        ]
        #v(0.45cm)
        #dark_card(accent: c_gold, inset: 13pt)[
          #text(font: ("Kanit", "IBM Plex Sans Thai"), size: 12.2pt, weight: "bold", fill: c_gold)[กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส · ภาควิชาวิศวกรรมคอมพิวเตอร์ ม.อ.]
          #v(8pt)
          #grid(
            columns: (1fr, 1fr, 1fr),
            gutter: 10pt,
            [#text(size: 11.8pt, weight: "bold", fill: rgb("#FFFFFF"))[มูฮัมหมัดฟาอีฟ ยามา]\ #text(size: 10.2pt, fill: c_dim)[6810110498]],
            [#text(size: 11.8pt, weight: "bold", fill: rgb("#FFFFFF"))[มนัสธีร์ วิไลรัตน์]\ #text(size: 10.2pt, fill: c_dim)[6810110275]],
            [#text(size: 11.8pt, weight: "bold", fill: rgb("#FFFFFF"))[วุริศ เพชรแก้ว]\ #text(size: 10.2pt, fill: c_dim)[6810110318]],
          )
        ]
      ],
      [
        #dark_card(accent: c_gold, inset: 9pt)[
          #image("../report/assets/screen-showtime.jpg", width: 100%)
          #v(8pt)
          #grid(
            columns: (1fr, auto),
            align: horizon,
            [#text(font: ("Kanit", "IBM Plex Sans Thai"), size: 11.8pt, weight: "bold", fill: rgb("#FFFFFF"))[6 Modes · 1 Cloud Platform]],
            [#pill(bg: c_green, fg: c_ink, size: 9.2pt)[10 MIN + 5 MIN Q&A]],
          )
        ]
        #v(0.32cm)
        #align(center)[
          #text(size: 10.2pt, fill: c_sub)[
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
          [#text(size: 10pt, fill: c_sub)[Production: `https://ep-web-766whykjgq-as.a.run.app` · GitHub: `github.com/Faeif/excuse-podium`]],
          [#pill(bg: c_gold, fg: c_ink, size: 9.5pt)[1 / 10]],
        )
      ]
    ]
  ]
]

// ==================== SLIDE 2: FULL PLATFORM OVERVIEW (0:20 - 1:15) ====================
#slide(
  kicker: "01 · PLATFORM OVERVIEW · ทั้งแอปมีอะไรบ้าง (6 โหมดบนเอนจินเดียว)",
  kicker_bg: c_gold,
  assertion: "ไม่ใช่แค่เกมห้องเรียน — แต่คือแพลตฟอร์ม AI 6 โหมดที่ท้าทายการ Scale ต่างกัน",
  slot: "0:20–1:15 · Platform",
  num: "2 / 10",
  show_qr: true,
)[
  #v(0.06cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    rows: (4.95cm, 4.95cm),
    gutter: 0.34cm,
    comic_card(accent: c_blue, inset: 9.5pt, height: 4.92cm)[
      #pill(bg: c_blue, fg: rgb("#FFFFFF"), size: 8.2pt)[MODE 1 · PARTY CLASSROOM]
      #v(4pt)
      #hfont(size: 13.8pt, fill: c_ink)[เล่นทีม 2 หน้าจอ (3–64+ คน)]
      #v(3pt)
      #text(size: 10.8pt, fill: c_muted)[จอโปรเจกเตอร์กลาง + เพื่อนสแกน QR โยนการ์ดป่วน/โหวต + AI 3 ตัวพากย์เสียงครบ]\
      #v(4pt)
      #text(size: 10pt, weight: "bold", fill: c_blue)[โจทย์: แย่งกดพร้อมกัน (Race) & SSE Fan-out]
    ],
    comic_card(accent: c_amber, inset: 9.5pt, height: 4.92cm)[
      #pill(bg: c_amber, fg: c_ink, size: 8.2pt)[MODE 2 · ONLINE / DUO-DUEL]
      #v(4pt)
      #hfont(size: 13.8pt, fill: c_ink)[ดวลออนไลน์ข้ามจอ (1v1 · 2v2)]
      #v(3pt)
      #text(size: 10.8pt, fill: c_muted)[เล่นกับเพื่อนทางไกลบนมือถือ กรรมการ AI สายปั่นตัดสินสด พร้อมโปสเตอร์มีม 9:16]\
      #v(4pt)
      #text(size: 10pt, weight: "bold", fill: rgb("#B45309"))[โจทย์: State ซิงก์ $<$10ms & Async AI Queue]
    ],
    comic_card(accent: c_green, inset: 9.5pt, height: 4.92cm)[
      #pill(bg: c_green, fg: c_ink, size: 8.2pt)[MODE 3 · SOLO INTERACTIVE]
      #v(4pt)
      #hfont(size: 13.8pt, fill: c_ink)[นิยาย AI 100+ ตอน (มีเสียงพากย์)]
      #v(3pt)
      #text(size: 10.8pt, fill: c_muted)[เล่นเดี่ยวเลือกสายเรื่อง คุยกับตัวละคร AI มีเสียงพากย์และระบบบันทึกความคืบหน้า/ฟีด]\
      #v(4pt)
      #text(size: 10pt, weight: "bold", fill: rgb("#15803D"))[โจทย์: เล่นพร้อมกันหลักพัน & ลดค่า TTS ซ้ำ (\$0)]
    ],
    comic_card(accent: c_pink, inset: 9.5pt, height: 4.92cm)[
      #pill(bg: c_pink, fg: rgb("#FFFFFF"), size: 8.2pt)[MODE 4 · CREATOR STUDIO]
      #v(4pt)
      #hfont(size: 13.8pt, fill: c_ink)[แต่งเรื่อง AI · วาดรูป · โคลนเสียง]
      #v(3pt)
      #text(size: 10.8pt, fill: c_muted)[สร้างด่านเอง วาดฉาก โคลนเสียง Soniox พร้อมระบบเหรียญ/VIP (Stripe Live + PPP)]\
      #v(4pt)
      #text(size: 10pt, weight: "bold", fill: c_pink)[โจทย์: แยกโหลดหนัก & กันเหรียญ/Payment หาย]
    ],
    comic_card(accent: c_red, inset: 9.5pt, height: 4.92cm)[
      #pill(bg: c_red, fg: rgb("#FFFFFF"), size: 8.2pt)[MODE 5 · LIVE TALK]
      #v(4pt)
      #hfont(size: 13.8pt, fill: c_ink)[โทรคุยเสียงสด 2 ทางกับ AI]
      #v(3pt)
      #text(size: 10.8pt, fill: c_muted)[คุยสดความหน่วงต่ำผ่าน LiveKit Cloud SFU + Outbound AI Agent พร้อมตัวจับเวลา]\
      #v(4pt)
      #text(size: 10pt, weight: "bold", fill: c_red)[โจทย์: ทะลุเพดาน WebRTC 100 คน & คุม Egress]
    ],
    comic_card(accent: c_purple, inset: 9.5pt, height: 4.92cm)[
      #pill(bg: c_purple, fg: rgb("#FFFFFF"), size: 8.2pt)[MODE 6 · MEGA-ROOM & i18n]
      #v(4pt)
      #hfont(size: 13.8pt, fill: c_ink)[ห้องอีเวนต์ 5,000+ & หลายภาษา]
      #v(3pt)
      #text(size: 10.8pt, fill: c_muted)[โหมดสตรีมเมอร์แยก Stage-Audience + เว็บหลายภาษา (TH/EN) + Web Push VAPID]\
      #v(4pt)
      #text(size: 10pt, weight: "bold", fill: c_purple)[โจทย์: Redis Sharding/HLL & Lazy i18n 19 KB]
    ],
  )
  #v(0.18cm)
  #dark_card(accent: c_gold, inset: 7pt)[
    #align(center)[
      #text(size: 10.6pt, fill: rgb("#FFFFFF"))[
        *โจทย์หลักทาง Cloud:* ทั้ง 6 โหมดรันบนสถาปัตยกรรมเดียว — รองรับคนพร้อมกันได้จริง แยกโหลดหนักออกจากห้องสด และลดต้นทุนด้วย Algorithm
      ]
    ]
  ]
]

// ==================== SLIDE 3: COMPLETE ALL-IN-ONE CLOUD ARCHITECTURE (1:15 - 2:15) ====================
#slide(
  kicker: "02 · SYSTEM ARCHITECTURE · สถาปัตยกรรมระบบคลาวด์ทั้งหมด (ครบทุกบริการ)",
  kicker_bg: c_blue,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "สถาปัตยกรรมทั้งหมดในภาพเดียว: 6 โหมด → GCP Serverless → Data → AI & Live",
  slot: "1:15–2:15 · Full Cloud Map",
  num: "3 / 10",
  show_qr: true,
)[
  #v(0.05cm)
  #stage_monitor(
    title: "EXCUSE PODIUM V3 · COMPLETE PRODUCTION CLOUD ARCHITECTURE (GCP ASIA-SOUTHEAST1 · v1.3.1)",
    badge: "0..20 AUTO-SCALE · $300 CREDIT",
    accent: c_blue,
    height: 9.75cm,
  )[
    #image("../diagrams/arch-cloud-overview.svg", width: 100%, height: 9.65cm, fit: "contain")
  ]
]

// ==================== SLIDE 4: WHY EACH CLOUD SERVICE & $300 CREDIT STRATEGY (2:15 - 3:15) ====================
#slide(
  kicker: "03 · CLOUD SERVICES & RATIONALE · เลือกแต่ละบริการ GCP อย่างไรและเพราะอะไร",
  kicker_bg: c_green,
  kicker_fg: c_ink,
  assertion: "เลือกบริการตามงานจริง + บริหารเครดิต $300 GCP โดยไม่จ่ายค่าเปิดทิ้ง 24 ชม.",
  slot: "2:15–3:15 · Why GCP",
  num: "4 / 10",
  show_qr: true,
)[
  #v(0.1cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    rows: (5.5cm, 5.5cm),
    gutter: 0.36cm,
    comic_card(accent: c_blue, inset: 11pt, height: 5.45cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/gcp-run.svg", width: 0.78cm, height: 0.78cm)],
        [#hfont(size: 14.2pt, fill: c_ink)[1. Cloud Run (Web + API)]],
      )
      #v(5pt)
      #text(size: 11.6pt, fill: c_ink)[*หน้าที่:* รัน React PWA + Hono API `0..20` (5,000 conn) รองรับ `API_ROLE=realtime|studio`]
      #v(4pt)
      #text(size: 11pt, fill: c_muted)[*ทำไมเลือก:* สเกลลง `0` ได้จริง (`$0` ตอนว่าง) + ใช้ Built-in GFE HTTPS ฟรี แทน GKE/GLB (≈฿630/ด.)]
    ],
    comic_card(accent: c_amber, inset: 11pt, height: 5.45cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/pubsub.svg", width: 0.78cm, height: 0.78cm)],
        [#hfont(size: 14.2pt, fill: c_ink)[2. Pub/Sub OIDC + Worker]],
      )
      #v(5pt)
      #text(size: 11.6pt, fill: c_ink)[*หน้าที่:* คิว Async ปลุก `ep-worker-http` (`0..20` = 80 เทิร์นพร้อมกัน) + Retry/DLQ `5×`]
      #v(4pt)
      #text(size: 11pt, fill: c_muted)[*ทำไมเลือก:* งาน AI Burst ไม่บล็อก API หลัก + ยืนยันตัวตนด้วย Private OIDC (`403` Unauth)]
    ],
    comic_card(accent: c_red, inset: 11pt, height: 5.45cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/gcs.svg", width: 0.78cm, height: 0.78cm)],
        [#hfont(size: 14.2pt, fill: c_ink)[3. Cloud Storage (GCS)]],
      )
      #v(5pt)
      #text(size: 11.6pt, fill: c_ink)[*หน้าที่:* รับไฟล์เสียงตรง Signed PUT (1 MB) + แคช `story-voices` (Versioned) + `db-snapshots` Write-Only]
      #v(4pt)
      #text(size: 11pt, fill: c_muted)[*ทำไมเลือก:* แยก Data Classification ชัดเจน: คลิปผู้เล่นลบ 24 ชม. (PDPA) ส่วนเสียง Solo/DB Snapshot เก็บปลอดภัย]
    ],
    comic_card(accent: c_pink, inset: 11pt, height: 5.45cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/docker.svg", width: 0.78cm, height: 0.78cm)],
        [#hfont(size: 14.2pt, fill: c_ink)[4. Cloud Build + Migrate Job]],
      )
      #v(5pt)
      #text(size: 11.6pt, fill: c_ink)[*หน้าที่:* Build Alpine, ถ่าย Pre-Migrate DB + Pub/Sub Snapshot, รัน Migrate Job (26 SQL), Canary Gate]
      #v(4pt)
      #text(size: 11pt, fill: c_muted)[*ทำไมเลือก:* ถ่าย Snapshot ก่อนย้าย DB เสมอ + ตรวจ `/readyz` ก่อนสลับทราฟฟิก 100% ไร้ Downtime]
    ],
    comic_card(accent: c_green, inset: 11pt, height: 5.45cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/gcp-fn.svg", width: 0.78cm, height: 0.78cm)],
        [#hfont(size: 14.2pt, fill: c_ink)[5. Cloud Fn Gen 2 + Terraform]],
      )
      #v(5pt)
      #text(size: 11.6pt, fill: c_ink)[*หน้าที่:* คุม Infra 100+ รายการด้วย Terraform + Cloud Scheduler Snapshot 03:00 น. + `ops-fn v3` แจ้ง Discord]
      #v(4pt)
      #text(size: 11pt, fill: c_muted)[*ทำไมเลือก:* แยกสิทธิ์ 5 Least-Privilege SAs (รวม `sa-ep-backup` เขียนอย่างเดียวห้ามลบของเก่า)]
    ],
    comic_card(accent: c_gold, inset: 11pt, height: 5.45cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#image("../diagrams/icons-color/upstash.svg", width: 0.78cm, height: 0.78cm)],
        [#hfont(size: 14.2pt, fill: c_ink)[6. Portable Redis + Neon PG]],
      )
      #v(5pt)
      #text(size: 11.6pt, fill: c_ink)[*หน้าที่:* Upstash Redis (`<10ms` Lua/SSE/HLL) + Neon PG 16 (`PgBouncer`, `FORCE RLS`, `Outbox`)]
      #v(4pt)
      #text(size: 11pt, fill: c_muted)[*ทำไมเลือก:* ไม่เสียค่า Cloud SQL คงที่ (≈฿2,100+/ด.) ยืดเครดิต `$300` ยาวหลายเดือน สลับกลับได้ผ่าน env]
    ],
  )
]

// ==================== SLIDE 5: DEEP DIVE #1 - 4 SCALING PILLARS SVG (3:15 - 4:35) ====================
#slide(
  kicker: "04 · DEEP DIVE #1 · เทคนิคการ Scale ทั้ง 4 ชั้น (Compute · Redis · Postgres · Storage/i18n)",
  kicker_bg: c_blue,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "4 เสาการ Scale: แก้คอขวดตั้งแต่ Edge, Redis, Postgres ไปจนถึง Storage & ภาษา",
  slot: "3:15–4:35 · 4 Scale Pillars",
  num: "5 / 10",
  show_qr: true,
)[
  #v(0.05cm)
  #stage_monitor(
    title: "STAFF-SWE SCALING TECHNIQUES: NAIVE (แบบเดิม) VS PRODUCTION ARCHITECTURE (v1.3.0)",
    badge: "4 PILLARS · BEFORE VS AFTER",
    accent: c_blue,
    height: 9.75cm,
  )[
    #image("../diagrams/arch-scale-techniques.svg", width: 100%, height: 9.65cm, fit: "contain")
  ]
]

// ==================== SLIDE 6: DEEP DIVE #2 - BEFORE VS AFTER STAFF-SWE TECHNIQUES (4:35 - 5:45) ====================
#slide(
  kicker: "05 · DEEP DIVE #2 · เทียบแบบเดิม vs เทคนิคพิเศษที่ทำจริง (รองรับเพิ่มได้แค่ไหน?)",
  kicker_bg: c_purple,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "6 เทคนิค Staff SWE ที่เปลี่ยนระบบจากรับ ~50 คน เป็นรับได้หลายพันคนพร้อมกัน",
  slot: "4:35–5:45 · Before vs After",
  num: "6 / 10",
  show_qr: true,
)[
  #v(0.08cm)
  #stage_table(
    columns: (1.28fr, 1.32fr, 1.48fr, 1.22fr),
    align: (left, left, left, left),
    accent: c_purple,
    text_size: 10.6pt,
    inset_y: 6.2pt,
    [เทคนิค & ไฟล์จริงในโค้ด], [แบบเดิม (Naive Approach)], [แบบใหม่ที่ทำใน v1.3.0], [ผลลัพธ์ / กำลังรองรับ],
    [*1. 1-RTT `EVALSHA` Lua*\ (`redisLua.ts`)], [ยิง Redis แยก 6–10 รอบต่อ 1 คำสั่ง → ช้าและแย่งโควตาเกิน], [รวบเช็ก+หักโควตา+ล็อกไว้ใน Atomic Lua Script 1 รอบ], [*ลดคำสั่ง Redis 85–95%*\ กัน Race Condition *0%*],
    [*2. 1-Sub SSE Fan-out*\ (`pubsub.ts` · `connections.ts`)], [เปิด Redis Sub 1 เส้นต่อผู้เล่น 1 คน → คอขวดที่หลักร้อยคน], [1 เครื่อง Cloud Run เปิด Sub แค่ 1 เส้นแล้วกระจายให้ทุก Client], [ใช้ Sub แค่ `O(เครื่อง)`\ *k6 534 VU (0.00% 5xx)*],
    [*3. Sharding + HyperLogLog*\ (`roomShardRouter` · `audiencePlane`)], [ยัดผู้ชมทั้งหมดใน Room Snapshot เดียว → JSON บวม & RAM พุ่ง], [แยก Stage ออกจาก Audience + นับคนดูด้วย HLL (RAM `O(1)`)], [โค้ดพร้อมรับ *5,000+ ผู้ชม*\ ต่อห้องโดยไม่ดึงเวทีหน่วง],
    [*4. Outbox + `metricsBuffer`*\ (`outbox.ts` · `metricsBuffer.ts`)], [เขียน Postgres ตรงทุกคลิก + ยิง Webhook ตรง → DB เต็ม/เหรียญหลุด], [รวมสถิติเป็น Batch ก่อนลง DB + ใช้ Transactional Outbox (026)], [ลด Write IOPS มหาศาล\ *เหรียญ/Stripe ไม่หาย 100%*],
    [*5. GCS Cache + Lazy i18n*\ (`soloVoice.ts` · `Vite split`)], [พากย์ Solo ซ้ำทุกผู้เล่น + ยัดทุกภาษาลง JS ไฟล์เดียว], [Content-Addressed Cache บน GCS + โหลดภาษาตามจริง `19 KB` gz], [*Solo เล่นซ้ำจ่าย AI \$0*\ รับ Solo *500–2,000+ คน*],
    [*6. Pub/Sub OIDC + Split Pool*\ (`pubsubPublish` · `http_server.py`)], [รันงาน AI ซิงก์ใน API หรือเปิด VM 1 เครื่องค้างไว้ 24 ชม.], [แยก `API_ROLE` + Pub/Sub Push `0..20` + ThreadPool/ProcessPool], [สเกลจริง *0→7 ใน $<$9s*\ *80 เทิร์นพร้อมกัน (\$0 Idle)*],
  )
]

// ==================== SLIDE 7: DEEP DIVE #3 - DISCORD-STAGE & COST ALGORITHMS (5:45 - 6:55) ====================
#slide(
  kicker: "06 · DEEP DIVE #3 · อัลกอริทึมลดต้นทุนมหาศาล & หลักการ Discord-Stage",
  kicker_bg: c_amber,
  kicker_fg: c_ink,
  assertion: "ประหยัดด้วย Algorithm: Discord-Stage ลดค่าเสียง ≈20× + กรวยลดต้นทุน 4 ชั้น",
  slot: "5:45–6:55 · Cost Algorithms",
  num: "7 / 10",
  show_qr: true,
)[
  #v(0.05cm)
  #stage_monitor(
    title: "DISCORD-STAGE HYBRID AUDIO ROUTER (≤50 WebRTC / >50 LL-HLS) & 4-TIER COST FUNNEL",
    badge: "~20× BANDWIDTH SAVED · $0 SOLO REPEAT",
    accent: c_amber,
    height: 9.75cm,
  )[
    #image("../diagrams/arch-discord-stage-cost.svg", width: 100%, height: 9.65cm, fit: "contain")
  ]
]

// ==================== SLIDE 8: LIVE PRODUCTION DEMO + REAL QR (6:55 - 8:30) ====================
#page(fill: c_bg, margin: 0pt)[
  #show_ribbon
  #pad(left: 1.3cm, right: 1.3cm, top: 0.52cm, bottom: 0.7cm)[
    #grid(
      columns: (1.28fr, 0.92fr),
      gutter: 0.85cm,
      align: horizon,
      [
        #box(pill(bg: c_red, fg: rgb("#FFFFFF"), size: 10pt)[● LIVE PRODUCTION DEMO · 6:55–8:30])
        #h(8pt)
        #box(pill(bg: c_gold, fg: c_ink, size: 10pt)[GCP v1.3.1])
        #v(0.14cm)
        #hfont(size: 27pt, weight: "bold", fill: rgb("#FFFFFF"))[ทดสอบระบบจริงบน Google Cloud]
        #v(0.14cm)
        #block(width: 100%, fill: c_gold, radius: 11pt, inset: 8pt)[
          #text(font: ("Kanit", "IBM Plex Sans Thai"), size: 9.2pt, weight: "bold", fill: c_red)[เปิดให้ทั้งห้องสแกนเล่นพร้อมกันได้ทันที · Zero-Install Web PWA]\
          #hfont(size: 15pt, weight: "bold", fill: c_ink)[ลองเล่นได้ครบทั้ง Solo 100+ ตอน · Party สด · Creator Studio]
        ]
        #v(0.18cm)
        #grid(
          columns: (1fr, 1fr),
          gutter: 8pt,
          comic_card(accent: c_green, inset: 8.5pt)[
            #hfont(size: 12pt, fill: c_ink)[1. SOLO 100+ ตอน (\$0 Cache)] \
            #text(size: 10.4pt, fill: c_muted)[กดเลือกตอน + ฟังเสียงพากย์จาก GCS Cache ทันที]
          ],
          comic_card(accent: c_blue, inset: 8.5pt)[
            #hfont(size: 12pt, fill: c_ink)[2. PARTY / ONLINE สด] \
            #text(size: 10.4pt, fill: c_muted)[สแกน QR เข้าห้อง · โยนการ์ด Lua · 3× TTS ขนาน]
          ],
          comic_card(accent: c_pink, inset: 8.5pt)[
            #hfont(size: 12pt, fill: c_ink)[3. STUDIO & STRIPE LIVE] \
            #text(size: 10.4pt, fill: c_muted)[แต่งเรื่อง AI · ระบบเหรียญ Outbox + PromptPay จริง]
          ],
          comic_card(accent: c_amber, inset: 8.5pt)[
            #hfont(size: 12pt, fill: c_ink)[4. AUTO-SCALE & i18n] \
            #text(size: 10.4pt, fill: c_muted)[สลับภาษา TH/EN ทันที (19 KB) · Cloud Run 0→20]
          ],
        )
        #v(0.18cm)
        #dark_card(accent: c_red, inset: 7.5pt)[
          #text(size: 10.2pt, fill: rgb("#F8FAFC"))[
            #pill(bg: c_red, fg: rgb("#FFFFFF"), size: 8.5pt)[LIVE PROOF] #h(5pt)
            Edge `0..20` (`300/IP`) · Worker OIDC `0..20` · รองรับคนทั้งห้องพร้อมกันได้สบาย
          ]
        ]
      ],
      [
        #comic_card(accent: c_gold, inset: 13pt)[
          #align(center)[
            #pill(bg: c_ink, fg: c_gold, size: 10pt)[สแกน QR เข้าเล่นบน Production จริง]
            #v(0.2cm)
            #block(
              fill: rgb("#FFFFFF"),
              radius: 12pt,
              stroke: 2pt + c_ink,
              inset: 8pt,
            )[
              #image("assets/qr-prod.svg", width: 6.0cm, height: 6.0cm)
            ]
            #v(0.18cm)
            #hfont(size: 13.5pt, weight: "bold", fill: c_ink)[Excuse Podium V3 · Live]
            #v(2pt)
            #text(size: 9.5pt, fill: c_muted)[`https://ep-web-766whykjgq-as.a.run.app`]
            #v(0.16cm)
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
          [#pill(bg: c_gold, fg: c_ink, size: 9.5pt)[8 / 10]],
        )
      ]
    ]
  ]
]

// ==================== SLIDE 9: NEXT-STAGE SCALE ROADMAP (8:30 - 9:30) ====================
#slide(
  kicker: "07 · FUTURE ARCHITECTURE · แผนขยายระบบต่อจาก v1.3.0 (10K → 100K+ Users)",
  kicker_bg: c_red,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "วางโครงขยายต่อ 10×–100× ไว้พร้อมแล้ว — เปิด Solution ใหม่ได้โดยไม่รื้อโค้ด",
  slot: "8:30–9:30 · Scale Roadmap",
  num: "9 / 10",
  show_qr: true,
)[
  #v(0.05cm)
  #stage_monitor(
    title: "PROGRESSIVE CLOUD EVOLUTION ROADMAP: LIVE v1.3.0 → 10K GROWTH → 100K+ GLOBAL",
    badge: "ZERO-REWRITE UPGRADE PATH",
    accent: c_red,
    height: 9.75cm,
  )[
    #image("../diagrams/arch-future-scale-roadmap.svg", width: 100%, height: 9.65cm, fit: "contain")
  ]
]

// ==================== SLIDE 10: SUMMARY & 3-LENS SDA WRAP-UP (9:30 - 10:00) ====================
#slide(
  kicker: "08 · SUMMARY · สรุปสถาปัตยกรรมครบ 3 แกนรายวิชา 240-229 SDA",
  kicker_bg: c_gold,
  assertion: "สรุปสถาปัตยกรรม Cloud-Native ที่สเกลจริง ประหยัดด้วย Algorithm และต่อยอดสู่ 100K+ ได้ทันที",
  slot: "9:30–10:00 · Summary",
  num: "10 / 10",
)[
  #v(0.08cm)
  #grid(
    columns: (1fr, 1fr, 1fr, 1fr),
    gutter: 0.36cm,
    dark_card(accent: c_green, inset: 8.5pt)[
      #hfont(size: 18pt, fill: c_green)[0 → 7 ใน $<$9s] \
      #text(size: 9.8pt, fill: c_sub)[Serverless OIDC Worker (เพดาน 20)]
    ],
    dark_card(accent: c_blue, inset: 8.5pt)[
      #hfont(size: 18pt, fill: c_gold)[534 VU · 0% 5xx] \
      #text(size: 9.8pt, fill: c_sub)[Burst p95 368.6 ms · 5,000 conn]
    ],
    dark_card(accent: c_amber, inset: 8.5pt)[
      #hfont(size: 18pt, fill: c_amber)[≈20× · \$0 Cache] \
      #text(size: 9.8pt, fill: c_sub)[Discord-Stage + Solo GCS Cache]
    ],
    dark_card(accent: c_pink, inset: 8.5pt)[
      #hfont(size: 18pt, fill: rgb("#FFFFFF"))[26/27 · 1,268] \
      #text(size: 9.8pt, fill: c_sub)[SDA Matrix · Trivy 0/0 · Tests]
    ],
  )
  #v(0.26cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    gutter: 0.45cm,
    comic_card(accent: c_blue, inset: 12pt, height: 6.2cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#box(radius: 8pt, clip: true, image("assets/judge-pae.png", width: 1.12cm, height: 1.12cm))],
        [#pill(bg: c_blue, fg: rgb("#FFFFFF"), size: 8pt)[CLOUD & FINOPS]\ #hfont(size: 15.8pt, fill: c_ink)[Cloud Technology]],
      )
      #v(7pt)
      #text(size: 11.8pt, fill: c_ink)[
        • Cloud Run `0..20` (`API_ROLE`) + Pub/Sub OIDC Worker\
        #v(4.5pt)
        • Terraform IaC 100+ + 5 SAs (Write-Only DR Snapshot)\
        #v(4.5pt)
        • Discord-Stage (≈20×) + Solo GCS Cache (`$0`)
      ]
    ],
    comic_card(accent: c_amber, inset: 12pt, height: 6.2cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#box(radius: 8pt, clip: true, image("assets/judge-joke.png", width: 1.12cm, height: 1.12cm))],
        [#pill(bg: c_amber, fg: c_ink, size: 8pt)[OS & CONCURRENCY]\ #hfont(size: 15.8pt, fill: c_ink)[Operating Systems]],
      )
      #v(7pt)
      #text(size: 11.8pt, fill: c_ink)[
        • 1-RTT `EVALSHA` Lua (-95%) + 1-Sub SSE Fan-out\
        #v(4.5pt)
        • ThreadPool (I/O) vs ProcessPool (CPU หนี GIL)\
        #v(4.5pt)
        • Outbox (026) + `metricsBuffer` + `FORCE RLS` (26)
      ]
    ],
    comic_card(accent: c_pink, inset: 12pt, height: 6.2cm)[
      #grid(columns: (auto, 1fr), gutter: 8pt, align: horizon,
        [#box(radius: 8pt, clip: true, image("assets/judge-gossip.png", width: 1.12cm, height: 1.12cm))],
        [#pill(bg: c_pink, fg: rgb("#FFFFFF"), size: 8pt)[SCALE & PIPELINE]\ #hfont(size: 15.8pt, fill: c_ink)[Computer Arch.]],
      )
      #v(7pt)
      #text(size: 11.8pt, fill: c_ink)[
        • HyperLogLog `O(1)` Mega-Room + `roomShardRouter`\
        #v(4.5pt)
        • Overlapped 3× LLM + 3× TTS + 4-Tier Failover\
        #v(4.5pt)
        • Lazy i18n (`19 KB` gz) + 10K→100K+ Roadmap
      ]
    ],
  )
  #v(0.26cm)
  #block(width: 100%, fill: c_gold, radius: 10pt, stroke: (bottom: 3.5pt + c_red), inset: 8.5pt)[
    #grid(
      columns: (auto, 1fr),
      gutter: 12pt,
      align: horizon,
      [#hfont(size: 16pt, weight: "bold", fill: c_ink)[ขอบคุณครับ · พร้อมรับคำถาม (Q&A 5 นาที)]],
      [#align(right)[#pill(bg: c_ink, fg: c_gold, size: 8.8pt)[Appendix A1–A6: Proof · CI/CD · Security · FinOps · RCA · SDA Map]]],
    )
  ]
]

// ==================== APPENDIX A1: LIVE VERIFICATION & OVERLAPPED PIPELINE ====================
#slide(
  kicker: "APPENDIX A1 · Q&A REFERENCE (VERIFIED METRICS & OVERLAPPED PIPELINE)",
  kicker_bg: c_green,
  kicker_fg: c_ink,
  assertion: "หลักฐานการทดสอบจริงบน GCP (Auto-Scale 0→7 · k6 534 VU) & ไปป์ไลน์ซ้อนทับ",
  slot: "Q&A · Live Verification",
  num: "A1",
)[
  #v(0.05cm)
  #stage_monitor(
    title: "OVERLAPPED AI PIPELINE (3× LLM + 3× PARALLEL TTS) & GIL ISOLATION",
    badge: "0→7 SCALE IN <9s · 534 VU",
    accent: c_green,
    height: 7.2cm,
  )[
    #image("../diagrams/arch-concurrency-pipeline.svg", width: 100%, height: 7.1cm, fit: "contain")
  ]
  #v(0.18cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    gutter: 0.4cm,
    dark_card(accent: c_green, inset: 8pt)[
      #hfont(size: 12.8pt, fill: c_green)[Pub/Sub OIDC Burst (16+1)] \
      #text(size: 10.2pt, fill: c_sub)[สเกล *0→7 เครื่องใน $<$9s* · 16/16 `204` · GCS `200 OK`]
    ],
    dark_card(accent: c_blue, inset: 8pt)[
      #hfont(size: 12.8pt, fill: c_gold)[k6 & Live Prod Burst] \
      #text(size: 10.2pt, fill: c_sub)[k6 534 VU (*0% 5xx*) · 30 VU p95 `186.9 ms` · Prod `368.6 ms`]
    ],
    dark_card(accent: c_amber, inset: 8pt)[
      #hfont(size: 12.8pt, fill: c_amber)[CI & Reliability Proof] \
      #text(size: 10.2pt, fill: c_sub)[`1,268` Tests ผ่าน · Private OIDC `403` · `ops-fn` `0.48s`]
    ],
  )
]

// ==================== APPENDIX A2: ZERO-DOWNTIME CI/CD & 3-CHANNEL DISCORD OPS ====================
#slide(
  kicker: "APPENDIX A2 · Q&A REFERENCE (CI/CD & OBSERVABILITY)",
  kicker_bg: c_blue,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "ไปป์ไลน์ CI/CD ไร้ Downtime (Auto-Migrate + Canary Gate) และ Discord Ops 3 ช่อง",
  slot: "Q&A · CI/CD & Ops",
  num: "A2",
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

// ==================== APPENDIX A3: 5-LAYER DEFENSE-IN-DEPTH SECURITY ====================
#slide(
  kicker: "APPENDIX A3 · Q&A REFERENCE (SECURITY & TENANT ISOLATION)",
  kicker_bg: c_red,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "ป้องกันอินพุตสาธารณะ 5 ชั้น · FORCE RLS (26 Migrations) · Private OIDC (403)",
  slot: "Q&A · Security",
  num: "A3",
)[
  #v(0.05cm)
  #stage_monitor(
    title: "DEFENSE-IN-DEPTH PIPELINE (5 SECURITY LAYERS FOR PUBLIC ROOMS)",
    badge: "5 LAYERS · TRIVY 0/0",
    accent: c_blue,
    height: 4.05cm,
  )[
    #image("../diagrams/arch-security-flow.svg", width: 100%, height: 3.95cm, fit: "contain")
  ]
  #v(0.16cm)
  #grid(
    columns: (1.55fr, 0.95fr),
    gutter: 0.42cm,
    align: horizon,
    comic_card(accent: c_red, inset: 9pt)[
      #text(size: 9.8pt, weight: "bold", fill: c_ink)[SECURITY & COMPLIANCE HARDENING (v1.3.1)]
      #v(4pt)
      #text(size: 10.3pt, fill: c_ink)[
        • *Identity & Auth:* Host OAuth + ผู้เล่น HMAC + `ep-worker-http` ล็อก Private OIDC (`403`)\
        #v(2.5pt)
        • *DB Isolation:* CI Gate บังคับ `FORCE ROW LEVEL SECURITY` ครบ *26 Migrations*\
        #v(2.5pt)
        • *Container & Secrets:* Alpine Non-Root, Trivy *0/0*, Gitleaks *0/258 Commits*, Secret Manager\
        #v(2.5pt)
        • *Immutable DR & Snapshots:* `ep-db-snapshot` (Neon → Write-Only GCS `sa-ep-backup` + SHA256), `story-voices` Versioned, `audio-clips` 24h PDPA
      ]
    ],
    [
      #grid(
        columns: (1fr,),
        row-gutter: 6pt,
        dark_card(accent: c_green, inset: 7.5pt)[
          #hfont(size: 15pt, fill: c_green)[Trivy 0 / 0] #h(8pt) #text(size: 10pt, fill: rgb("#FFFFFF"))[0 Critical · 0 High CVE]
        ],
        dark_card(accent: c_blue, inset: 7.5pt)[
          #hfont(size: 15pt, fill: c_gold)[26 / 26] #h(8pt) #text(size: 10pt, fill: rgb("#FFFFFF"))[FORCE RLS CI Gate Passed]
        ],
        dark_card(accent: c_red, inset: 7.5pt)[
          #hfont(size: 15pt, fill: c_red)[HTTP 403] #h(8pt) #text(size: 10pt, fill: rgb("#FFFFFF"))[Private OIDC Worker Verified]
        ],
      )
    ],
  )
]

// ==================== APPENDIX A4: FINOPS BREAK-EVEN CURVE ====================
#slide(
  kicker: "APPENDIX A4 · Q&A REFERENCE (FINOPS BREAK-EVEN ANALYSIS)",
  kicker_bg: c_gold,
  assertion: "Serverless คุ้มสุดช่วงเริ่ม ส่วน Hybrid Proxmox/K3s คุ้มเมื่อเกิน 300–500 ห้อง/วัน",
  slot: "Q&A · FinOps Curve",
  num: "A4",
)[
  #v(0.05cm)
  #stage_monitor(
    title: "FINOPS BREAK-EVEN CURVE (SERVERLESS VS HYBRID ON-PREMISES) & GUARDRAILS",
    badge: "BREAK-EVEN 300–500/DAY",
    accent: c_gold,
    height: 8.2cm,
  )[
    #image("../diagrams/arch-cost-breakeven.svg", width: 100%, height: 8.1cm, fit: "contain")
  ]
  #v(0.15cm)
  #dark_card(accent: c_amber, inset: 7pt)[
    #align(center)[
      #text(size: 10.5pt, fill: rgb("#F8FAFC"))[*การบริหารเครดิต \$300 GCP:* ปิด GCE Proxmox VM ไว้ตอนไม่ใช้งาน (฿0/ชม. + Auto-Stop 22:00 น.) · ปิด External LB (~฿630/ด.) ใช้ GFE ฟรีแทน]
    ]
  ]
]

// ==================== APPENDIX A5: EMPIRICAL CLOUD RCA (TAILSCALE gVISOR MTU) ====================
#slide(
  kicker: "APPENDIX A5 · Q&A REFERENCE (REAL CLOUD INCIDENT RCA)",
  kicker_bg: c_red,
  kicker_fg: rgb("#FFFFFF"),
  assertion: "ปัญหาจริงที่วัดเจอบน GCP: gVisor Tailscale MTU 1360 — สลับฐานข้อมูลผ่าน env โดยไม่แก้โค้ด",
  slot: "Q&A · Cloud RCA",
  num: "A5",
)[
  #v(0.06cm)
  #stage_monitor(
    title: "EMPIRICAL gVISOR TAILSCALE BENCHMARK (20/20 PG vs 0/20 REDIS) & ZERO-CODE FAILOVER",
    badge: "PORTABLE DATA PROTOCOL",
    accent: c_red,
    height: 9.7cm,
  )[
    #image("../diagrams/arch-tailscale-experiment.svg", width: 100%, height: 9.6cm, fit: "contain")
  ]
]

// ==================== APPENDIX A6: 240-229 SDA RUBRIC MAPPING ====================
#slide(
  kicker: "APPENDIX A6 · Q&A REFERENCE (240-229 SDA RUBRIC MAP · 26/27 ITEMS)",
  kicker_bg: c_gold,
  assertion: "การเชื่อมโยงองค์ประกอบระบบจริงกับเกณฑ์รายวิชา 240-229 SDA (Cat I–VI) ครบทุกหมวด",
  slot: "Q&A · Course Alignment",
  num: "A6",
)[
  #v(0.14cm)
  #stage_table(
    columns: (1.1fr, 2.25fr, 1.35fr),
    align: (left, left, center),
    accent: c_green,
    text_size: 11pt,
    inset_y: 6.8pt,
    [หมวดเกณฑ์ SDA], [องค์ประกอบที่ส่งมอบจริงในคลังโค้ดและ GCP], [สถานะหลักฐาน (`v1.3.1`)],
    [*Cat I · Cloud & Compute*], [Proxmox, Alpine Containers, Cloud Fn Gen 2 (`ops-fn`), Cloud Build/Run (`0..20` + Migrate Job), GCE VM], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Live · 0→7 Scale ($<$9s)]],
    [*Cat II · IaC & Tooling*], [Terraform (100+ resources), Multi-Stage Dockerfiles, YAML (Cloud Build + K3s/KEDA), Git PR/Hooks, Makefile], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Applied · Drift-Free]],
    [*Cat III · Scale & Routing*], [Cloud Pub/Sub (OIDC Push + DLQ + Rollout Snapshots), K3s + KEDA (`1..12`), Autoscaling (`0..20`), GFE + Gated LB], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Live · 534 VU (0% 5xx)]],
    [*Cat IV · Ops & Security*], [DB/GCS/PubSub Snapshots (Write-Only IAM) + Backup DR, Monitoring + Discord Alerts, 5 IAM SAs, FORCE RLS + Trivy `0/0`], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[6/6 Full · SHA256 Verified]],
    [*Cat V · Scale & FinOps*], [Hybrid Cloud, Multi-Users (6 Modes), ThreadPool + ProcessPool (GIL), FinOps (`$300` + Discord-Stage), Lua/Outbox], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[≈20× Saved · 1,268 Tests]],
    [*Cat VI · Others (I–III)*], [Redis Lua/SSE/HLL Sharding · 4-Tier LLM + Parallel TTS + GCS `$0` Cache · Discord-Stage + Stripe Live + Web Push], [#pill(bg: c_green, fg: c_ink, size: 8.5pt)[Live Prod · Public Repo]],
  )
  #v(0.24cm)
  #block(width: 100%, fill: c_gold, radius: 10pt, stroke: (bottom: 3.5pt + c_red), inset: 8.5pt)[
    #align(center)[
      #text(size: 11.8pt, weight: "bold", fill: c_ink)[
        Production `v1.3.1` (`https://ep-web-766whykjgq-as.a.run.app`) · Public Repo (`github.com/Faeif/excuse-podium`) พร้อมนำเสนอจริง!
      ]
    ]
  ]
]
